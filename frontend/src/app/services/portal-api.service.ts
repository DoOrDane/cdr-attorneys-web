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
  totpEnabled: boolean;
}

export interface PortalConfig {
  isStaging: boolean;
  maxUploadMb: number;
  encryptionAlgorithm: string;
  malwareScanningEnabled: boolean;
}

export interface PortalLoginResponse {
  requiresTwoFactor?: boolean;
  token?: string;
  client?: PortalClientSession;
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
  messagingEnabled: boolean;
  updatedAt: string;
  pendingFicaCount: number;
  pendingSignatureCount: number;
  visibleDocumentCount: number;
  dataPurgedAtUtc?: string | null;
}

export interface PortalActionItem {
  kind: 'fica' | 'signature';
  matterId: number;
  matterReference: string;
  matterTitle: string;
  itemId: number;
  title: string;
  category?: string;
  instructions?: string;
  dueDateUtc?: string | null;
  sourceDocumentId?: number | null;
  status: string;
  notes: string;
  priority: number;
}

export interface PortalTeamMember {
  fullName: string;
  matterRole: string;
}

export interface PortalRetentionSummary {
  resolvedAtUtc: string | null;
  billsSettledAtUtc: string | null;
  retentionDays: number;
  retentionExpiresAtUtc: string | null;
  retentionPolicyNote: string;
  dataPurgedAtUtc: string | null;
}

export interface PortalDashboardResponse {
  client: PortalClientSession;
  summary: {
    activeMatters: number;
    pendingFica: number;
    pendingSignatures: number;
    totalDocuments: number;
  };
  actionItems: PortalActionItem[];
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
  category?: string;
  instructions?: string;
  dueDateUtc?: string | null;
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
  folder: string;
  uploadedByRole: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface PortalSignature {
  id: number;
  title: string;
  status: string;
  sourceDocumentId: number | null;
  signedDocumentId: number | null;
  verificationCode: string;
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
  messagingEnabled: boolean;
  updatedAt: string;
  assignedTeam: PortalTeamMember[];
  retention: PortalRetentionSummary;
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

  login(email: string, password: string, totpCode?: string): Observable<PortalLoginResponse> {
    return this.http
      .post<PortalLoginResponse>('/api/portal/auth/login', { email, password, totpCode })
      .pipe(
        tap((res) => {
          if (res.token && res.client) {
            localStorage.setItem(PORTAL_TOKEN_KEY, res.token);
            this.currentClient.set(res.client);
          }
        })
      );
  }

  logout(): void {
    localStorage.removeItem(PORTAL_TOKEN_KEY);
    this.currentClient.set(null);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<{ message: string; mustChangePassword: boolean; token?: string }> {
    return this.http
      .post<{ message: string; mustChangePassword: boolean; token?: string }>(
        '/api/portal/auth/change-password',
        { currentPassword, newPassword },
        { headers: this.headers() }
      )
      .pipe(
        tap((res) => {
          if (res.token) localStorage.setItem(PORTAL_TOKEN_KEY, res.token);
          const cur = this.currentClient();
          if (cur) this.currentClient.set({ ...cur, mustChangePassword: false });
        })
      );
  }

  setup2fa(): Observable<{ secret: string; otpauthUri: string }> {
    return this.http.post<{ secret: string; otpauthUri: string }>('/api/portal/auth/2fa/setup', {}, { headers: this.headers() });
  }

  verify2fa(code: string): Observable<{ totpEnabled: boolean; message: string }> {
    return this.http
      .post<{ totpEnabled: boolean; message: string }>('/api/portal/auth/2fa/verify', { code }, { headers: this.headers() })
      .pipe(
        tap(() => {
          const cur = this.currentClient();
          if (cur) this.currentClient.set({ ...cur, totpEnabled: true });
        })
      );
  }

  disable2fa(password: string, code: string): Observable<{ totpEnabled: boolean; message: string }> {
    return this.http
      .post<{ totpEnabled: boolean; message: string }>('/api/portal/auth/2fa/disable', { password, code }, { headers: this.headers() })
      .pipe(
        tap(() => {
          const cur = this.currentClient();
          if (cur) this.currentClient.set({ ...cur, totpEnabled: false });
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

  uploadDocument(matterId: number, file: File, category: string, folder: string, ficaItemId?: number): Observable<PortalDocument> {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    form.append('folder', folder);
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

  getSignatureSourcePdf(sigId: number): Observable<Blob> {
    return this.http.get(`/api/portal/signatures/${sigId}/source-pdf`, {
      headers: this.headers(),
      responseType: 'blob',
    });
  }

  signDocument(sigId: number, signatureImageBase64: string, consentAccepted: boolean): Observable<{
    status: string;
    signedAt: string;
    verificationCode: string;
    signedDocumentId: number;
    signedFileName: string;
  }> {
    return this.http.post<{
      status: string;
      signedAt: string;
      verificationCode: string;
      signedDocumentId: number;
      signedFileName: string;
    }>(
      `/api/portal/signatures/${sigId}/sign`,
      { signatureImageBase64, consentAccepted },
      { headers: this.headers() }
    );
  }

  sendMessage(matterId: number, body: string): Observable<PortalMessage> {
    return this.http.post<PortalMessage>(
      `/api/portal/matters/${matterId}/messages`,
      { body },
      { headers: this.headers() }
    );
  }
}
