import { ApplicationConfig, provideZonelessChangeDetection, LOCALE_ID } from '@angular/core';
import { provideRouter, withComponentInputBinding, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors, withFetch } from '@angular/common/http';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { loadingInterceptor } from './core/interceptors/loading.interceptor';
import { appRoutes } from './app.routes';

import { registerLocaleData } from '@angular/common';
import localeEsCu from '@angular/common/locales/es-CU';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';

registerLocaleData(localeEsCu);

// Configuración de la aplicación Angular 21
// - Zoneless (sin Zone.js) para máximo rendimiento
// - Standalone components (sin NgModules)
// - Signals para gestión de estado
// - SSR con hidratación optimizada
export const appConfig: ApplicationConfig = {
  providers: [
    // Cambio a zoneless (sin Zone.js)
    provideZonelessChangeDetection(),

    // Locale español cubano
    { provide: LOCALE_ID, useValue: 'es-CU' },

    // Enrutamiento standalone con binding de inputs
    provideRouter(appRoutes, withComponentInputBinding(), withViewTransitions()),

    // Cliente HTTP con interceptores de auth, errores y loading
    provideHttpClient(withInterceptors([authInterceptor, errorInterceptor, loadingInterceptor]), withFetch()),

    // SSR con hidratación y replay de eventos
    provideClientHydration(withEventReplay()),

    // Chart.js + ng2-charts
    provideCharts(withDefaultRegisterables()),
  ],
};
