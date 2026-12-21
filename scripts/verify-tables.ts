import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const verifyTables = async () => {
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

    // Connect to the specific database to verify tables
    const dataSource = new DataSource({
      type: 'postgres',
      host: host,
      port: port,
      username: username,
      password: password,
      database: dbName, // Connect to the target database
    });

    await dataSource.initialize();
    
    // Query to get all tables in the public schema
    const tablesResult = await dataSource.query(
      `SELECT table_name 
       FROM information_schema.tables 
       WHERE table_schema = 'public' 
       AND table_type = 'BASE TABLE';`
    );

    console.log(`Connected to database: ${dbName}`);
    console.log(`Found ${tablesResult.length} tables:`);
    
    tablesResult.forEach((table: any) => {
      console.log(` - ${table.table_name}`);
    });

    // Get more details about each table
    for (const table of tablesResult) {
      const columnsResult = await dataSource.query(
        `SELECT column_name, data_type, is_nullable 
         FROM information_schema.columns 
         WHERE table_name = '${table.table_name}' 
         ORDER BY ordinal_position;`
      );
      
      console.log(`\nTable: ${table.table_name}`);
      console.log('  Columns:');
      columnsResult.forEach((col: any) => {
        console.log(`    - ${col.column_name}: ${col.data_type} (${col.is_nullable === 'YES' ? 'nullable' : 'not nullable'})`);
      });
    }

    await dataSource.destroy();
  } catch (error) {
    console.error('Error verifying tables:', error);
    process.exit(1);
  }
};

verifyTables();