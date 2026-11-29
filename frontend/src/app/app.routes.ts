import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Api } from './core/api';
import { requiereSesion, soloSinSesion } from './core/auth';
import { Shell } from './layout/shell';

const soloAdmin: CanActivateFn = async () => {
  const router = inject(Router);
  try {
    return (await inject(Api).me()).rol === 'admin' ? true : router.createUrlTree(['/']);
  } catch {
    return router.createUrlTree(['/']);
  }
};

export const routes: Routes = [
  {
    path: 'ingresar',
    canActivate: [soloSinSesion],
    title: 'Ingresar · OdontoClinic',
    loadComponent: () => import('./pages/ingresar/ingresar').then((m) => m.Ingresar),
  },
  {
    path: '',
    canActivate: [requiereSesion],
    children: [
      {
        path: '',
        component: Shell,
        children: [
          {
            path: '',
            title: 'Historias clínicas · OdontoClinic',
            loadComponent: () => import('./pages/historias/historias').then((m) => m.Historias),
          },
          {
            path: 'pacientes',
            title: 'Pacientes · OdontoClinic',
            loadComponent: () => import('./pages/pacientes/pacientes').then((m) => m.Pacientes),
          },
          {
            path: 'formatos',
            title: 'Formatos · OdontoClinic',
            loadComponent: () => import('./pages/formatos/formatos').then((m) => m.Formatos),
          },
          {
            path: 'cuenta',
            title: 'Mi cuenta · OdontoClinic',
            loadComponent: () => import('./pages/cuenta/cuenta').then((m) => m.Cuenta),
          },
          {
            path: 'centro',
            canActivate: [soloAdmin],
            title: 'Centro y logo · OdontoClinic',
            loadComponent: () => import('./pages/centro/centro').then((m) => m.CentroPagina),
          },
          {
            path: 'usuarios',
            canActivate: [soloAdmin],
            title: 'Usuarios · OdontoClinic',
            loadComponent: () => import('./pages/usuarios/usuarios').then((m) => m.Usuarios),
          },
          // Estas páginas traen su propia barra superior (con el botón de menú).
          {
            path: 'historias/nueva',
            title: 'Nueva historia · OdontoClinic',
            data: { propiaBarra: true },
            loadComponent: () => import('./pages/nueva-historia/nueva-historia').then((m) => m.NuevaHistoria),
          },
          {
            path: 'historias/:id/seccion/:seccion',
            title: 'Llenado de la historia · OdontoClinic',
            data: { propiaBarra: true },
            loadComponent: () => import('./pages/formulario/formulario').then((m) => m.Formulario),
          },
          {
            path: 'historias/:id/pdf',
            title: 'Anotar PDF · OdontoClinic',
            data: { propiaBarra: true },
            loadComponent: () => import('./pages/anotar/anotar').then((m) => m.Anotar),
          },
          {
            path: 'historias/:id/revision',
            title: 'Revisión final · OdontoClinic',
            data: { propiaBarra: true },
            loadComponent: () => import('./pages/revision/revision').then((m) => m.Revision),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
