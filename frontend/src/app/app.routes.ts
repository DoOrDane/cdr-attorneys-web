import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'De Rose Attorneys Inc. | Corporate, Commercial & Civil Law — South Africa' },
  { path: 'practice-areas', loadComponent: () => import('./pages/practice-areas/practice-areas').then((m) => m.PracticeAreasComponent), title: 'Practice Areas | De Rose Attorneys Inc.' },
  { path: 'practice-areas/:slug', loadComponent: () => import('./pages/practice-area-detail/practice-area-detail').then((m) => m.PracticeAreaDetailComponent), title: 'Legal Service | De Rose Attorneys Inc.' },
  { path: 'founder', loadComponent: () => import('./pages/founder/founder').then((m) => m.FounderComponent), title: 'Chad De Rose — Founder & Director | De Rose Attorneys Inc.' },
  { path: 'resources', loadComponent: () => import('./pages/resources/resources').then((m) => m.ResourcesComponent), title: 'Resources | De Rose Attorneys Inc.' },
  { path: 'resources/:slug', loadComponent: () => import('./pages/article-detail/article-detail').then((m) => m.ArticleDetailComponent), title: 'Article | De Rose Attorneys Inc.' },
  { path: 'contact', loadComponent: () => import('./pages/contact/contact').then((m) => m.ContactComponent), title: 'Contact | De Rose Attorneys Inc.' },
  { path: 'privacy', loadComponent: () => import('./pages/privacy/privacy').then((m) => m.PrivacyComponent), title: 'Privacy, POPIA & UK GDPR Notice | De Rose Attorneys Inc.' },
  {
    path: 'south-african-lawyers-sandton',
    loadComponent: () => import('./pages/sa-law-abroad/sa-law-abroad').then((m) => m.SaLawAbroadComponent),
    data: { region: 'Sandton', path: '/south-african-lawyers-sandton' },
    title: 'South African Attorneys — Sandton | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-johannesburg',
    loadComponent: () => import('./pages/sa-law-abroad/sa-law-abroad').then((m) => m.SaLawAbroadComponent),
    data: { region: 'Johannesburg', path: '/south-african-lawyers-johannesburg' },
    title: 'South African Attorneys — Johannesburg | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-bedfordview',
    loadComponent: () => import('./pages/sa-law-abroad/sa-law-abroad').then((m) => m.SaLawAbroadComponent),
    data: { region: 'Bedfordview', path: '/south-african-lawyers-bedfordview' },
    title: 'South African Attorneys — Bedfordview | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-chelsea-london',
    loadComponent: () => import('./pages/sa-law-abroad/sa-law-abroad').then((m) => m.SaLawAbroadComponent),
    data: { region: 'Chelsea, London', path: '/south-african-lawyers-chelsea-london' },
    title: 'South African Lawyers for Clients in Chelsea, London | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-manchester',
    loadComponent: () => import('./pages/sa-law-abroad/sa-law-abroad').then((m) => m.SaLawAbroadComponent),
    data: { region: 'Manchester', path: '/south-african-lawyers-manchester' },
    title: 'South African Lawyers for Clients in Manchester | De Rose Attorneys Inc.',
  },
  { path: 'portal', loadComponent: () => import('./pages/portal/portal').then((m) => m.PortalComponent), title: 'Client Portal | De Rose Attorneys Inc.' },
  { path: 'shared/:token', loadComponent: () => import('./pages/shared-download/shared-download').then((m) => m.SharedDownloadComponent), title: 'Secure Document Download | De Rose Attorneys Inc.' },
  { path: 'admin', loadComponent: () => import('./pages/admin/admin').then((m) => m.AdminComponent), title: 'Admin | De Rose Attorneys Inc.' },
  { path: '**', loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundComponent), title: 'Page Not Found | De Rose Attorneys Inc.' },
];
