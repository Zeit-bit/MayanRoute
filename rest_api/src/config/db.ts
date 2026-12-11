import { AppDataSource } from './data_source.js';

export async function connectDatabase(): Promise<void> {
  await AppDataSource.initialize();
  console.log('Database connection established');
}
