import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home';
import { PracticeAreasComponent } from './pages/practice-areas/practice-areas';
import { ResourcesComponent } from './pages/resources/resources';
import { ArticleDetailComponent } from './pages/article-detail/article-detail';
import { ContactComponent } from './pages/contact/contact';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'CDR Attorneys Inc. | Corporate & Commercial Law — Sandton & Johannesburg' },
  { path: 'practice-areas', component: PracticeAreasComponent, title: 'Practice Areas | CDR Attorneys Inc.' },
  { path: 'resources', component: ResourcesComponent, title: 'Resources & Insights | CDR Attorneys Inc.' },
  { path: 'resources/:slug', component: ArticleDetailComponent, title: 'Article | CDR Attorneys Inc.' },
  { path: 'contact', component: ContactComponent, title: 'Contact | CDR Attorneys Inc.' },
  { path: '**', redirectTo: '' },
];
