# Role Control Application Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Crear una aplicación completa de control de roles (admin, advanced, user) con backend en NestJS 10 y frontend en Angular 20, incluyendo autenticación JWT, login, logout, gestión de usuarios y permisos.

**Architecture:** Aplicación monorepo NX con backend NestJS en `apps/back` y frontend Angular en `apps/front`. El backend expone API REST con autenticación JWT y el frontend consume estos servicios con guards de ruta basados en roles.

**Tech Stack:** NestJS 10, Angular 20, TypeORM 0.3.x, PostgreSQL 15, Tailwind CSS 4, JWT, Passport, bcrypt, class-validator, RxJS

---

## File Structure Overview

### Backend (`apps/back`)
```
apps/back/
├── src/
│   ├── main.ts                          # Punto de entrada
│   ├── app.module.ts                    # Módulo principal
│   ├── common/                          # Utilidades compartidas
│   │   ├── decorators/
│   │   │   ├── roles.decorator.ts       # Decorador @Roles()
│   │   │   └── public.decorator.ts      # Decorador @Public()
│   │   ├── guards/
│   │   │   ├── jwt-auth.guard.ts        # Guard JWT
│   │   │   └── roles.guard.ts           # Guard de roles
│   │   ├── interceptors/
│   │   │   └── response.interceptor.ts  # Interceptor de respuestas
│   │   └── filters/
│   │       └── http-exception.filter.ts # Filtro de excepciones
│   ├── config/
│   │   ├── database.config.ts           # Configuración DB
│   │   ├── jwt.config.ts                # Configuración JWT
│   │   └── app.config.ts                # Configuración app
│   ├── entities/                        # Entidades TypeORM
│   │   ├── user.entity.ts
│   │   ├── role.entity.ts
│   │   └── permission.entity.ts
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.module.ts
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.service.ts
│   │   │   ├── dto/
│   │   │   │   ├── login.dto.ts
│   │   │   │   └── register.dto.ts
│   │   │   └── strategies/
│   │   │       └── jwt.strategy.ts
│   │   ├── users/
│   │   │   ├── users.module.ts
│   │   │   ├── users.controller.ts
│   │   │   ├── users.service.ts
│   │   │   └── dto/
│   │   │       ├── create-user.dto.ts
│   │   │       └── update-user.dto.ts
│   │   ├── roles/
│   │   │   ├── roles.module.ts
│   │   │   ├── roles.controller.ts
│   │   │   ├── roles.service.ts
│   │   │   └── dto/
│   │   │       ├── create-role.dto.ts
│   │   │       └── update-role.dto.ts
│   │   └── permissions/
│   │       ├── permissions.module.ts
│   │       ├── permissions.controller.ts
│   │       ├── permissions.service.ts
│   │       └── dto/
│   │           └── create-permission.dto.ts
│   └── database/
│       └── seeders/
│           └── initial-data.seeder.ts   # Seed inicial (roles, permisos)
├── tsconfig.json
├── project.json
└── .env
```

### Frontend (`apps/front`)
```
apps/front/
├── src/
│   ├── app/
│   │   ├── app.component.ts             # Componente raíz
│   │   ├── app.component.html
│   │   ├── app.component.scss
│   │   ├── app.config.ts                # Configuración app
│   │   ├── app.routes.ts                # Rutas principales
│   │   ├── core/                        # Servicios y guards
│   │   │   ├── interceptors/
│   │   │   │   └── auth.interceptor.ts  # Interceptor JWT
│   │   │   ├── guards/
│   │   │   │   └── auth.guard.ts        # Guard de autenticación
│   │   │   ├── services/
│   │   │   │   ├── auth.service.ts      # Servicio auth
│   │   │   │   ├── user.service.ts      # Servicio usuarios
│   │   │   │   ├── role.service.ts      # Servicio roles
│   │   │   │   └── permission.service.ts# Servicio permisos
│   │   │   └── models/
│   │   │       ├── user.model.ts
│   │   │       ├── role.model.ts
│   │   │       └── permission.model.ts
│   │   ├── shared/                      # Componentes compartidos
│   │   │   ├── components/
│   │   │   │   ├── header/
│   │   │   │   │   ├── header.component.ts
│   │   │   │   │   └── header.component.html
│   │   │   │   ├── sidebar/
│   │   │   │   │   ├── sidebar.component.ts
│   │   │   │   │   └── sidebar.component.html
│   │   │   │   └── loading/
│   │   │   │       ├── loading.component.ts
│   │   │   │       └── loading.component.html
│   │   │   ├── directives/
│   │   │   │   └── has-role.directive.ts# Directiva *hasRole
│   │   │   └── pipes/
│   │   │       └── role-name.pipe.ts    # Pipe para nombres de rol
│   │   ├── features/                    # Módulos de características
│   │   │   ├── auth/
│   │   │   │   ├── pages/
│   │   │   │   │   ├── login/
│   │   │   │   │   │   ├── login.component.ts
│   │   │   │   │   │   ├── login.component.html
│   │   │   │   │   │   └── login.component.scss
│   │   │   │   │   └── register/
│   │   │   │   │       ├── register.component.ts
│   │   │   │   │       ├── register.component.html
│   │   │   │   │       └── register.component.scss
│   │   │   │   └── auth.routes.ts
│   │   │   ├── dashboard/
│   │   │   │   ├── pages/
│   │   │   │   │   └── dashboard/
│   │   │   │   │       ├── dashboard.component.ts
│   │   │   │   │       ├── dashboard.component.html
│   │   │   │   │       └── dashboard.component.scss
│   │   │   │   └── dashboard.routes.ts
│   │   │   ├── users/
│   │   │   │   ├── pages/
│   │   │   │   │   ├── user-list/
│   │   │   │   │   │   ├── user-list.component.ts
│   │   │   │   │   │   ├── user-list.component.html
│   │   │   │   │   │   └── user-list.component.scss
│   │   │   │   │   └── user-form/
│   │   │   │   │       ├── user-form.component.ts
│   │   │   │   │       ├── user-form.component.html
│   │   │   │   │       └── user-form.component.scss
│   │   │   │   └── users.routes.ts
│   │   │   ├── roles/
│   │   │   │   ├── pages/
│   │   │   │   │   ├── role-list/
│   │   │   │   │   │   ├── role-list.component.ts
│   │   │   │   │   │   ├── role-list.component.html
│   │   │   │   │   │   └── role-list.component.scss
│   │   │   │   │   └── role-form/
│   │   │   │   │       ├── role-form.component.ts
│   │   │   │   │       ├── role-form.component.html
│   │   │   │   │       └── role-form.component.scss
│   │   │   │   └── roles.routes.ts
│   │   │   └── permissions/
│   │   │       ├── pages/
│   │   │       │   └── permission-list/
│   │   │       │       ├── permission-list.component.ts
│   │   │       │       ├── permission-list.component.html
│   │   │       │       └── permission-list.component.scss
│   │   │       └── permissions.routes.ts
│   │   └── styles/                      # Estilos globales
│   │       ├── _variables.scss          # Variables Tailwind
│   │       ├── _typography.scss         # Tipografía
│   │       └── _utilities.scss          # Utilidades
│   ├── assets/
│   │   └── images/
│   ├── environments/
│   │   ├── environment.ts
│   │   └── environment.prod.ts
│   ├── index.html
│   ├── main.ts
│   ├── styles.scss
│   └── tailwind.config.js
├── tsconfig.json
├── project.json
└── angular.json
```

---
