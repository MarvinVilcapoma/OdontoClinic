import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig)
  .catch(() => {
    const p = document.createElement('p');
    p.textContent = 'No se pudo iniciar OdontoClinic. Recarga la página.';
    document.body.replaceChildren(p);
  });
