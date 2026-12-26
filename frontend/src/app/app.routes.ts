import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home';
import { PracticeAreasComponent } from './pages/practice-areas/practice-areas';
import { PracticeAreaDetailComponent } from './pages/practice-area-detail/practice-area-detail';
import { NotFoundComponent } from './pages/not-found/not-found';
import { ResourcesComponent } from './pages/resources/resources';
import { ArticleDetailComponent } from './pages/article-detail/article-detail';
import { ContactComponent } from './pages/contact/contact';
import { SaLawAbroadComponent } from './pages/sa-law-abroad/sa-law-abroad';
import { FounderComponent } from './pages/founder/founder';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'De Rose Attorneys Inc. | Corporate, Commercial & Civil Law — South Africa' },
  { path: 'practice-areas', component: PracticeAreasComponent, title: 'Practice Areas | De Rose Attorneys Inc.' },
  { path: 'practice-areas/:slug', component: PracticeAreaDetailComponent, title: 'Legal Service | De Rose Attorneys Inc.' },
  { path: 'founder', component: FounderComponent, title: 'Chad De Rose — Founder & Director | De Rose Attorneys Inc.' },
  { path: 'resources', component: ResourcesComponent, title: 'Resources | De Rose Attorneys Inc.' },
  { path: 'resources/:slug', component: ArticleDetailComponent, title: 'Article | De Rose Attorneys Inc.' },
  { path: 'contact', component: ContactComponent, title: 'Contact | De Rose Attorneys Inc.' },
  { path: 'privacy', loadComponent: () => import('./pages/privacy/privacy').then((m) => m.PrivacyComponent), title: 'Privacy, POPIA & UK GDPR Notice | De Rose Attorneys Inc.' },
  {
    path: 'south-african-lawyers-sandton',
    component: SaLawAbroadComponent,
    data: { region: 'Sandton', path: '/south-african-lawyers-sandton' },
    title: 'South African Attorneys — Sandton | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-johannesburg',
    component: SaLawAbroadComponent,
    data: { region: 'Johannesburg', path: '/south-african-lawyers-johannesburg' },
    title: 'South African Attorneys — Johannesburg | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-bedfordview',
    component: SaLawAbroadComponent,
    data: { region: 'Bedfordview', path: '/south-african-lawyers-bedfordview' },
    title: 'South African Attorneys — Bedfordview | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-chelsea-london',
    component: SaLawAbroadComponent,
    data: { region: 'Chelsea, London', path: '/south-african-lawyers-chelsea-london' },
    title: 'South African Lawyers for Clients in Chelsea, London | De Rose Attorneys Inc.',
  },
  {
    path: 'south-african-lawyers-manchester',
    component: SaLawAbroadComponent,
    data: { region: 'Manchester', path: '/south-african-lawyers-manchester' },
    title: 'South African Lawyers for Clients in Manchester | De Rose Attorneys Inc.',
  },
  { path: 'portal', loadComponent: () => import('./pages/portal/portal').then((m) => m.PortalComponent), title: 'Client Portal | De Rose Attorneys Inc.' },
  { path: 'shared/:token', loadComponent: () => import('./pages/shared-download/shared-download').then((m) => m.SharedDownloadComponent), title: 'Secure Document Download | De Rose Attorneys Inc.' },
  { path: 'admin', loadComponent: () => import('./pages/admin/admin').then((m) => m.AdminComponent), title: 'Admin | De Rose Attorneys Inc.' },
  { path: '**', component: NotFoundComponent, title: 'Page Not Found | De Rose Attorneys Inc.' },
];
