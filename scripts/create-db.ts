import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const createDatabase = async () => {
  try {
    // Get database URL from environment variables
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      console.error('DATABASE_URL is not set in environment variables');
      process.exit(1);
    }

    // Parse the database URL to extract connection details
    const dbUrl = new URL(databaseUrl);
    const dbName = dbUrl.pathname.split('/')[1];
    const host = dbUrl.hostname;
    const port = parseInt(dbUrl.port, 10) || 5432;
    const username = dbUrl.username;
    const password = dbUrl.password;

    // Connect to the default postgres database to create the new database
    const tempDataSource = new DataSource({
      type: 'postgres',
      host: host,
      port: port,
      username: username,
      password: password,
      database: 'postgres', // Connect to default postgres database to create the target database
    });

    await tempDataSource.initialize();

    // Check if database exists first
    const result = await tempDataSource.query(
      `SELECT 1 FROM pg_catalog.pg_database WHERE datname = '${dbName}'`
    );

    if (result.length === 0) {
      // Create the database if it doesn't exist
      console.log(`Creating database: ${dbName}`);
      // Note: database name cannot be parameterized, so we use string interpolation
      // Make sure dbName doesn't contain malicious content
      await tempDataSource.query(`CREATE DATABASE "${dbName}";`);
      console.log(`Database "${dbName}" created successfully.`);
    } else {
      console.log(`Database "${dbName}" already exists.`);
    }

    await tempDataSource.destroy();
  } catch (error) {
    console.error('Error creating database:', error);
    process.exit(1);
  }
};

createDatabase();