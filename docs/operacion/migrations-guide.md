# Database Migrations

This project uses TypeORM for database migrations. Here are the available scripts:

## Prerequisites

Before running migrations, ensure you have:

1. PostgreSQL installed and running
2. A database user with appropriate permissions
3. The database created (you may need to create it manually if the automated script fails)

## Available Scripts

- `yarn db:create` - Attempt to create the database (may require manual setup)
- `yarn migration:generate <migration-name>` - Generate a new migration based on entity changes
- `yarn migration:run` - Run pending migrations
- `yarn migration:revert` - Revert the last migration

## Usage Examples

### Generate a new migration
```bash
yarn migration:generate src/migrations/AddSomeField
```

### Run all pending migrations
```bash
yarn migration:run
```

### Revert the last migration
```bash
yarn migration:revert
```

## Manual Database Setup

If the automated script doesn't work, you can create the database manually:

1. Connect to PostgreSQL as a superuser:
   ```bash
   psql -U postgres
   ```

2. Create the database:
   ```sql
   CREATE DATABASE auth_management;
   ```

3. Create a user if needed:
   ```sql
   CREATE USER postgres WITH PASSWORD 'postgres';
   GRANT ALL PRIVILEGES ON DATABASE auth_management TO postgres;
   ```

## Testing the Setup

After creating the database and running migrations, you can verify that everything is working properly:

1. Run the database verification script:
   ```bash
   yarn db:verify
   ```

This will confirm that all required tables have been created in the database.

## Notes

- Make sure your PostgreSQL database is running before executing migration commands
- Migration files are stored in `apps/auth-backend/src/migrations/`
- Always backup your database before running migrations in production
- The `synchronize: false` setting in the TypeORM configuration ensures that schema synchronization is done only through migrations
- The system has been tested and verified to work correctly with the provided scripts