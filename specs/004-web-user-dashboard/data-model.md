# Modelo de Datos: Web User Dashboard

## Entidades del Sistema

### User
**Descripción**: Representa un usuario del sistema
- **id**: number (PK, auto-incremental)
- **email**: string (único, obligatorio, formato email)
- **password**: string (hash de contraseña, obligatorio, mínimo 8 caracteres con caracteres especiales)
- **firstName**: string (obligatorio, máximo 50 caracteres)
- **lastName**: string (obligatorio, máximo 50 caracteres)
- **roleId**: number (FK a Role, por defecto 1 - Usuario estándar)
- **profilePicture**: string | null (ruta de imagen opcional)
- **createdAt**: Date (por defecto fecha actual)
- **lastLogin**: Date | null (última fecha de inicio de sesión)
- **isActive**: boolean (por defecto true)
- **themePreference**: string (por defecto 'light', valores posibles: 'light', 'dark')

**Relaciones**:
- Many-to-One con Role (usuario tiene un rol)
- One-to-Many con Session (un usuario puede tener múltiples sesiones)

**Validaciones**:
- Email único en la base de datos
- Contraseña con requisitos de complejidad
- Validación de formato de email

### Role
**Descripción**: Define los niveles de acceso y permisos
- **id**: number (PK, auto-incremental)
- **name**: string (único, obligatorio, valores posibles: 'standard', 'advanced', 'admin')
- **description**: string (obligatorio, máximo 200 caracteres)
- **permissions**: string[] (permisos asociados en formato JSON)

**Relaciones**:
- One-to-Many con User (un rol puede tener múltiples usuarios)

### Session
**Descripción**: Representa una sesión de usuario activa
- **id**: number (PK, auto-incremental)
- **userId**: number (FK a User, obligatorio)
- **token**: string (único, obligatorio, JWT token)
- **refreshToken**: string (único, obligatorio, refresh token)
- **expiresAt**: Date (obligatorio, fecha de expiración)
- **createdAt**: Date (por defecto fecha actual)
- **lastAccessed**: Date (por defecto fecha actual)
- **isActive**: boolean (por defecto true)

**Relaciones**:
- Many-to-One con User (sesión pertenece a un usuario)

### EmailTemplate
**Descripción**: Contiene plantillas para correos electrónicos del sistema
- **id**: number (PK, auto-incremental)
- **name**: string (único, obligatorio, valores posibles: 'registration', 'password-reset', 'confirmation')
- **subject**: string (obligatorio, máximo 100 caracteres)
- **body**: string (contenido HTML, obligatorio)
- **createdAt**: Date (por defecto fecha actual)
- **updatedAt**: Date (por defecto fecha actual, actualizado automáticamente)

## Diagrama de Relaciones

```
User (1) <---> (M) Role
User (1) <---> (M) Session
```

## Estados y Transiciones

### User
- **Estado Activo**: isActive = true, el usuario puede acceder al sistema
- **Estado Inactivo**: isActive = false, el usuario no puede acceder al sistema
- **Transición**: Activar/Desactivar a través de administración o auto-activación (en caso de registro)

### Session
- **Estado Activa**: isActive = true y expiresAt > fecha actual
- **Estado Expirada**: expiresAt < fecha actual
- **Estado Revocada**: isActive = false (cerrada explícitamente por el usuario o administrador)
- **Transición**: Crear sesión en login, desactivar en logout, expirar automáticamente

## Validaciones de Dominio

1. **Autenticación**: 
   - Contraseña debe cumplir con requisitos de complejidad
   - Email debe ser único en el sistema
   - Credenciales deben ser válidas para iniciar sesión

2. **Autorización**:
   - Acceso a recursos basado en rol y permisos
   - Token JWT debe ser válido y no expirado
   - Refresh token puede usarse hasta que expire

3. **Integridad de Datos**:
   - Campos obligatorios deben estar presentes
   - Formatos de datos deben cumplir con estándares (email, fechas, etc.)
   - Restricciones de longitud deben respetarse

## Consideraciones de Seguridad

1. **Contraseñas**: Deben ser almacenadas como hash bcrypt con sal
2. **Tokens**: JWT deben tener tiempo de expiración y ser renovados con refresh tokens
3. **Sesiones**: Debe haber un límite de sesiones concurrentes por usuario
4. **Datos Sensibles**: Campos como tokens deben estar protegidos y no exponerse en APIs públicas