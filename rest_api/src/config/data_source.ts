import { DataSource } from 'typeorm';

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: '127.0.0.1',
  port: 3309,
  username: 'root',
  password: 'secret',
  database: 'mayanroute_db',
  synchronize: false,
});
