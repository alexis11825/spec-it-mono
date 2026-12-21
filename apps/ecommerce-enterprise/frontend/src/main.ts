import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';

// Punto de entrada de la aplicación Angular 21 (zoneless, standalone)
bootstrapApplication(AppComponent, appConfig)
  .catch(err => console.error('Error al iniciar la aplicación', err));
