import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Get the database URL from environment variables
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('DATABASE_URL is not set in environment variables');
  process.exit(1);
}

// Parse the database URL to extract database name
const dbUrl = new URL(databaseUrl);
const dbName = dbUrl.pathname.split('/')[1];

console.log(`Dropping database: ${dbName}`);

// Create a temporary data source to drop the database
const tempDataSource = new DataSource({
  type: 'postgres',
  host: dbUrl.hostname,
  port: parseInt(dbUrl.port, 10) || 5432,
  username: dbUrl.username,
  password: dbUrl.password,
  database: 'postgres', // Connect to default postgres database to drop the target database
});

async function dropDatabase() {
  try {
    await tempDataSource.initialize();

    // First, terminate all connections to the database to be dropped
    await tempDataSource.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${dbName}' AND pid <> pg_backend_pid();`
    );

    // Then drop the database
    await tempDataSource.query(`DROP DATABASE IF EXISTS "${dbName}";`);

    console.log(`Database ${dbName} has been dropped successfully`);

    await tempDataSource.destroy();
  } catch (error) {
    console.error('Error dropping database:', error);
    process.exit(1);
  }
}

dropDatabase();