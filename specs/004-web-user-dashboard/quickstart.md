# Quickstart: Web User Dashboard

## Configuración del Proyecto

### Requisitos Previos

- Node.js (versión 18 o superior)
- Yarn (versión 1.22 o superior)
- PostgreSQL (versión 15 o superior)
- Angular CLI (versión 17 o superior)
- NestJS CLI (opcional)

### Instalación de Dependencias

1. Clonar el repositorio:
```bash
git clone <URL_DEL_REPOSITORIO>
cd spec-it-mono
```

2. Instalar dependencias del proyecto:
```bash
yarn install
```

### Configuración de Base de Datos

1. Crear base de datos PostgreSQL:
```bash
# Ejecutar script de creación de base de datos
yarn create-db
```
Opcionalmente, puedes ejecutar directamente el script:
```bash
# En Windows
.\create-db.bat

# En Linux/Mac
./create-db.sh
```

2. Configurar variables de entorno:
```bash
# Crear archivo .env en la raíz del proyecto
cp .env.example .env
```

Editar el archivo `.env` con la configuración de la base de datos:
```
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=tu_contraseña
DB_NAME=spec_it_db
```

3. Ejecutar migraciones:
```bash
yarn typeorm migration:run
```

## Estructura del Proyecto

```
spec-it-mono/
├── apps/
│   ├── myfrontend/          # Aplicación Angular frontend
│   └── mybackend/           # Aplicación NestJS backend
├── libs/                    # Librerías compartidas (si aplica)
├── specs/                   # Documentación y especificaciones
└── package.json             # Dependencias del monorepo
```

## Iniciar la Aplicación

### Desarrollo

1. Iniciar backend (en una terminal separada):
```bash
yarn start:backend
```

2. Iniciar frontend (en otra terminal separada):
```bash
yarn start:frontend
```

La aplicación estará disponible en `http://localhost:4200`

### Producción

1. Construir la aplicación:
```bash
yarn build
```

2. Iniciar la aplicación:
```bash
yarn start:prod
```

## Características Principales

### Autenticación de Usuarios
- Registro de nuevos usuarios
- Inicio de sesión con validación
- Cierre de sesión
- Renovación de tokens JWT

### Gestión de Perfiles
- Visualización de perfil de usuario
- Actualización de información personal
- Cambio de preferencias de tema

### Sistema de Temas
- Modo claro y oscuro
- Persistencia en localStorage
- Cambio dinámico de tema

### Gestión de Usuarios (Administradores)
- Listado de usuarios
- Visualización de detalles de usuario
- Administración de roles y permisos

## APIs Disponibles

### Autenticación
- `POST /auth/register` - Registrar nuevo usuario
- `POST /auth/login` - Iniciar sesión
- `POST /auth/logout` - Cerrar sesión
- `POST /auth/refresh` - Renovar token

### Usuarios
- `GET /users/profile` - Obtener perfil del usuario
- `PUT /users/profile` - Actualizar perfil del usuario
- `PUT /users/theme` - Actualizar preferencia de tema
- `GET /users` - Listar usuarios (solo admin)
- `GET /users/{id}` - Obtener usuario específico (solo admin)

## Scripts Útiles

- `yarn start:frontend` - Iniciar frontend Angular
- `yarn start:backend` - Iniciar backend NestJS
- `yarn build` - Construir la aplicación
- `yarn test` - Ejecutar pruebas (si existen)
- `yarn create-db` - Crear base de datos
- `yarn migrate` - Ejecutar migraciones
- `yarn seed` - Ejecutar semillas de datos

## Configuración Adicional

### Cambiar entre modo claro/oscuro
- El sistema detecta automáticamente la preferencia del sistema
- Se puede cambiar manualmente desde el menú de usuario
- La preferencia se almacena en localStorage

### Idioma
- El sistema está configurado en español como idioma principal
- Soporte preparado para inglés como idioma secundario