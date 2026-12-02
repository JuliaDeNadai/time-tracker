import '../src/config/load-env';
import mongoose from 'mongoose';

async function run() {
  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) {
    console.error('MONGO_URL não definido.');
    process.exit(1);
  }

  await mongoose.connect(mongoUrl);
  const entries = mongoose.connection.collection('time-entries');

  try {
    const migrated = await entries.updateMany(
      { service: { $exists: true } },
      [{ $set: { services: ['$service'] } }, { $unset: 'service' }],
    );
    console.log(`Jornadas migradas para services[]: ${migrated.modifiedCount}`);

    const indexes = await entries.indexes();
    const legacy = indexes.find(index => index.key && 'service' in index.key);
    if (legacy?.name) {
      await entries.dropIndex(legacy.name);
      console.log(`Índice antigo removido: ${legacy.name}`);
    } else {
      console.log('Nenhum índice antigo com service encontrado.');
    }
  } finally {
    await mongoose.disconnect();
  }
}

run().catch(error => {
  console.error(error);
  process.exit(1);
});
