# Frontend Improvements Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement 7 frontend improvements in Angular 20 app: OnPush change detection, standardized error handling, error interceptor, signals migration, typed environments, lazy loading, and async email validation.

**Architecture:** Modular improvements across components, services, and configuration files. Each improvement is independent and can be tested separately. Follow Angular 20 best practices (standalone components, signals, functional interceptors).

**Tech Stack:** Angular 20, TypeScript 5.0+, Signals, RxJS, Functional Interceptors, Tailwind CSS v4

---

## Files to Modify

### Create:
- `apps/front/src/environments/environment.model.ts` - Environment interface
- `apps/front/src/app/core/interceptors/error.interceptor.ts` - Error interceptor

### Modify:
- `apps/front/src/app/features/auth/pages/register/register.component.ts` - OnPush + async email validation
- `apps/front/src/app/features/users/pages/user-list/user-list.component.ts` - Signals + error handling
- `apps/front/src/app/features/roles/pages/role-list/role-list.component.ts` - Signals + error handling
- `apps/front/src/app/features/permissions/pages/permission-list/permission-list.component.ts` - Signals + error handling
- `apps/front/src/app/features/users/users.routes.ts` - Lazy loading
- `apps/front/src/app/features/roles/roles.routes.ts` - Lazy loading
- `apps/front/src/app/features/permissions/permissions.routes.ts` - Lazy loading
- `apps/front/src/app/app.config.ts` - Register error interceptor
- `apps/front/src/environments/environment.ts` - Use interface
- `apps/front/src/environments/environment.prod.ts` - Use interface

---

## Chunk 1: Environment Typing (ÍTEM 6)

### Task 1: Create Environment Model Interface

**Files:**
- Create: `apps/front/src/environments/environment.model.ts`

- [ ] **Step 1: Create environment model interface**

```typescript
export interface EnvironmentConfig {
  production: boolean;
  apiUrl: string;
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/environments/environment.model.ts
git commit -m "feat: add typed environment configuration interface"
```

### Task 2: Update Environment Files

**Files:**
- Modify: `apps/front/src/environments/environment.ts`
- Modify: `apps/front/src/environments/environment.prod.ts`

- [ ] **Step 1: Update environment.ts**

```typescript
import { EnvironmentConfig } from './environment.model';

export const environment: EnvironmentConfig = {
  production: false,
  apiUrl: 'http://localhost:3000/api',
};
```

- [ ] **Step 2: Update environment.prod.ts**

```typescript
import { EnvironmentConfig } from './environment.model';

export const environment: EnvironmentConfig = {
  production: true,
  apiUrl: '/api',
};
```

- [ ] **Step 3: Commit**

```bash
git add apps/front/src/environments/environment.ts apps/front/src/environments/environment.prod.ts
git commit -m "feat: apply typed configuration to environment files"
```

---

## Chunk 2: Change Detection Strategy (ÍTEM 2)

### Task 3: Add OnPush to RegisterComponent

**Files:**
- Modify: `apps/front/src/app/features/auth/pages/register/register.component.ts`

- [ ] **Step 1: Add ChangeDetectionStrategy import and configuration**

```typescript
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  // ... rest of component stays the same
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/auth/pages/register/register.component.ts
git commit -m "perf: use OnPush change detection in RegisterComponent"
```

---

## Chunk 3: Standardized Error Handling (ÍTEM 3)

### Task 4: Update UserListComponent Error Handling

**Files:**
- Modify: `apps/front/src/app/features/users/pages/user-list/user-list.component.ts`

- [ ] **Step 1: Update error handling with proper typing**

```typescript
loadUsers(): void {
  this.loading = true;
  this.error = '';

  this.userService.getUsers().subscribe({
    next: (data) => {
      this.users = data;
      this.loading = false;
    },
    error: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Failed to load users. Please try again.';
      this.error = message;
      this.loading = false;
      console.error('UserList error:', err);
    },
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/users/pages/user-list/user-list.component.ts
git commit -m "feat: add standardized error handling in UserListComponent"
```

### Task 5: Update RoleListComponent Error Handling

**Files:**
- Modify: `apps/front/src/app/features/roles/pages/role-list/role-list.component.ts`

- [ ] **Step 1: Add error property and standardized error handling**

```typescript
export class RoleListComponent implements OnInit {
  private roleService = inject(RoleService);

  roles: Role[] = [];
  loading = false;
  error = '';

  ngOnInit(): void {
    this.loadRoles();
  }

  loadRoles(): void {
    this.loading = true;
    this.error = '';
    
    this.roleService.getRoles().subscribe({
      next: (data) => {
        this.roles = data;
        this.loading = false;
      },
      error: (err: unknown) => {
        const message = err instanceof Error ? err.message : 'Failed to load roles. Please try again.';
        this.error = message;
        this.loading = false;
        console.error('RoleList error:', err);
      },
    });
  }
}
```

- [ ] **Step 2: Update template to show error**

```typescript
template: `
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">Roles</h1>
      <p class="mt-1 text-sm text-gray-600">Manage roles and permissions</p>
    </div>

    @if (loading) {
    <div class="flex justify-center py-8">
      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
    </div>
    } @else if (error) {
    <div class="rounded-md bg-red-50 p-4 border border-red-200">
      <div class="flex">
        <div class="flex-shrink-0">
          <svg class="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
          </svg>
        </div>
        <div class="ml-3">
          <p class="text-sm text-red-800">{{ error }}</p>
        </div>
      </div>
    </div>
    } @else {
    <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      @for (role of roles; track role.id) {
      <div class="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow">
        <!-- role card content -->
      </div>
      }
    </div>
    }
  </div>
`,
```

- [ ] **Step 3: Commit**

```bash
git add apps/front/src/app/features/roles/pages/role-list/role-list.component.ts
git commit -m "feat: add standardized error handling in RoleListComponent"
```

### Task 6: Update PermissionListComponent Error Handling

**Files:**
- Modify: `apps/front/src/app/features/permissions/pages/permission-list/permission-list.component.ts`

- [ ] **Step 1: Add error property and standardized error handling**

```typescript
export class PermissionListComponent implements OnInit {
  private permissionService = inject(PermissionService);

  permissions: Permission[] = [];
  loading = false;
  error = '';

  ngOnInit(): void {
    this.loadPermissions();
  }

  loadPermissions(): void {
    this.loading = true;
    this.error = '';
    
    this.permissionService.getPermissions().subscribe({
      next: (data) => {
        this.permissions = data;
        this.loading = false;
      },
      error: (err: unknown) => {
        const message = err instanceof Error ? err.message : 'Failed to load permissions. Please try again.';
        this.error = message;
        this.loading = false;
        console.error('PermissionList error:', err);
      },
    });
  }
}
```

- [ ] **Step 2: Update template to show error**

```typescript
template: `
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">Permissions</h1>
      <p class="mt-1 text-sm text-gray-600">Manage system permissions</p>
    </div>

    @if (loading) {
    <div class="flex justify-center py-8">
      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
    </div>
    } @else if (error) {
    <div class="rounded-md bg-red-50 p-4 border border-red-200">
      <div class="flex">
        <div class="flex-shrink-0">
          <svg class="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
          </svg>
        </div>
        <div class="ml-3">
          <p class="text-sm text-red-800">{{ error }}</p>
        </div>
      </div>
    </div>
    } @else {
    <div class="bg-white shadow overflow-hidden rounded-lg">
      <!-- permissions table -->
    </div>
    }
  </div>
`,
```

- [ ] **Step 3: Commit**

```bash
git add apps/front/src/app/features/permissions/pages/permission-list/permission-list.component.ts
git commit -m "feat: add standardized error handling in PermissionListComponent"
```

---

## Chunk 4: Error Interceptor (ÍTEM 4)

### Task 7: Create Error Interceptor

**Files:**
- Create: `apps/front/src/app/core/interceptors/error.interceptor.ts`

- [ ] **Step 1: Create functional error interceptor**

```typescript
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpRequest,
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ErrorHandlerService } from '../services/error-handler.service';

let errorHandler: ErrorHandlerService | null = null;

/**
 * Initialize the error interceptor with the error handler service.
 * Must be called during app initialization.
 */
export function setErrorHandler(service: ErrorHandlerService): void {
  errorHandler = service;
}

/**
 * Global error interceptor that catches HTTP errors and displays user-friendly messages
 */
export const errorInterceptor = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
): Observable<HttpEvent<unknown>> => {
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (errorHandler) {
        // Display user-friendly message using the error handler service
        const errorMessage = errorHandler.getErrorMessage(error);
        // In a real app, you could show a toast/notification here
        console.error('[HTTP Error]:', errorMessage);
      }
      return throwError(() => error);
    }),
  );
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/core/interceptors/error.interceptor.ts
git commit -m "feat: create global error interceptor for HTTP errors"
```

### Task 8: Register Error Interceptor in app.config.ts

**Files:**
- Modify: `apps/front/src/app/app.config.ts`

- [ ] **Step 1: Update app.config.ts to register error interceptor**

```typescript
import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';

import { appRoutes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { ErrorHandlerService } from './core/services/error-handler.service';
import { setErrorHandler } from './core/interceptors/error.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(appRoutes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
    provideAnimations(),
    {
      provide: ErrorHandlerService,
      useFactory: () => {
        const service = new ErrorHandlerService();
        setErrorHandler(service);
        return service;
      },
    },
  ],
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/app.config.ts
git commit -m "feat: register error interceptor in app configuration"
```

---

## Chunk 5: Signals Migration (ÍTEM 5)

### Task 9: Migrate UserListComponent to Signals

**Files:**
- Modify: `apps/front/src/app/features/users/pages/user-list/user-list.component.ts`

- [ ] **Step 1: Convert to signals and update template**

```typescript
import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { UserService } from '../../../../core/services/user.service';
import { User } from '../../../../core/models/user.model';
import { DatePipe } from '@angular/common';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [DatePipe],
  template: `
    <div class="space-y-6">
      <div class="flex justify-between items-center">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Users</h1>
          <p class="mt-1 text-sm text-gray-600">Manage user accounts</p>
        </div>
      </div>

      @if (loading()) {
      <div class="flex justify-center py-8">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
      } @else if (error()) {
      <div class="rounded-md bg-red-50 p-4 border border-red-200">
        <div class="flex">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-red-800">{{ error() }}</p>
          </div>
        </div>
      </div>
      } @else {
      <div class="bg-white shadow overflow-hidden rounded-lg">
        <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                User
              </th>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Email
              </th>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Role
              </th>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Created
              </th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            @for (user of users(); track user.id) {
            <tr class="hover:bg-gray-50 transition-colors">
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="flex items-center">
                  <div class="h-10 w-10 flex-shrink-0">
                    <div class="h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center">
                      <span class="text-primary-600 font-medium">
                        {{ user.firstName.charAt(0) }}{{ user.lastName.charAt(0) }}
                      </span>
                    </div>
                  </div>
                  <div class="ml-4">
                    <div class="text-sm font-medium text-gray-900">
                      {{ user.firstName }} {{ user.lastName }}
                    </div>
                  </div>
                </div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm text-gray-900">{{ user.email }}</div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <span class="px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-primary-100 text-primary-800">
                  {{ user.role?.name || 'No role' }}
                </span>
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <span class="px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full"
                  [class]="user.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'">
                  {{ user.isActive ? 'Active' : 'Inactive' }}
                </span>
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {{ user.createdAt | date:'MMM d, y' }}
              </td>
            </tr>
            }
          </tbody>
        </table>
        </div>

        @if (users().length === 0) {
        <div class="text-center py-8">
          <p class="text-gray-500 text-sm">No users found</p>
        </div>
        }
      </div>
      }
    </div>
  `,
  styles: [],
})
export class UserListComponent implements OnInit {
  private userService = inject(UserService);

  users = signal<User[]>([]);
  loading = signal(false);
  error = signal('');

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.loading.set(true);
    this.error.set('');

    this.userService.getUsers().subscribe({
      next: (data) => {
        this.users.set(data);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const message = err instanceof Error ? err.message : 'Failed to load users. Please try again.';
        this.error.set(message);
        this.loading.set(false);
        console.error('UserList error:', err);
      },
    });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/users/pages/user-list/user-list.component.ts
git commit -m "refactor: migrate UserListComponent to use Angular signals"
```

### Task 10: Migrate RoleListComponent to Signals

**Files:**
- Modify: `apps/front/src/app/features/roles/pages/role-list/role-list.component.ts`

- [ ] **Step 1: Convert to signals**

```typescript
import { Component, OnInit, inject, signal } from '@angular/core';
import { RoleService } from '../../../../core/services/role.service';
import { Role } from '../../../../core/models/role.model';

@Component({
  selector: 'app-role-list',
  standalone: true,
  imports: [],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Roles</h1>
        <p class="mt-1 text-sm text-gray-600">Manage roles and permissions</p>
      </div>

      @if (loading()) {
      <div class="flex justify-center py-8">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
      } @else if (error()) {
      <div class="rounded-md bg-red-50 p-4 border border-red-200">
        <div class="flex">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-red-800">{{ error() }}</p>
          </div>
        </div>
      </div>
      } @else {
      <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        @for (role of roles(); track role.id) {
        <div class="bg-white overflow-hidden shadow rounded-lg hover:shadow-md transition-shadow">
          <div class="p-5">
            <div class="flex items-center">
              <div class="flex-shrink-0">
                <div class="h-12 w-12 rounded-full bg-primary-100 flex items-center justify-center">
                  <span class="text-primary-600 text-xl">🎭</span>
                </div>
              </div>
              <div class="ml-5 w-0 flex-1">
                <h3 class="text-lg font-medium text-gray-900">{{ role.name }}</h3>
                <p class="text-sm text-gray-500">{{ role.description || 'No description' }}</p>
              </div>
            </div>
            <div class="mt-4 pt-4 border-t border-gray-100">
              <div class="text-sm text-gray-500">
                <span class="font-medium text-primary-600">{{ role.permissions?.length || 0 }}</span> permissions
              </div>
            </div>
          </div>
        </div>
        }
      </div>
      }
    </div>
  `,
  styles: [],
})
export class RoleListComponent implements OnInit {
  private roleService = inject(RoleService);

  roles = signal<Role[]>([]);
  loading = signal(false);
  error = signal('');

  ngOnInit(): void {
    this.loadRoles();
  }

  loadRoles(): void {
    this.loading.set(true);
    this.error.set('');
    
    this.roleService.getRoles().subscribe({
      next: (data) => {
        this.roles.set(data);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const message = err instanceof Error ? err.message : 'Failed to load roles. Please try again.';
        this.error.set(message);
        this.loading.set(false);
        console.error('RoleList error:', err);
      },
    });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/roles/pages/role-list/role-list.component.ts
git commit -m "refactor: migrate RoleListComponent to use Angular signals"
```

### Task 11: Migrate PermissionListComponent to Signals

**Files:**
- Modify: `apps/front/src/app/features/permissions/pages/permission-list/permission-list.component.ts`

- [ ] **Step 1: Convert to signals**

```typescript
import { Component, OnInit, inject, signal } from '@angular/core';
import { PermissionService } from '../../../../core/services/permission.service';
import { Permission } from '../../../../core/models/permission.model';
import { DatePipe } from '@angular/common';

@Component({
  selector: 'app-permission-list',
  standalone: true,
  imports: [DatePipe],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Permissions</h1>
        <p class="mt-1 text-sm text-gray-600">Manage system permissions</p>
      </div>

      @if (loading()) {
      <div class="flex justify-center py-8">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
      } @else if (error()) {
      <div class="rounded-md bg-red-50 p-4 border border-red-200">
        <div class="flex">
          <div class="flex-shrink-0">
            <svg class="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
            </svg>
          </div>
          <div class="ml-3">
            <p class="text-sm text-red-800">{{ error() }}</p>
          </div>
        </div>
      </div>
      } @else {
      <div class="bg-white shadow overflow-hidden rounded-lg">
        <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Permission
              </th>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Description
              </th>
              <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Created
              </th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            @for (permission of permissions(); track permission.id) {
            <tr class="hover:bg-gray-50 transition-colors">
              <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm font-medium text-gray-900">{{ permission.name }}</div>
              </td>
              <td class="px-6 py-4">
                <div class="text-sm text-gray-500">{{ permission.description || 'No description' }}</div>
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {{ permission.createdAt | date:'MMM d, y' }}
              </td>
            </tr>
            }
          </tbody>
        </table>
        </div>

        @if (permissions().length === 0) {
        <div class="text-center py-8">
          <p class="text-gray-500 text-sm">No permissions found</p>
        </div>
        }
      </div>
      }
    </div>
  `,
  styles: [],
})
export class PermissionListComponent implements OnInit {
  private permissionService = inject(PermissionService);

  permissions = signal<Permission[]>([]);
  loading = signal(false);
  error = signal('');

  ngOnInit(): void {
    this.loadPermissions();
  }

  loadPermissions(): void {
    this.loading.set(true);
    this.error.set('');
    
    this.permissionService.getPermissions().subscribe({
      next: (data) => {
        this.permissions.set(data);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const message = err instanceof Error ? err.message : 'Failed to load permissions. Please try again.';
        this.error.set(message);
        this.loading.set(false);
        console.error('PermissionList error:', err);
      },
    });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/permissions/pages/permission-list/permission-list.component.ts
git commit -m "refactor: migrate PermissionListComponent to use Angular signals"
```

---

## Chunk 6: Lazy Loading (ÍTEM 7)

### Task 12: Update Users Routes for Lazy Loading

**Files:**
- Modify: `apps/front/src/app/features/users/users.routes.ts`

- [ ] **Step 1: Update to use loadComponent**

```typescript
import { Route } from '@angular/router';

export const USERS_ROUTES: Route[] = [
  {
    path: '',
    loadComponent: () =>
      import('../dashboard/pages/dashboard/dashboard-layout.component').then(
        (m) => m.DashboardLayoutComponent,
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/user-list/user-list.component').then(
            (m) => m.UserListComponent,
          ),
      },
    ],
  },
];
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/users/users.routes.ts
git commit -m "feat: implement lazy loading for users routes"
```

### Task 13: Update Roles Routes for Lazy Loading

**Files:**
- Modify: `apps/front/src/app/features/roles/roles.routes.ts`

- [ ] **Step 1: Update to use loadComponent**

```typescript
import { Route } from '@angular/router';

export const ROLES_ROUTES: Route[] = [
  {
    path: '',
    loadComponent: () =>
      import('../dashboard/pages/dashboard/dashboard-layout.component').then(
        (m) => m.DashboardLayoutComponent,
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/role-list/role-list.component').then(
            (m) => m.RoleListComponent,
          ),
      },
    ],
  },
];
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/roles/roles.routes.ts
git commit -m "feat: implement lazy loading for roles routes"
```

### Task 14: Update Permissions Routes for Lazy Loading

**Files:**
- Modify: `apps/front/src/app/features/permissions/permissions.routes.ts`

- [ ] **Step 1: Update to use loadComponent**

```typescript
import { Route } from '@angular/router';

export const PERMISSIONS_ROUTES: Route[] = [
  {
    path: '',
    loadComponent: () =>
      import('../dashboard/pages/dashboard/dashboard-layout.component').then(
        (m) => m.DashboardLayoutComponent,
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/permission-list/permission-list.component').then(
            (m) => m.PermissionListComponent,
          ),
      },
    ],
  },
];
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/permissions/permissions.routes.ts
git commit -m "feat: implement lazy loading for permissions routes"
```

---

## Chunk 7: Async Email Validation (ÍTEM 8)

### Task 15: Add Async Email Validator to RegisterComponent

**Files:**
- Modify: `apps/front/src/app/features/auth/pages/register/register.component.ts`

- [ ] **Step 1: Add async email validator**

```typescript
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
  AbstractControl,
  ValidationErrors,
  AsyncValidatorFn,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { finalize, map, catchError, of, debounceTime, switchMap, distinctUntilChanged } from 'rxjs';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  registerForm: FormGroup;
  isLoading = false;
  errorMessage = '';

  constructor() {
    this.registerForm = this.fb.group({
      email: ['', [Validators.required, Validators.email], [this.validateEmailExists()]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
    });
  }

  /**
   * Async validator to check if email already exists
   */
  private validateEmailExists(): AsyncValidatorFn {
    return (control: AbstractControl) => {
      if (!control.value) {
        return of(null);
      }

      return control.valueChanges.pipe(
        debounceTime(500),
        distinctUntilChanged(),
        switchMap(() => this.authService.checkEmailExists(control.value)),
        map((exists) => (exists ? { emailExists: true } : null)),
        catchError(() => of(null)),
      );
    };
  }

  onSubmit(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    const { email, password, firstName, lastName } = this.registerForm.value;

    this.authService
      .register({ email, password, firstName, lastName })
      .pipe(
        finalize(() => {
          this.isLoading = false;
        }),
      )
      .subscribe({
        next: () => {
          this.router.navigate(['/dashboard']);
        },
        error: (error: unknown) => {
          const errorMessage = error instanceof Error ? error.message : 'Registration failed. Please try again.';
          this.errorMessage = errorMessage;
        },
      });
  }

  get email() {
    return this.registerForm.get('email');
  }

  get password() {
    return this.registerForm.get('password');
  }

  get firstName() {
    return this.registerForm.get('firstName');
  }

  get lastName() {
    return this.registerForm.get('lastName');
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/front/src/app/features/auth/pages/register/register.component.ts
git commit -m "feat: add async email validation to check existing emails"
```

---

## Verification Steps

### Task 16: Build and Verify

- [ ] **Step 1: Run TypeScript compilation**

```bash
cd apps/front
npx tsc --noEmit
```

Expected: No TypeScript errors

- [ ] **Step 2: Run Angular build**

```bash
nx build front
```

Expected: Build succeeds with no errors

- [ ] **Step 3: Verify bundle sizes**

Check output for bundle size information. Look for:
- Main bundle size
- Lazy-loaded chunks for users, roles, permissions

- [ ] **Step 4: Commit final changes**

```bash
git commit -m "chore: verify build and bundle sizes"
```

---

## Summary of Changes

### Files Created (2):
1. `apps/front/src/environments/environment.model.ts` - Typed environment interface
2. `apps/front/src/app/core/interceptors/error.interceptor.ts` - Global error interceptor

### Files Modified (10):
1. `apps/front/src/environments/environment.ts` - Use typed interface
2. `apps/front/src/environments/environment.prod.ts` - Use typed interface
3. `apps/front/src/app/features/auth/pages/register/register.component.ts` - OnPush + async email validation
4. `apps/front/src/app/features/users/pages/user-list/user-list.component.ts` - Signals + error handling
5. `apps/front/src/app/features/roles/pages/role-list/role-list.component.ts` - Signals + error handling
6. `apps/front/src/app/features/permissions/pages/permission-list/permission-list.component.ts` - Signals + error handling
7. `apps/front/src/app/features/users/users.routes.ts` - Lazy loading
8. `apps/front/src/app/features/roles/roles.routes.ts` - Lazy loading
9. `apps/front/src/app/features/permissions/permissions.routes.ts` - Lazy loading
10. `apps/front/src/app/app.config.ts` - Register error interceptor

### Key Improvements:
- ✅ **Performance**: OnPush change detection, lazy loading, signals
- ✅ **Error Handling**: Standardized pattern, global interceptor, user feedback
- ✅ **Type Safety**: Typed environments, strict TypeScript
- ✅ **Modern Angular**: Signals, functional interceptors, standalone components
- ✅ **UX**: Async email validation, loading states, error messages
