import { app } from './app.js';
import { config } from './config.js';
import { connectDatabase } from './db.js';

try {
  await connectDatabase();
  app.listen(config.PORT, '0.0.0.0', () => console.info(`Agri Connect API listening on port ${config.PORT}`));
} catch (error) {
  console.error('API startup failed', error);
  process.exitCode = 1;
}
