import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, of, tap } from 'rxjs';

export interface PracticeArea {
  id: number;
  slug: string;
  title: string;
  summary: string;
  description: string;
  services: string[];
  imageUrl: string;
  displayOrder: number;
}

export interface ArticleSummary {
  id: number;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  author: string;
  readTimeMinutes: number;
  publishedAt: string;
  isFeatured: boolean;
  imageUrl: string;
}

export interface ArticleDetail extends ArticleSummary {
  content: string;
}

export interface CreateEnquiryRequest {
  fullName: string;
  email?: string;
  phone?: string;
  preferredContact?: 'email' | 'phone';
  matterType: string;
  message: string;
}

export interface EnquiryResponse {
  id: number;
  referenceNumber: string;
  fullName: string;
  email: string;
  phone?: string;
  preferredContact?: 'email' | 'phone';
  matterType: string;
  status: string;
  createdAt: string;
  emailSent?: boolean;
  targetEmail?: string;
}

export interface SubscriptionResponse {
  alreadySubscribed: boolean;
  email: string;
  subscribedAt: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  readonly siteCopy = signal<Record<string, string>>({});
  private preloadedAreas: PracticeArea[] | null = null;
  private preloadedArticles: ArticleSummary[] | null = null;
  private preloadedSiteContent = false;

  constructor() {
    const w = typeof window !== 'undefined' ? (window as unknown as { __CDR_INITIAL_DATA__?: { siteContent?: Record<string, string>; practiceAreas?: PracticeArea[]; articles?: ArticleSummary[] } }) : null;
    const init = w?.__CDR_INITIAL_DATA__;
    if (init?.siteContent) {
      this.siteCopy.set(init.siteContent);
      this.preloadedSiteContent = true;
    }
    if (Array.isArray(init?.practiceAreas) && init.practiceAreas.length > 0) {
      this.preloadedAreas = init.practiceAreas;
    }
    if (Array.isArray(init?.articles) && init.articles.length > 0) {
      this.preloadedArticles = init.articles;
    }
  }

  getPracticeAreas(): Observable<PracticeArea[]> {
    if (this.preloadedAreas) {
      return of(this.preloadedAreas);
    }
    return this.http.get<PracticeArea[]>('/api/practice-areas').pipe(
      tap((areas) => { this.preloadedAreas = areas; })
    );
  }

  getPracticeAreaBySlug(slug: string): Observable<PracticeArea> {
    const match = this.preloadedAreas?.find((a) => a.slug === slug);
    if (match) {
      return of(match);
    }
    return this.http.get<PracticeArea>(`/api/practice-areas/${encodeURIComponent(slug)}`);
  }

  invalidateCache(): void {
    this.preloadedAreas = null;
    this.preloadedArticles = null;
    this.preloadedSiteContent = false;
  }

  getSiteContent(force = false): Observable<Record<string, string>> {
    if (this.preloadedSiteContent && !force) {
      return of(this.siteCopy());
    }
    return this.http.get<Record<string, string>>('/api/site-content').pipe(
      tap((map) => {
        this.siteCopy.set(map);
        this.preloadedSiteContent = true;
      })
    );
  }

  loadSiteContent(force = false): void {
    if (this.preloadedSiteContent && !force) {
      return;
    }
    this.getSiteContent(force).subscribe({ error: () => {} });
  }

  copy(key: string, fallback: string): string {
    return this.siteCopy()[key] || fallback;
  }

  phoneHref(phone: string): string {
    const digits = phone.replace(/[^\d+]/g, '');
    return `tel:${digits || phone}`;
  }

  getArticles(category?: string): Observable<ArticleSummary[]> {
    if (this.preloadedArticles) {
      const filtered = category && category !== 'All'
        ? this.preloadedArticles.filter((a) => a.category === category)
        : this.preloadedArticles;
      return of(filtered);
    }
    let params = new HttpParams();
    if (category && category !== 'All') {
      params = params.set('category', category);
    }
    return this.http.get<ArticleSummary[]>('/api/articles', { params }).pipe(
      tap((articles) => {
        if (!category || category === 'All') {
          this.preloadedArticles = articles;
        }
      })
    );
  }

  getArticleBySlug(slug: string): Observable<ArticleDetail> {
    return this.http.get<ArticleDetail>(`/api/articles/${encodeURIComponent(slug)}`);
  }

  submitEnquiry(payload: CreateEnquiryRequest): Observable<EnquiryResponse> {
    return this.http.post<EnquiryResponse>('/api/enquiries', payload);
  }

  subscribe(email: string): Observable<SubscriptionResponse> {
    return this.http.post<SubscriptionResponse>('/api/subscriptions', { email });
  }
}
