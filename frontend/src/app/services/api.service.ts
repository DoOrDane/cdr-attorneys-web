import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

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
  email: string;
  phone?: string;
  matterType: string;
  message: string;
}

export interface EnquiryResponse {
  id: number;
  referenceNumber: string;
  fullName: string;
  email: string;
  matterType: string;
  status: string;
  createdAt: string;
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

  getPracticeAreas(): Observable<PracticeArea[]> {
    return this.http.get<PracticeArea[]>('/api/practice-areas');
  }

  getArticles(category?: string): Observable<ArticleSummary[]> {
    let params = new HttpParams();
    if (category && category !== 'All') {
      params = params.set('category', category);
    }
    return this.http.get<ArticleSummary[]>('/api/articles', { params });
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
