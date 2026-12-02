import '../src/config/load-env';
import mongoose from 'mongoose';

async function run() {
  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) {
    console.error('MONGO_URL não definido.');
    process.exit(1);
  }

  await mongoose.connect(mongoUrl);
  const services = mongoose.connection.collection('services');
  const entries = mongoose.connection.collection('time-entries');

  try {
    const withoutCompany = await services.find({ company: { $exists: false } }).toArray();
    console.log(`Serviços sem company: ${withoutCompany.length}`);

    let linked = 0;
    const ambiguous: string[] = [];
    const orphan: string[] = [];

    for (const service of withoutCompany) {
      const usedBy = await entries.distinct('company', {
        $or: [
          { services: service._id },
          { service: service._id },
        ],
      });

      if (usedBy.length === 1) {
        await services.updateOne(
          { _id: service._id },
          { $set: { company: usedBy[0] } },
        );
        linked += 1;
        continue;
      }

      if (usedBy.length === 0) {
        orphan.push(`${service._id} (${service.name ?? 'sem nome'})`);
        continue;
      }

      ambiguous.push(
        `${service._id} (${service.name ?? 'sem nome'}) → empresas: ${usedBy.map(String).join(', ')}`,
      );
    }

    console.log(`Serviços vinculados automaticamente: ${linked}`);
    if (orphan.length) {
      console.warn('Serviços sem jornada (vincule manualmente):');
      orphan.forEach(line => console.warn(`  - ${line}`));
    }
    if (ambiguous.length) {
      console.warn('Serviços usados em mais de uma empresa (vincule manualmente):');
      ambiguous.forEach(line => console.warn(`  - ${line}`));
    }

    const indexes = await services.indexes();
    for (const index of indexes) {
      const keys = Object.keys(index.key || {});
      const isLegacy =
        index.name !== '_id_' &&
        (keys.includes('service') || (keys.includes('active') && !keys.includes('company')));
      if (isLegacy && index.name) {
        await services.dropIndex(index.name);
        console.log(`Índice antigo removido: ${index.name}`);
      }
    }

    await services.createIndex(
      { user: 1, company: 1, name: 1 },
      { unique: true, name: 'user_1_company_1_name_1' },
    );
    console.log('Índice user+company+name garantido.');
  } finally {
    await mongoose.disconnect();
  }
}

run().catch(error => {
  console.error('Falha na migração serviço→empresa:', error);
  process.exit(1);
});
