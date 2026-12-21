# PowerShell script to create the database
Write-Host "Creating database for spec-it-mono project..." -ForegroundColor Green

# Check if .env file exists
if (-not (Test-Path ".env")) {
    Write-Host ".env file not found. Please create one before running this script." -ForegroundColor Red
    exit 1
}

# Load environment variables from .env file
Get-Content .env | ForEach-Object {
    if ($_ -match '^([a-zA-Z_][a-zA-Z0-9_]*)=(.*)') {
        $name = $matches[1]
        $value = $matches[2] -replace '^"|"$'
        [Environment]::SetEnvironmentVariable($name, $value, "Process")
    }
}

# Run the database creation script
Write-Host "Running database creation script..." -ForegroundColor Yellow
yarn db:create

# Check if database creation was successful
if ($LASTEXITCODE -eq 0) {
    Write-Host "Database created successfully!" -ForegroundColor Green
    
    # Run migrations to create tables
    Write-Host "Running database migrations..." -ForegroundColor Yellow
    yarn db:migrate
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Database migrations completed successfully!" -ForegroundColor Green
        
        # Optionally seed the database
        $seed = Read-Host "Do you want to seed the database with default data? (y/N)"
        if ($seed -eq 'y' -or $seed -eq 'Y') {
            Write-Host "Seeding database with default data..." -ForegroundColor Yellow
            yarn db:seed
            
            if ($LASTEXITCODE -eq 0) {
                Write-Host "Database seeded successfully!" -ForegroundColor Green
            } else {
                Write-Host "Error occurred while seeding the database." -ForegroundColor Red
            }
        }
    } else {
        Write-Host "Error occurred during database migrations." -ForegroundColor Red
    }
} else {
    Write-Host "Error occurred during database creation." -ForegroundColor Red
}

Write-Host "Database creation process completed." -ForegroundColor Cyan