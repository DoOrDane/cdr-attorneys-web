import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

export interface PortalClientSession {
  id: number;
  fullName: string;
  companyName: string;
  email: string;
  phone: string;
  mustChangePassword: boolean;
  nextcloudFolderUrl: string;
}

export interface PortalConfig {
  docuSealUrl: string;
  nextcloudUrl: string;
  isStaging: boolean;
}

export interface PortalMatterSummary {
  id: number;
  referenceNumber: string;
  title: string;
  practiceArea: string;
  status: string;
  progressPercent: number;
  leadAttorney: string;
  nextMilestoneTitle: string;
  nextMilestoneDate: string | null;
  updatedAt: string;
  pendingFicaCount: number;
  pendingSignatureCount: number;
  visibleDocumentCount: number;
}

export interface PortalDashboardResponse {
  client: PortalClientSession;
  summary: {
    activeMatters: number;
    pendingFica: number;
    pendingSignatures: number;
    totalDocuments: number;
  };
  matters: PortalMatterSummary[];
}

export interface PortalMilestone {
  id: number;
  title: string;
  description: string;
  eventDate: string;
  isCompleted: boolean;
}

export interface PortalFicaItem {
  id: number;
  requirementName: string;
  status: string;
  notes: string;
  linkedDocumentId: number | null;
  updatedAt: string;
}

export interface PortalDocument {
  id: number;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  sha256Hash: string;
  category: string;
  uploadedByRole: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface PortalSignature {
  id: number;
  title: string;
  status: string;
  signingUrl: string;
  externalProvider: string;
  requestedAt: string;
  signedAt: string | null;
}

export interface PortalMessage {
  id: number;
  senderRole: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface PortalLedgerEntry {
  id: number;
  entryType: string;
  description: string;
  amountZar: number;
  entryDate: string;
  reference: string;
}

export interface PortalMatterDetail {
  id: number;
  referenceNumber: string;
  title: string;
  practiceArea: string;
  status: string;
  progressPercent: number;
  leadAttorney: string;
  summary: string;
  nextMilestoneTitle: string;
  nextMilestoneDate: string | null;
  updatedAt: string;
  milestones: PortalMilestone[];
  ficaItems: PortalFicaItem[];
  documents: PortalDocument[];
  signatures: PortalSignature[];
  messages: PortalMessage[];
  ledgerEntries: PortalLedgerEntry[];
  billingSummary: {
    retainerDepositedZar: number;
    billedToDateZar: number;
    trustBalanceZar: number;
  };
}

const PORTAL_TOKEN_KEY = 'derose_portal_token';

@Injectable({ providedIn: 'root' })
export class PortalApiService {
  private readonly http = inject(HttpClient);
  readonly currentClient = signal<PortalClientSession | null>(null);
  readonly isAuthenticated = computed(() => this.currentClient() !== null);

  get token(): string | null {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(PORTAL_TOKEN_KEY) : null;
  }

  private headers(): HttpHeaders {
    const token = this.token;
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  getConfig(): Observable<PortalConfig> {
    return this.http.get<PortalConfig>('/api/portal/config');
  }

  login(email: string, password: string): Observable<{ token: string; client: PortalClientSession }> {
    return this.http
      .post<{ token: string; client: PortalClientSession }>('/api/portal/auth/login', { email, password })
      .pipe(
        tap((res) => {
          localStorage.setItem(PORTAL_TOKEN_KEY, res.token);
          this.currentClient.set(res.client);
        })
      );
  }

  logout(): void {
    localStorage.removeItem(PORTAL_TOKEN_KEY);
    this.currentClient.set(null);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<{ message: string; mustChangePassword: boolean }> {
    return this.http
      .post<{ message: string; mustChangePassword: boolean }>(
        '/api/portal/auth/change-password',
        { currentPassword, newPassword },
        { headers: this.headers() }
      )
      .pipe(
        tap(() => {
          const cur = this.currentClient();
          if (cur) this.currentClient.set({ ...cur, mustChangePassword: false });
        })
      );
  }

  getDashboard(): Observable<PortalDashboardResponse> {
    return this.http
      .get<PortalDashboardResponse>('/api/portal/me', { headers: this.headers() })
      .pipe(tap((res) => this.currentClient.set(res.client)));
  }

  getMatter(id: number): Observable<PortalMatterDetail> {
    return this.http.get<PortalMatterDetail>(`/api/portal/matters/${id}`, { headers: this.headers() });
  }

  uploadDocument(matterId: number, file: File, category: string, ficaItemId?: number): Observable<PortalDocument> {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    if (ficaItemId) form.append('ficaItemId', String(ficaItemId));
    return this.http.post<PortalDocument>(`/api/portal/matters/${matterId}/documents`, form, {
      headers: this.headers(),
    });
  }

  downloadDocument(docId: number): Observable<Blob> {
    return this.http.get(`/api/portal/documents/${docId}/download`, {
      headers: this.headers(),
      responseType: 'blob',
    });
  }

  sendMessage(matterId: number, body: string): Observable<PortalMessage> {
    return this.http.post<PortalMessage>(
      `/api/portal/matters/${matterId}/messages`,
      { body },
      { headers: this.headers() }
    );
  }
}
