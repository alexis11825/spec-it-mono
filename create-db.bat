@echo off
echo Creating database for spec-it-mono project...

REM Check if .env file exists
if not exist ".env" (
    echo .env file not found. Please create one before running this script.
    exit /b 1
)

REM Run the database creation script
echo Running database creation script...
call yarn db:create

REM Check if database creation was successful
if %errorlevel% equ 0 (
    echo Database created successfully!
    
    REM Run migrations to create tables
    echo Running database migrations...
    call yarn db:migrate
    
    if %errorlevel% equ 0 (
        echo Database migrations completed successfully!
        
        REM Ask if user wants to seed the database (in batch files we just run it automatically)
        echo Seeding database with default data...
        call yarn db:seed
        
        if !errorlevel! equ 0 (
            echo Database seeded successfully!
        ) else (
            echo Error occurred while seeding the database.
        )
    ) else (
        echo Error occurred during database migrations.
    )
) else (
    echo Error occurred during database creation.
)

echo Database creation process completed.
pause