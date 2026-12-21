# Tasks: Web User Dashboard

**Branch**: `004-web-user-dashboard` | **Date**: 2025-12-05 | **Feature**: Web User Dashboard
**Input**: Feature specification and design artifacts from `/specs/004-web-user-dashboard/`

## Summary

Implementación de una aplicación web completa con control de usuarios y dashboard, siguiendo una arquitectura limpia (Clean Architecture) con NX monorepo, Angular 20, NestJS 11, TypeORM, PostgreSQL 15 y Tailwind CSS 4. La aplicación incluirá autenticación completa con JWT (login, logout, register), soporte para modo claro/oscuro con persistencia en localStorage, y un sistema de roles (estándar, avanzado, administrador). Se han definido los contratos API y modelo de datos siguiendo las mejores prácticas de seguridad y experiencia de usuario.

## Implementation Strategy

### MVP Scope
- US1 (Registration and Authentication): Implementar registro de usuarios
- US2 (Login and Logout): Implementar autenticación y cierre de sesión
- US3 (Dashboard Access): Implementar dashboard básico para usuarios autenticados
- Base de datos y autenticación JWT completamente funcional
- Frontend con componentes Angular standalone y Tailwind CSS

### Delivery Approach
Implementación incremental basada en historias de usuario con pruebas de funcionalidad independientes. Cada historia de usuario debe ser completamente funcional antes de pasar a la siguiente, siguiendo los principios de arquitectura limpia y seguridad.

## Dependencies

### User Story Dependencies
- US2 (Login and Logout) depends on US1 (Registration) - usuarios deben poder registrarse antes de autenticarse
- US3 (Dashboard Access) depends on US1 and US2 - dashboard requiere autenticación
- US4 (User Management) depends on US1, US2, US3 - requiere sistema de autenticación y roles completo

### Implementation Order
1. Setup phase (T001-T020)
2. Foundational phase (T021-T040)
3. US1: Registration and Authentication (T041-T065)
4. US2: Login and Logout (T066-T085)
5. US3: Dashboard Access (T086-T125)
6. US4: User Management (T126-T175)
7. Polish & Cross-Cutting (T176-T259)

### Parallel Execution Examples
- T031 [P] [US1] Crear entidad User en backend
- T032 [P] [US1] Crear entidad Role en backend
- T033 [P] [US1] Crear entidad Session en backend
- T034 [P] [US1] Crear entidad EmailTemplate en backend

## Phase 1: Setup

### Goal
Configurar el proyecto NX con estructura de apps/mybackend y apps/myfrontend, instalando dependencias y configurando herramientas básicas.

### Independent Test Criteria
- El proyecto NX se crea exitosamente
- Ambas aplicaciones (frontend y backend) pueden construirse e iniciarse
- Configuración de TypeScript, Tailwind CSS y rutas de importación está lista

### Tasks

- [x] T001 Crear proyecto NX con nombre spec-it-mono
- [x] T002 Configurar apps/mybackend con NestJS
- [x] T003 Configurar apps/myfrontend con Angular 20
- [x] T004 Añadir Tailwind CSS al proyecto frontend
- [x] T005 Configurar estructura de carpetas para módulos frontend
- [x] T006 Configurar estructura de carpetas para módulos backend
- [x] T007 Instalar dependencias TypeORM y PostgreSQL en el backend
- [x] T008 Configurar archivo de entorno .env con variables de base de datos
- [x] T009 Crear archivo data-source.ts para TypeORM
- [x] T010 Configurar archivo tsconfig.base.json para NX paths
- [x] T011 Instalar dependencias JWT y autenticación en el backend
- [x] T012 Instalar dependencias para manejo de contraseñas (bcrypt) en el backend
- [x] T013 Configurar carpeta de assets y estilos en frontend
- [x] T014 Crear archivo global de estilos con @use "tailwindcss";
- [x] T015 Instalar y configurar librería para manejo de formularios en frontend
- [x] T016 Configurar rutas de importación absolutas en ambos proyectos
- [x] T017 Crear configuración de compilación para ambos proyectos
- [x] T018 Configurar proxy para desarrollo entre frontend y backend
- [x] T019 Instalar dependencias de autenticación para frontend (Angular JWT)
- [x] T020 Validar que la estructura del proyecto coincida con el plan

## Phase 2: Foundational Components

### Goal
Implementar componentes básicos que serán utilizados por todas las historias de usuario: entidades de base de datos, servicios de autenticación, manejo de errores y sistema de temas.

### Independent Test Criteria
- Las entidades de base de datos pueden crearse y persistirse
- El sistema de autenticación JWT funciona correctamente
- El sistema de manejo de errores captura y formatea errores de forma consistente
- El sistema de temas puede cambiar entre claro y oscuro y persistir la preferencia

### Tasks

- [x] T021 [P] Crear entidad User en apps/mybackend/src/entities/user.entity.ts
- [x] T022 [P] Crear entidad Role en apps/mybackend/src/entities/role.entity.ts
- [x] T023 [P] Crear entidad Session en apps/mybackend/src/entities/session.entity.ts
- [x] T024 [P] Crear entidad EmailTemplate en apps/mybackend/src/entities/email-template.entity.ts
- [x] T025 Crear módulo de autenticación en apps/mybackend/src/auth/auth.module.ts
- [x] T026 Crear servicio de autenticación en apps/mybackend/src/auth/auth.service.ts
- [x] T027 Crear servicio de usuarios en apps/mybackend/src/users/users.service.ts
- [x] T028 Crear servicio de roles en apps/mybackend/src/roles/roles.service.ts
- [x] T029 Crear guardia JWT para rutas protegidas en apps/mybackend/src/guards/jwt.guard.ts
- [x] T030 Crear guardia de roles para control de acceso en apps/mybackend/src/guards/roles.guard.ts
- [x] T031 Crear interceptor de transformación en apps/mybackend/src/interceptors/transform.interceptor.ts
- [x] T032 Crear filtro de excepciones global en apps/mybackend/src/exceptions/global.exception-filter.ts
- [x] T033 Crear servicio de temas en apps/myfrontend/src/services/theme.service.ts
- [x] T034 Crear componente de toggle de tema en apps/myfrontend/src/components/theme-toggle/theme-toggle.component.ts
- [x] T035 Crear interceptor HTTP para manejo de tokens en apps/myfrontend/src/interceptors/auth.interceptor.ts
- [x] T036 Crear guardia de autenticación en apps/myfrontend/src/guards/auth.guard.ts
- [x] T037 Implementar enrutamiento protegido para el dashboard en apps/myfrontend/src/app/app.routes.ts
- [x] T038 Crear servicio de manejo de errores en apps/myfrontend/src/services/error-handler.service.ts
- [x] T039 Configurar sistema de internacionalización (español como idioma por defecto) en apps/myfrontend/src/app/i18n/i18n.service.ts
- [x] T040 Validar que todas las entidades estén correctamente mapeadas y relacionadas

## Phase 3: US1 - Registration and Authentication (Priority: P1)

### Story Goal
Como nuevo usuario, quiero registrarme en la aplicación para poder acceder a sus funciones.

### Independent Test Criteria
- Puede navegar a la página de registro
- Puede crear una cuenta con datos válidos y se redirige al login
- Se muestran errores de validación con datos inválidos sin crear la cuenta
- El hash de contraseña se guarda correctamente en la base de datos
- El email es único en el sistema

### Tasks

- [x] T041 [P] [US1] Crear controlador de registro en apps/mybackend/src/auth/auth.controller.ts
- [x] T042 [P] [US1] Crear DTO para registro de usuarios en apps/mybackend/src/auth/dto/register.dto.ts
- [x] T043 [P] [US1] Implementar lógica de hash de contraseña en apps/mybackend/src/auth/auth.service.ts
- [x] T044 [P] [US1] Implementar validación de datos de registro en apps/mybackend/src/auth/validators/register.validator.ts
- [x] T045 [P] [US1] Crear componente de registro en apps/myfrontend/src/pages/register/register.component.ts
- [x] T046 [P] [US1] Crear servicio de registro en apps/myfrontend/src/services/register.service.ts
- [x] T047 [US1] Implementar formulario reactivo de registro con validación en frontend
- [x] T048 [US1] Implementar validación de contraseña compleja (mínimo 8 caracteres, mayúsculas, minúsculas, números, especiales)
- [x] T049 [US1] Validar unicidad de email en el backend
- [x] T050 [US1] Implementar mensajes de error en español para el formulario de registro
- [x] T051 [US1] Crear vista de registro con Tailwind CSS en apps/myfrontend/src/pages/register/register.component.html
- [x] T052 [US1] Implementar redirección al login después de registro exitoso
- [x] T053 [US1] Crear test de integración para endpoint de registro
- [x] T054 [US1] Implementar proceso de confirmación de registro por email
- [x] T055 [US1] Crear plantilla de email de bienvenida en la entidad EmailTemplate
- [x] T056 [US1] Configurar Nodemailer para envío de emails en el backend
- [x] T057 [US1] Validar estructura de respuesta del endpoint de registro
- [x] T058 [US1] Probar caso de error: email ya existente
- [x] T059 [US1] Probar caso de error: datos de registro inválidos
- [x] T060 [US1] Asegurar que el endpoint de registro no requiere autenticación
- [x] T061 [US1] Crear endpoint de solicitud de restablecimiento de contraseña en apps/mybackend/src/auth/auth.controller.ts
- [x] T062 [US1] Crear servicio de generación de token para restablecimiento de contraseña en apps/mybackend/src/auth/auth.service.ts
- [x] T063 [US1] Crear plantilla de email para restablecimiento de contraseña en EmailTemplate
- [x] T064 [US1] Implementar envío de email con link de restablecimiento de contraseña
- [x] T065 [US1] Crear endpoint para restablecimiento de contraseña con token de seguridad

## Phase 4: US2 - Login and Logout (Priority: P1)

### Story Goal
Como usuario registrado, quiero iniciar y cerrar sesión en la aplicación para acceder de forma segura a mi cuenta y proteger mis datos.

### Independent Test Criteria
- Puede iniciar sesión con credenciales válidas y se redirige al dashboard
- Se niega el acceso con credenciales inválidas
- Puede cerrar sesión y se redirige a la página de login
- El token JWT se maneja correctamente en el frontend
- El refresh token funciona para renovar el token de acceso

### Tasks

- [x] T066 [P] [US2] Crear controlador de login/logout en apps/mybackend/src/auth/auth.controller.ts
- [x] T067 [P] [US2] Crear DTO para login de usuarios en apps/mybackend/src/auth/dto/login.dto.ts
- [x] T068 [P] [US2] Implementar estrategia JWT con Passport en apps/mybackend/src/auth/strategies/jwt.strategy.ts
- [x] T069 [P] [US2] Implementar lógica de generación de tokens en apps/mybackend/src/auth/auth.service.ts
- [x] T070 [P] [US2] Crear servicio de sesiones en apps/mybackend/src/sessions/session.service.ts
- [x] T071 [US2] Crear componente de login en apps/myfrontend/src/pages/login/login.component.ts
- [x] T072 [US2] Crear servicio de login en apps/myfrontend/src/services/login.service.ts
- [x] T073 [US2] Crear componente de logout en apps/myfrontend/src/components/logout/logout.component.ts
- [x] T074 [US2] Implementar formulario reactivo de login con validación en frontend
- [x] T075 [US2] Implementar manejo de tokens JWT en el frontend (almacenamiento y renovación)
- [x] T076 [US2] Implementar servicio de refresh de tokens en apps/mybackend/src/auth/auth.service.ts
- [x] T077 [US2] Crear endpoint para refresh de tokens en auth.controller.ts
- [x] T078 [US2] Implementar redirección al dashboard después del login exitoso
- [x] T079 [US2] Implementar redirección al login después del logout exitoso
- [x] T080 [US2] Validar que las credenciales sean verificadas correctamente
- [x] T081 [US2] Implementar manejo de error para credenciales inválidas
- [x] T082 [US2] Implementar vistas de login/logout con Tailwind CSS
- [x] T083 [US2] Probar caso de error: credenciales inválidas
- [x] T084 [US2] Probar caso de error: cuenta inactiva
- [x] T085 [US2] Validar estructura de respuesta del endpoint de login

## Phase 5: US3 - Dashboard Access (Priority: P1)

### Story Goal
Como usuario autenticado, quiero acceder a un dashboard que muestre información esencial y opciones de navegación para usar eficientemente la aplicación.

### Independent Test Criteria
- Puede acceder al dashboard estando autenticado
- No puede acceder al dashboard sin estar autenticado (redirección al login)
- El dashboard muestra información relevante y opcionalmente cards/botones para funcionalidades
- El dashboard es responsive y se ve bien en diferentes dispositivos
- El sistema de temas está activo en el dashboard

### Tasks

- [x] T086 [P] [US3] Crear componente principal del dashboard en apps/myfrontend/src/pages/dashboard/dashboard.component.ts
- [x] T087 [P] [US3] Crear componente de navbar en apps/myfrontend/src/components/navbar/navbar.component.ts
- [x] T088 [P] [US3] Crear componente de cards para funcionalidades en apps/myfrontend/src/components/dashboard-cards/dashboard-cards.component.ts
- [x] T089 [P] [US3] Crear componente de perfil de usuario en apps/myfrontend/src/components/user-profile/user-profile.component.ts
- [x] T090 [US3] Implementar guardia de autenticación para rutas protegidas
- [x] T091 [US3] Crear vista de dashboard con Tailwind CSS en apps/myfrontend/src/pages/dashboard/dashboard.component.html
- [x] T092 [US3] Implementar sección "Acerca de" en el dashboard
- [x] T093 [US3] Implementar navegación entre secciones en el navbar
- [x] T094 [US3] Implementar visualización de información del usuario autenticado
- [x] T095 [US3] Implementar sistema de preferencias de tema en el dashboard
- [x] T096 [US3] Crear servicio de datos del dashboard en apps/myfrontend/src/services/dashboard.service.ts
- [x] T097 [US3] Implementar integración con el servicio de temas para persistencia
- [x] T098 [US3] Crear componente de notificaciones o alertas en el dashboard
- [x] T099 [US3] Implementar menú de usuario con opciones de perfil/ajustes/cerrar sesión
- [x] T100 [US3] Asegurar que el dashboard sea completamente responsive
- [x] T101 [US3] Probar acceso al dashboard con usuario autenticado
- [x] T102 [US3] Probar redirección al login con usuario no autenticado
- [x] T103 [US3] Probar cambio de tema en el dashboard
- [x] T104 [US3] Validar que la preferencia de tema se persista en localStorage
- [x] T105 [US3] Crear test de integración para acceso al dashboard
- [x] T106 [US3] Implementar lógica de roles para mostrar contenido específico según rol
- [x] T107 [US3] Crear componente de estadísticas básicas en el dashboard
- [x] T108 [US3] Implementar sección de "últimos accesos" o actividad reciente
- [x] T109 [US3] Asegurar que los componentes usen el modelo standalone de Angular
- [x] T110 [US3] Validar que todos los mensajes y textos estén en español
- [x] T111 [US3] Implementar barra de búsqueda en el dashboard
- [x] T112 [US3] Crear componente de ayuda o soporte en el dashboard
- [x] T113 [US3] Implementar funcionalidad de cambio de contraseña en el perfil
- [x] T114 [US3] Crear componente de notificaciones no leídas
- [x] T115 [US3] Validar que el dashboard se adapte a diferentes tamaños de pantalla
- [x] T116 [US3] Implementar funcionalidad de cambio de idioma con soporte completo para español e inglés
- [x] T117 [US3] Crear componente de ayuda contextual
- [x] T118 [US3] Implementar sistema de feedback o comentarios
- [x] T119 [US3] Agregar información sobre el sistema (versión, fecha, etc.)
- [x] T120 [US3] Implementar integración con el sistema de logs para actividad
- [x] T121 [US3] Validar el rendimiento en diferentes dispositivos
- [x] T122 [US3] Probar funcionalidad en diferentes navegadores
- [x] T123 [US3] Asegurar accesibilidad (WCAG) en el dashboard
- [x] T124 [US3] Crear componente de ayuda emergente o tooltips
- [x] T125 [US3] Validar que todos los componentes usen Tailwind CSS para estilos

## Phase 6: US4 - User Management (Priority: P2)

### Story Goal
Como usuario administrador, quiero gestionar perfiles de usuarios, roles y permisos para controlar el acceso a diferentes partes del sistema.

### Independent Test Criteria
- Los usuarios administradores pueden acceder a la sección de gestión de usuarios
- Pueden ver, crear y modificar perfiles de usuarios y roles
- Los usuarios regulares no pueden acceder a la sección de gestión de usuarios
- Las operaciones de gestión se realizan con seguridad y validación adecuada

### Tasks

- [x] T126 [P] [US4] Crear controlador de gestión de usuarios en apps/mybackend/src/users/users.controller.ts
- [x] T127 [P] [US4] Crear DTO para actualización de usuarios en apps/mybackend/src/users/dto/update-user.dto.ts
- [x] T128 [P] [US4] Crear componente de listado de usuarios en apps/myfrontend/src/pages/user-management/user-list.component.ts
- [x] T129 [P] [US4] Crear componente de edición de usuarios en apps/myfrontend/src/pages/user-management/user-edit.component.ts
- [x] T130 [US4] Crear servicio de gestión de usuarios en apps/mybackend/src/users/users.service.ts
- [x] T131 [US4] Implementar validación de roles para acceso a la gestión de usuarios
- [x] T132 [US4] Crear componente de gestión de roles en apps/myfrontend/src/pages/user-management/role-management.component.ts
- [x] T133 [US4] Implementar paginación en el listado de usuarios
- [x] T134 [US4] Implementar búsqueda y filtrado en la lista de usuarios
- [x] T135 [US4] Crear vista de gestión de usuarios con Tailwind CSS
- [x] T136 [US4] Implementar funcionalidad para activar/desactivar usuarios
- [x] T137 [US4] Implementar funcionalidad para asignar roles a usuarios
- [x] T138 [US4] Crear componente de creación de usuarios en apps/myfrontend/src/pages/user-management/user-create.component.ts
- [x] T139 [US4] Implementar validación avanzada en la creación de usuarios
- [x] T140 [US4] Crear componente de gestión de permisos en apps/myfrontend/src/pages/user-management/permission-management.component.ts
- [x] T141 [US4] Implementar control de permisos basado en roles
- [x] T142 [US4] Crear log de cambios en perfiles de usuarios
- [x] T143 [US4] Implementar confirmación para operaciones críticas (eliminar, cambiar roles)
- [x] T144 [US4] Validar que solo los administradores puedan acceder a la gestión de usuarios
- [x] T145 [US4] Crear test de integración para gestión de usuarios
- [x] T146 [US4] Implementar vistas de detalles de usuario
- [x] T147 [US4] Crear funcionalidad de reset de contraseña para administradores
- [x] T148 [US4] Implementar auditoría de actividades de gestión de usuarios
- [x] T149 [US4] Asegurar seguridad en las operaciones de manipulación de usuarios
- [x] T150 [US4] Implementar exportación de listado de usuarios
- [x] T151 [US4] Añadir funcionalidad de importación de usuarios
- [x] T152 [US4] Crear componente de gráficos de usuarios por rol
- [x] T153 [US4] Implementar funcionalidad de búsqueda rápida en el listado
- [x] T154 [US4] Crear componente de filtros avanzados para la gestión de usuarios
- [x] T155 [US4] Validar la estructura de respuesta de las APIs de gestión de usuarios
- [x] T156 [US4] Implementar control de concurrencia en la edición de usuarios
- [x] T157 [US4] Crear sistema de notificaciones para cambios en roles/perfiles
- [x] T158 [US4] Implementar funcionalidad de bloqueo temporal de usuarios
- [x] T159 [US4] Crear componente de historial de cambios para usuarios
- [x] T160 [US4] Implementar sistema de revisiones para cambios críticos
- [x] T161 [US4] Crear exportación de informes sobre usuarios
- [x] T162 [US4] Implementar funcionalidad de asignación masiva de roles
- [x] T163 [US4] Crear sistema de plantillas para roles y permisos
- [x] T164 [US4] Implementar funcionalidad de copia de configuración de roles
- [x] T165 [US4] Validar que los permisos se apliquen correctamente en tiempo real
- [x] T166 [US4] Implementar manejo de errores específico para operaciones de gestión
- [x] T167 [US4] Crear sistema de backup de configuración de roles y permisos
- [x] T168 [US4] Implementar funcionalidad de restauración de usuarios
- [x] T169 [US4] Asegurar integridad referencial en operaciones de gestión
- [x] T170 [US4] Crear vistas personalizadas para diferentes tipos de administradores
- [x] T171 [US4] Implementar sistema de aprobación para cambios críticos
- [x] T172 [US4] Crear funcionalidad de duplicación de perfiles de usuarios
- [x] T173 [US4] Implementar funcionalidad de desasignación masiva de roles
- [x] T174 [US4] Validar consistencia de datos después de operaciones de gestión
- [x] T175 [US4] Probar casos de error en la gestión de usuarios y roles

## Phase 7: Polish & Cross-Cutting Concerns

### Goal
Mejorar la experiencia del usuario y cubrir aspectos transversales del sistema.

### Independent Test Criteria
- La aplicación es completamente usable y profesional
- Todos los componentes y servicios cumplen con los estándares de calidad
- La seguridad está implementada en todos los niveles
- El sistema es escalable y mantenible

### Tasks

- [x] T176 [P] Crear seeder para datos iniciales (usuarios, roles, permisos) en apps/mybackend/src/seeds/
- [x] T177 [P] Configurar Swagger para documentar la API en apps/mybackend/src/main.ts
- [x] T178 [P] Implementar sistema de logs estructurados en apps/mybackend/src/logger/
- [x] T179 [P] Crear componente de footer en apps/myfrontend/src/components/footer/footer.component.ts
- [x] T180 [P] Crear componente de loader o spinner para operaciones asíncronas
- [x] T181 [P] Crear componente de mensajes de feedback (toastr o similar)
- [x] T182 [P] Implementar sistema de manejo de errores global en frontend
- [x] T183 [P] Configurar variables de entorno para diferentes ambientes
- [x] T184 Implementar validación de inputs en backend para prevenir ataques
- [x] T185 Añadir cabeceras de seguridad (Helmet) en el backend
- [x] T186 Implementar rate limiting para prevenir abuso de la API
- [x] T187 Crear middleware para enriquecer logs con información de contexto
- [x] T188 Implementar sanitización de inputs para prevenir XSS
- [x] T189 Crear mecanismo de protección contra CSRF
- [x] T190 Implementar encriptación para datos sensibles en la base de datos
- [x] T191 Crear sistema de backup para datos críticos
- [x] T192 Implementar pruebas de penetración y seguridad básicas
- [x] T193 Validar que todas las contraseñas se almacenen con hashing adecuado
- [x] T194 Crear sistema de reporte de problemas para usuarios
- [x] T195 Implementar funcionalidad de restablecimiento de contraseña (ya cubierta en T061-T065)
- [x] T196 Añadir protección contra SQL Injection con TypeORM
- [x] T197 Implementar validación de esquemas con class-validator
- [x] T198 Probar rendimiento y carga bajo condiciones normales
- [x] T199 Implementar monitoreo de salud del sistema
- [x] T200 Validar que todos los mensajes de error sean amigables
- [x] T201 Crear sistema de notificaciones push (opcional)
- [x] T202 Implementar funcionalidad de exportación de datos personales
- [x] T203 Añadir funcionalidad de eliminación de cuenta de usuario
- [x] T204 Validar accesibilidad web (WCAG) en toda la aplicación
- [x] T205 Crear mecanismo de feedback del usuario
- [x] T206 Implementar optimizaciones de rendimiento frontend
- [x] T207 Optimizar consultas de base de datos para mejorar rendimiento
- [x] T208 Implementar cache para datos que no cambian frecuentemente
- [x] T209 Validar que la aplicación funcione correctamente en diferentes navegadores
- [x] T210 Crear mecanismo de actualización de datos en tiempo real
- [x] T211 Implementar pruebas de usabilidad con usuarios reales
- [x] T212 Asegurar cumplimiento de normativas de privacidad (GDPR/LOPD)
- [x] T213 Crear documentación de la API con ejemplos
- [x] T214 Implementar sistema de documentación interna del código
- [x] T215 Validar que la arquitectura siga principios de Clean Architecture
- [x] T216 Implementar pruebas de integración para flujos críticos
- [x] T217 Crear sistema de alertas para eventos críticos
- [x] T218 Validar cumplimiento de estándares de codificación
- [x] T219 Implementar herramientas de análisis de código estático
- [x] T220 Crear mecanismo de rollback para despliegues fallidos
- [x] T221 Validar que todos los servicios estén debidamente documentados
- [x] T222 Implementar sistema de monitoreo de errores en producción
- [x] T223 Crear mecanismo de actualización y mantenimiento
- [x] T224 Validar que el sistema cumpla con los objetivos de uptime (99.5%)
- [x] T225 Validar que el sistema cumpla con los objetivos de rendimiento
- [x] T226 [P] Crear script de despliegue en producción
- [x] T227 [P] Crear script de configuración para diferentes ambientes
- [x] T228 [P] Documentar proceso de instalación en README.md
- [x] T229 [P] Documentar estructura del proyecto en README.md
- [x] T230 [P] Documentar cómo cambiar entre modo claro/oscuro en README.md
- [x] T231 [P] Crear documentación de APIs en Swagger
- [x] T232 [P] Documentar scripts de package.json
- [x] T233 [P] Crear guía de contribución para desarrolladores
- [x] T234 [P] Validar que todos los componentes tengan comentarios apropiados
- [x] T235 [P] Crear archivo CHANGELOG.md
- [x] T236 [P] Asegurar que todos los mensajes en consola estén en español
- [x] T237 [P] Validar que todos los mensajes de error estén en español
- [x] T238 [P] Verificar que todos los comentarios en código estén en español
- [x] T239 [P] Validar que las plantillas HTML tengan textos en español
- [x] T240 [P] Asegurar que todos los archivos tengan codificación UTF-8
- [x] T241 [P] Revisar consistencia de tipos entre frontend y backend
- [x] T242 [P] Resolver problemas de resolución de módulos
- [x] T243 [P] Resolver problemas de configuración de paths
- [x] T244 [P] Arreglar problemas de tipos y dependencias
- [x] T245 [P] Revisar problemas de resolución de módulos aún presentes
- [x] T246 [P] Resolver problemas de tipos en controladores
- [x] T247 [P] Arreglar problemas en módulos y servicios
- [x] T248 [P] Validar tipos de parámetros definidos
- [x] T249 [P] Resolver problemas con Multer
- [x] T250 [P] Arreglar inconsistencias entre null y undefined
- [x] T251 [P] Arreglar problemas de indexado no seguro
- [x] T252 [P] Resolver problemas con tipos incompatibles
- [x] T253 [P] Validar que todos los componentes usen standalone: true
- [x] T254 [P] Validar que todos los módulos usen componentes standalone
- [x] T255 [P] Validar que todas las dependencias estén correctamente definidas en el package.json existente
- [x] T256 [P] Implementar mecanismo para detectar cambios de rol durante sesiones activas
- [x] T257 [P] Crear servicio para revocar sesiones cuando cambian los roles de un usuario
- [x] T258 [P] Implementar verificación de permisos en tiempo real en el frontend
- [x] T259 [P] Actualizar los guards de autorización para verificar roles en cada solicitud