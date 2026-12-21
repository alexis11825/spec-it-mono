# Script PowerShell para crear la base de datos PostgreSQL para la aplicación

# Valores por defecto
$DEFAULT_DB_HOST = "localhost"
$DEFAULT_DB_PORT = "5432"
$DEFAULT_DB_USER = "postgres"
$DEFAULT_DB_PASSWORD = "postgres"
$DEFAULT_DB_NAME = "web_user_dashboard"

# Usar variables de entorno si están definidas, de lo contrario usar valores por defecto
$DB_HOST = $env:DB_HOST ?: $DEFAULT_DB_HOST
$DB_PORT = $env:DB_PORT ?: $DEFAULT_DB_PORT
$DB_USER = $env:DB_USER ?: $DEFAULT_DB_USER
$DB_PASSWORD = $env:DB_PASSWORD ?: $DEFAULT_DB_PASSWORD
$DB_NAME = $env:DB_NAME ?: $DEFAULT_DB_NAME

Write-Host "Creando base de datos: $DB_NAME en $DB_HOST`:$DB_PORT"

# Comando para conectarse a PostgreSQL y crear la base de datos
# Primero verifica si la base de datos ya existe
try {
    $checkDbCmd = "SELECT 1 FROM pg_database WHERE datname='$DB_NAME';"
    $dbExists = psql -h $DB_HOST -p $DB_PORT -U $DB_USER -tAc $checkDbCmd 2>$null
    
    if ($dbExists -eq '1') {
        Write-Host "La base de datos '$DB_NAME' ya existe."
    } else {
        Write-Host "Creando la base de datos '$DB_NAME'..."
        $env:PGPASSWORD = $DB_PASSWORD
        createdb -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "Base de datos '$DB_NAME' creada exitosamente."
        } else {
            Write-Host "Error al crear la base de datos '$DB_NAME'."
            exit 1
        }
    }
} catch {
    Write-Host "Error al intentar conectarse a PostgreSQL. Asegúrate de que PostgreSQL esté instalado y en ejecución."
    Write-Host "Error: $_"
    exit 1
}

Write-Host "La base de datos está lista para ser usada por la aplicación."