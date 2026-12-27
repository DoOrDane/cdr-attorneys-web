import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ArticleDetail, PracticeArea } from './api.service';

export interface RoleSummary {
  id: number;
  name: string;
}

export interface GroupSummary {
  id: number;
  name: string;
}

export interface AdminUserSession {
  id: number;
  email: string;
  fullName: string;
  isSuperUser: boolean;
  roles: RoleSummary[];
  groups: GroupSummary[];
  permissions: string[];
}

export interface LoginResponse {
  token: string;
  user: AdminUserSession;
}

export interface ForgotPasswordResponse {
  message: string;
  superUserRecoveryEmail?: string;
  devResetToken?: string | null;
}

export interface SiteContentItem {
  id: number;
  key: string;
  page: string;
  section: string;
  label: string;
  value: string;
  displayOrder: number;
  updatedAt: string;
  updatedBy: string;
}

export interface MediaFileItem {
  fileName: string;
  url: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface AdminPortalClient {
  id: number;
  fullName: string;
  companyName: string;
  email: string;
  phone: string;
  idOrRegNumber: string;
  clientType: string;
  mustChangePassword: boolean;
  isActive: boolean;
  nextcloudFolderUrl: string;
  createdAt: string;
  lastLoginAt: string | null;
  matterCount: number;
}

export interface AdminPortalMatterSummary {
  id: number;
  referenceNumber: string;
  clientId: number;
  clientName: string;
  clientEmail: string;
  clientCompany: string;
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
  documentCount: number;
  pendingFicaCount: number;
  pendingSignatureCount: number;
  openTaskCount?: number;
  leadAttorneyUserId: number | null;
  resolvedAtUtc: string | null;
  billsSettledAtUtc: string | null;
  retentionDays: number;
  retentionExpiresAtUtc: string | null;
  dataPurgedAtUtc: string | null;
  teamCount: number;
  myRole: string;
}

export interface PortalStaffUser {
  id: number;
  fullName: string;
  email: string;
  isSuperUser: boolean;
  roles: string[];
}

export interface MatterCapabilities {
  canViewDocuments: boolean;
  canUploadDocuments: boolean;
  canManageFica: boolean;
  canRequestSignatures: boolean;
  canMessageClient: boolean;
  canManageLedger: boolean;
  canManageTeam: boolean;
  canEditMatter: boolean;
  canPurge: boolean;
  myRole: string;
}

export interface MatterTeamAssignmentItem {
  id: number;
  matterId: number;
  userId: number;
  userName: string;
  userEmail: string;
  matterRole: string;
  canViewDocuments: boolean;
  canUploadDocuments: boolean;
  canManageFica: boolean;
  canRequestSignatures: boolean;
  canMessageClient: boolean;
  canManageLedger: boolean;
  canManageTeam: boolean;
  accessStartsAtUtc: string;
  accessExpiresAtUtc: string | null;
  assignedByEmail: string;
  assignedAtUtc: string;
  revokedAtUtc: string | null;
  revokedByEmail: string;
  notes: string;
  isActive: boolean;
  isExpired: boolean;
}

export interface MatterRetentionDetail {
  resolvedAtUtc: string | null;
  billsSettledAtUtc: string | null;
  retentionDays: number;
  retentionExpiresAtUtc: string | null;
  retentionPolicyNote: string;
  dataPurgedAtUtc: string | null;
  dataPurgedByEmail: string;
  purgeReason: string;
  isPurgeDue: boolean;
}

export interface RetentionAlertsResponse {
  purgeDueMatters: { id: number; referenceNumber: string; title: string; clientName: string; resolvedAtUtc: string; billsSettledAtUtc: string; retentionExpiresAtUtc: string; retentionDays: number }[];
  awaitingSettlementMatters: { id: number; referenceNumber: string; title: string; clientName: string; resolvedAtUtc: string; retentionDays: number }[];
  upcomingPurgeMatters: { id: number; referenceNumber: string; title: string; clientName: string; retentionExpiresAtUtc: string; retentionDays: number }[];
  expiringAssignments: { id: number; matterId: number; matterReference: string; matterTitle: string; userName: string; userEmail: string; matterRole: string; accessExpiresAtUtc: string }[];
}

export interface MatterTaskItem {
  id: number;
  matterId?: number;
  matterReference?: string;
  matterTitle?: string;
  clientName?: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  assignedToUserId: number | null;
  assignedToName: string;
  isAssignedToMe?: boolean;
  dueDateUtc: string | null;
  isOverdue: boolean;
  createdByEmail?: string;
  createdAtUtc: string;
  completedAtUtc?: string | null;
}

export interface StaffNotificationItem {
  id: number;
  recipientUserId: number;
  matterId: number | null;
  matterReference: string;
  kind: string;
  title: string;
  preview: string;
  targetTab: string;
  isRead: boolean;
  createdAtUtc: string;
  readAtUtc: string | null;
}

export interface WorkbenchResponse {
  summary: {
    unreadNotifications: number;
    openTasks: number;
    overdueTasks: number;
    docsToReview: number;
    pendingSignatures: number;
    recentClientMessages: number;
  };
  notifications: StaffNotificationItem[];
  myTasks: MatterTaskItem[];
  documentsAwaitingReview: {
    id: number;
    matterId: number;
    matterReference: string;
    matterTitle: string;
    clientName: string;
    requirementName: string;
    category: string;
    linkedDocumentId: number | null;
    linkedFileName: string | null;
    notes: string;
    updatedAt: string;
  }[];
  pendingSignatures: {
    id: number;
    matterId: number;
    matterReference: string;
    matterTitle: string;
    clientName: string;
    title: string;
    status: string;
    sourceDocumentId: number | null;
    signedDocumentId: number | null;
    verificationCode: string;
    requestedAt: string;
    signedAt: string | null;
  }[];
  recentClientMessages: {
    id: number;
    matterId: number;
    matterReference: string;
    matterTitle: string;
    senderName: string;
    body: string;
    createdAt: string;
  }[];
}

export interface TemplateDocReqItem {
  name: string;
  category: string;
  instructions: string;
  dueInDays: number | null;
}

export interface TemplateTaskDefItem {
  title: string;
  priority: string;
  dueInDays: number | null;
}

export interface TemplateMilestoneDefItem {
  title: string;
  description: string;
  isCompleted: boolean;
  isClientVisible: boolean;
}

export interface FirmTemplateItem {
  id: number;
  name: string;
  practiceArea: string;
  description: string;
  defaultRetentionDays: number;
  defaultStatus: string;
  defaultSummary: string;
  documentRequests: TemplateDocReqItem[];
  tasks: TemplateTaskDefItem[];
  milestones: TemplateMilestoneDefItem[];
  signatureTitle: string;
  documentBodyTemplate: string;
  isSystemSeeded: boolean;
  createdByEmail: string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface AdminPortalMatterDetail {
  id: number;
  referenceNumber: string;
  clientId: number;
  client: { id: number; fullName: string; companyName: string; email: string; phone: string; nextcloudFolderUrl: string };
  title: string;
  practiceArea: string;
  status: string;
  progressPercent: number;
  leadAttorney: string;
  leadAttorneyUserId: number | null;
  summary: string;
  nextMilestoneTitle: string;
  nextMilestoneDate: string | null;
  messagingEnabled: boolean;
  updatedAt: string;
  myCapabilities: MatterCapabilities;
  retention: MatterRetentionDetail;
  teamAssignments: MatterTeamAssignmentItem[];
  milestones: { id: number; title: string; description: string; eventDate: string; isCompleted: boolean; isClientVisible: boolean; createdByEmail: string }[];
  tasks: MatterTaskItem[];
  ficaItems: { id: number; requirementName: string; category?: string; instructions?: string; dueDateUtc?: string | null; requestedByEmail?: string; status: string; notes: string; linkedDocumentId: number | null; updatedAt: string }[];
  documents: { id: number; originalFileName: string; contentType: string; sizeBytes: number; sha256Hash: string; category: string; folder: string; isClientVisible: boolean; uploadedByRole: string; uploadedByName: string; uploadedAt: string }[];
  signatures: { id: number; title: string; status: string; signingUrl: string; externalProvider: string; sourceDocumentId: number | null; signedDocumentId: number | null; verificationCode: string; requestedByEmail: string; requestedAt: string; signedAt: string | null }[];
  messages: { id: number; senderRole: string; senderName: string; body: string; createdAt: string }[];
  ledgerEntries: { id: number; entryType: string; description: string; amountZar: number; entryDate: string; reference: string }[];
  billingSummary: { retainerDepositedZar: number; billedToDateZar: number; trustBalanceZar: number };
}

export interface PortalAuditLogItem {
  id: number;
  timestampUtc: string;
  actorType: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  ipAddress: string;
}

export interface PortalShareLinkItem {
  id: number;
  documentId: number;
  fileName: string;
  token: string;
  shareUrl: string;
  recipientLabel: string;
  expiresAtUtc: string;
  maxDownloads: number;
  downloadCount: number;
  isRevoked: boolean;
  createdAtUtc: string;
}

export interface BenchmarkMetricItem {
  id: number;
  category: string;
  metricName: string;
  value: number;
  unit: string;
  baselineValue: number | null;
  deltaPct: number | null;
  passed: boolean;
}

export interface MatterStorageItem {
  matterId: number;
  referenceNumber: string;
  title: string;
  status: string;
  isPurged: boolean;
  documentCount: number;
  sizeBytes: number;
  sizeMb: number;
}

export interface TenantUsageSummary {
  planCode: string;
  includedStorageGb: number;
  hardQuotaGb: number | null;
  maxStaffSeats: number | null;
  totalBytesUsed: number;
  totalGbUsed: number;
  vaultGbUsed: number;
  mediaGbUsed: number;
  databaseGbUsed: number;
  quotaPercentUsed: number;
  quotaState: string;
  inOverage: boolean;
  billableOverageGb: number;
  activeStaffSeats: number;
  activeClients: number;
  activeMatters: number;
  purgedMatters: number;
  documentsCount: number;
  eSignaturesThisMonth: number;
  measuredAtUtc: string;
  topMattersByStorage: MatterStorageItem[];
}

export interface BenchmarkRunItem {
  id: number;
  commitSha: string;
  branch: string;
  environment: string;
  recordedAtUtc: string;
  status: string;
  notes: string;
  metrics: BenchmarkMetricItem[];
}

export interface AdminUserRecord {
  id: number;
  email: string;
  fullName: string;
  isSuperUser: boolean;
  isActive: boolean;
  createdAt: string;
  roles: RoleSummary[];
  groups: GroupSummary[];
  effectivePermissions: string[];
}

export interface AdminRoleRecord {
  id: number;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  createdAt: string;
  assignedUsersCount?: number;
  assignedGroupsCount?: number;
}

export interface PermissionScopeGroup {
  scope: string;
  label: string;
  permissions: string[];
}

export interface AdminGroupRecord {
  id: number;
  name: string;
  description: string;
  createdAt: string;
  roles: { id: number; name: string; permissions: string[] }[];
  members: { id: number; email: string; fullName: string }[];
}

const TOKEN_KEY = 'cdr_admin_token';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);

  readonly currentUser = signal<AdminUserSession | null>(null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  hasPermission(permission: string): boolean {
    const user = this.currentUser();
    if (!user) return false;
    if (user.isSuperUser) return true;
    return user.permissions.includes(permission);
  }

  private headers(): HttpHeaders {
    const token = this.token;
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/admin/auth/login', { email, password }).pipe(
      tap((res) => {
        localStorage.setItem(TOKEN_KEY, res.token);
        this.currentUser.set(res.user);
      })
    );
  }

  fetchMe(): Observable<AdminUserSession> {
    return this.http
      .get<AdminUserSession>('/api/admin/auth/me', { headers: this.headers() })
      .pipe(tap((user) => this.currentUser.set(user)));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    this.currentUser.set(null);
  }

  forgotPassword(email: string): Observable<ForgotPasswordResponse> {
    return this.http.post<ForgotPasswordResponse>('/api/admin/auth/forgot-password', { email });
  }

  resetPassword(email: string, token: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/admin/auth/reset-password', {
      email,
      token,
      newPassword,
    });
  }

  // Blog / Articles
  getArticles(): Observable<ArticleDetail[]> {
    return this.http.get<ArticleDetail[]>('/api/admin/articles', { headers: this.headers() });
  }

  createArticle(payload: Partial<ArticleDetail>): Observable<ArticleDetail> {
    return this.http.post<ArticleDetail>('/api/admin/articles', payload, { headers: this.headers() });
  }

  updateArticle(id: number, payload: Partial<ArticleDetail>): Observable<ArticleDetail> {
    return this.http.put<ArticleDetail>(`/api/admin/articles/${id}`, payload, {
      headers: this.headers(),
    });
  }

  deleteArticle(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/articles/${id}`, { headers: this.headers() });
  }

  // Website Copy (words)
  getSiteContents(): Observable<SiteContentItem[]> {
    return this.http.get<SiteContentItem[]>('/api/admin/content/site', { headers: this.headers() });
  }

  updateSiteContent(id: number, value: string, label?: string): Observable<SiteContentItem> {
    return this.http.put<SiteContentItem>(
      `/api/admin/content/site/${id}`,
      { value, label },
      { headers: this.headers() }
    );
  }

  // Practice Areas
  getPracticeAreas(): Observable<PracticeArea[]> {
    return this.http.get<PracticeArea[]>('/api/admin/content/practice-areas', {
      headers: this.headers(),
    });
  }

  createPracticeArea(payload: Partial<PracticeArea>): Observable<PracticeArea> {
    return this.http.post<PracticeArea>('/api/admin/content/practice-areas', payload, {
      headers: this.headers(),
    });
  }

  updatePracticeArea(id: number, payload: Partial<PracticeArea>): Observable<PracticeArea> {
    return this.http.put<PracticeArea>(`/api/admin/content/practice-areas/${id}`, payload, {
      headers: this.headers(),
    });
  }

  deletePracticeArea(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/content/practice-areas/${id}`, {
      headers: this.headers(),
    });
  }

  // Users, Roles & Groups
  getUsers(): Observable<AdminUserRecord[]> {
    return this.http.get<AdminUserRecord[]>('/api/admin/users', { headers: this.headers() });
  }

  createUser(payload: {
    email: string;
    fullName: string;
    password: string;
    isSuperUser: boolean;
    isActive: boolean;
    roleIds: number[];
    groupIds: number[];
  }): Observable<AdminUserRecord> {
    return this.http.post<AdminUserRecord>('/api/admin/users', payload, {
      headers: this.headers(),
    });
  }

  updateUser(
    id: number,
    payload: {
      fullName: string;
      password?: string;
      isSuperUser: boolean;
      isActive: boolean;
      roleIds: number[];
      groupIds: number[];
    }
  ): Observable<AdminUserRecord> {
    return this.http.put<AdminUserRecord>(`/api/admin/users/${id}`, payload, {
      headers: this.headers(),
    });
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/users/${id}`, { headers: this.headers() });
  }

  getAvailablePermissions(): Observable<PermissionScopeGroup[]> {
    return this.http.get<PermissionScopeGroup[]>('/api/admin/roles/permissions', {
      headers: this.headers(),
    });
  }

  getRoles(): Observable<AdminRoleRecord[]> {
    return this.http.get<AdminRoleRecord[]>('/api/admin/roles', { headers: this.headers() });
  }

  createRole(payload: {
    name: string;
    description: string;
    permissions: string[];
  }): Observable<AdminRoleRecord> {
    return this.http.post<AdminRoleRecord>('/api/admin/roles', payload, {
      headers: this.headers(),
    });
  }

  updateRole(
    id: number,
    payload: { name: string; description: string; permissions: string[] }
  ): Observable<AdminRoleRecord> {
    return this.http.put<AdminRoleRecord>(`/api/admin/roles/${id}`, payload, {
      headers: this.headers(),
    });
  }

  deleteRole(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/roles/${id}`, { headers: this.headers() });
  }

  getGroups(): Observable<AdminGroupRecord[]> {
    return this.http.get<AdminGroupRecord[]>('/api/admin/groups', { headers: this.headers() });
  }

  createGroup(payload: {
    name: string;
    description: string;
    roleIds: number[];
    memberUserIds: number[];
  }): Observable<AdminGroupRecord> {
    return this.http.post<AdminGroupRecord>('/api/admin/groups', payload, {
      headers: this.headers(),
    });
  }

  updateGroup(
    id: number,
    payload: { name: string; description: string; roleIds: number[]; memberUserIds: number[] }
  ): Observable<AdminGroupRecord> {
    return this.http.put<AdminGroupRecord>(`/api/admin/groups/${id}`, payload, {
      headers: this.headers(),
    });
  }

  deleteGroup(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/groups/${id}`, { headers: this.headers() });
  }

  // Media / Images library
  getMedia(): Observable<MediaFileItem[]> {
    return this.http.get<MediaFileItem[]>('/api/admin/media', { headers: this.headers() });
  }

  uploadMedia(file: File): Observable<MediaFileItem> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<MediaFileItem>('/api/admin/media', form, { headers: this.headers() });
  }

  deleteMedia(fileName: string): Observable<void> {
    return this.http.delete<void>(`/api/admin/media/${encodeURIComponent(fileName)}`, {
      headers: this.headers(),
    });
  }

  // Client Portal (Attorney Workbench)
  getPortalClients(): Observable<AdminPortalClient[]> {
    return this.http.get<AdminPortalClient[]>('/api/admin/portal/clients', { headers: this.headers() });
  }

  createPortalClient(payload: {
    fullName: string;
    companyName?: string;
    email: string;
    phone?: string;
    idOrRegNumber?: string;
    clientType?: string;
    nextcloudFolderUrl?: string;
    sendEmail?: boolean;
  }): Observable<{ client: AdminPortalClient; temporaryPassword: string; portalUrl: string; emailSent: boolean }> {
    return this.http.post<{ client: AdminPortalClient; temporaryPassword: string; portalUrl: string; emailSent: boolean }>(
      '/api/admin/portal/clients',
      payload,
      { headers: this.headers() }
    );
  }

  updatePortalClient(id: number, payload: Partial<AdminPortalClient>): Observable<AdminPortalClient> {
    return this.http.put<AdminPortalClient>(`/api/admin/portal/clients/${id}`, payload, { headers: this.headers() });
  }

  issuePortalCredentials(id: number): Observable<{ clientId: number; email: string; fullName: string; temporaryPassword: string; portalUrl: string }> {
    return this.http.post<{ clientId: number; email: string; fullName: string; temporaryPassword: string; portalUrl: string }>(
      `/api/admin/portal/clients/${id}/issue-credentials`,
      {},
      { headers: this.headers() }
    );
  }

  getPortalMatters(clientId?: number): Observable<AdminPortalMatterSummary[]> {
    const q = clientId ? `?clientId=${clientId}` : '';
    return this.http.get<AdminPortalMatterSummary[]>(`/api/admin/portal/matters${q}`, { headers: this.headers() });
  }

  getPortalMatter(id: number): Observable<AdminPortalMatterDetail> {
    return this.http.get<AdminPortalMatterDetail>(`/api/admin/portal/matters/${id}`, { headers: this.headers() });
  }

  createPortalMatter(payload: {
    clientId: number;
    title: string;
    practiceArea?: string;
    status?: string;
    progressPercent?: number;
    leadAttorneyUserId: number;
    summary?: string;
    nextMilestoneTitle?: string;
    nextMilestoneDate?: string | null;
    retentionDays?: number;
    templateId?: number | null;
    sendTemplateSignature?: boolean;
  }): Observable<AdminPortalMatterDetail> {
    return this.http.post<AdminPortalMatterDetail>('/api/admin/portal/matters', payload, { headers: this.headers() });
  }

  getPortalStaff(): Observable<PortalStaffUser[]> {
    return this.http.get<PortalStaffUser[]>('/api/admin/portal/staff', { headers: this.headers() });
  }

  assignMatterTeam(matterId: number, payload: {
    userId: number;
    matterRole: string;
    canViewDocuments: boolean;
    canUploadDocuments: boolean;
    canManageFica: boolean;
    canRequestSignatures: boolean;
    canMessageClient: boolean;
    canManageLedger: boolean;
    canManageTeam: boolean;
    accessDurationDays?: number | null;
    accessExpiresAtUtc?: string | null;
    notes?: string;
  }): Observable<MatterTeamAssignmentItem> {
    return this.http.post<MatterTeamAssignmentItem>(`/api/admin/portal/matters/${matterId}/team`, payload, { headers: this.headers() });
  }

  revokeMatterTeam(assignmentId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/team/${assignmentId}`, { headers: this.headers() });
  }

  updateMatterRetention(matterId: number, payload: {
    markResolved?: boolean;
    markBillsSettled?: boolean;
    retentionDays?: number;
    retentionPolicyNote?: string;
  }): Observable<unknown> {
    return this.http.put(`/api/admin/portal/matters/${matterId}/retention`, payload, { headers: this.headers() });
  }

  getRetentionAlerts(): Observable<RetentionAlertsResponse> {
    return this.http.get<RetentionAlertsResponse>('/api/admin/portal/retention-alerts', { headers: this.headers() });
  }

  purgeMatterData(matterId: number, confirmReference: string, reason: string): Observable<unknown> {
    return this.http.post(`/api/admin/portal/matters/${matterId}/purge-data`, { confirmReference, reason }, { headers: this.headers() });
  }

  updatePortalMatter(id: number, payload: Record<string, unknown>): Observable<unknown> {
    return this.http.put(`/api/admin/portal/matters/${id}`, payload, { headers: this.headers() });
  }

  addPortalMilestone(matterId: number, payload: { title: string; description?: string; eventDate?: string; isCompleted: boolean; isClientVisible: boolean }): Observable<unknown> {
    return this.http.post(`/api/admin/portal/matters/${matterId}/milestones`, payload, { headers: this.headers() });
  }

  deletePortalMilestone(milestoneId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/milestones/${milestoneId}`, { headers: this.headers() });
  }

  updatePortalFica(ficaId: number, status: string, notes: string): Observable<unknown> {
    return this.http.put(`/api/admin/portal/fica/${ficaId}`, { status, notes }, { headers: this.headers() });
  }

  uploadPortalDocument(matterId: number, file: File, category: string, folder: string, isClientVisible: boolean): Observable<unknown> {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    form.append('folder', folder);
    form.append('isClientVisible', String(isClientVisible));
    return this.http.post(`/api/admin/portal/matters/${matterId}/documents`, form, { headers: this.headers() });
  }

  togglePortalDocumentVisibility(docId: number, isClientVisible: boolean): Observable<unknown> {
    return this.http.put(`/api/admin/portal/documents/${docId}/visibility`, { isClientVisible }, { headers: this.headers() });
  }

  downloadPortalDocument(docId: number): Observable<Blob> {
    return this.http.get(`/api/admin/portal/documents/${docId}/download`, { headers: this.headers(), responseType: 'blob' });
  }

  deletePortalDocument(docId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/documents/${docId}`, { headers: this.headers() });
  }

  getPortalShareLinks(matterId: number): Observable<PortalShareLinkItem[]> {
    return this.http.get<PortalShareLinkItem[]>(`/api/admin/portal/matters/${matterId}/share-links`, { headers: this.headers() });
  }

  createPortalShareLink(docId: number, payload: { recipientLabel: string; password: string; expiresInHours: number; maxDownloads: number }): Observable<{ id: number; shareUrl: string; expiresAtUtc: string; maxDownloads: number }> {
    return this.http.post<{ id: number; shareUrl: string; expiresAtUtc: string; maxDownloads: number }>(
      `/api/admin/portal/documents/${docId}/share-links`,
      payload,
      { headers: this.headers() }
    );
  }

  revokePortalShareLink(linkId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/share-links/${linkId}`, { headers: this.headers() });
  }

  addPortalSignature(matterId: number, title: string, sourceDocumentId: number | null): Observable<unknown> {
    return this.http.post(`/api/admin/portal/matters/${matterId}/signatures`, { title, sourceDocumentId }, { headers: this.headers() });
  }

  updatePortalSignature(sigId: number, status: string): Observable<unknown> {
    return this.http.put(`/api/admin/portal/signatures/${sigId}`, { status }, { headers: this.headers() });
  }

  toggleMatterMessaging(matterId: number, enabled: boolean): Observable<{ id: number; messagingEnabled: boolean }> {
    return this.http.put<{ id: number; messagingEnabled: boolean }>(
      `/api/admin/portal/matters/${matterId}/messaging`,
      { enabled },
      { headers: this.headers() }
    );
  }

  sendPortalMessage(matterId: number, body: string): Observable<unknown> {
    return this.http.post(`/api/admin/portal/matters/${matterId}/messages`, { body }, { headers: this.headers() });
  }

  addPortalLedgerEntry(matterId: number, payload: { entryType: string; description: string; amountZar: number; reference?: string }): Observable<unknown> {
    return this.http.post(`/api/admin/portal/matters/${matterId}/ledger`, payload, { headers: this.headers() });
  }

  deletePortalLedgerEntry(entryId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/ledger/${entryId}`, { headers: this.headers() });
  }

  getPortalAuditLogs(): Observable<PortalAuditLogItem[]> {
    return this.http.get<PortalAuditLogItem[]>('/api/admin/portal/audit-logs', { headers: this.headers() });
  }

  getPortalUsage(): Observable<TenantUsageSummary> {
    return this.http.get<TenantUsageSummary>('/api/admin/portal/usage', { headers: this.headers() });
  }

  // ---- Lawyer Workbench, Notifications, Tasks, Document Requests, Templates & 1-Click E-Sign ----
  getWorkbench(): Observable<WorkbenchResponse> {
    return this.http.get<WorkbenchResponse>('/api/admin/portal/workbench', { headers: this.headers() });
  }

  markNotificationRead(id: number): Observable<unknown> {
    return this.http.post(`/api/admin/portal/notifications/${id}/read`, {}, { headers: this.headers() });
  }

  markAllNotificationsRead(): Observable<unknown> {
    return this.http.post('/api/admin/portal/notifications/read-all', {}, { headers: this.headers() });
  }

  createMatterTask(matterId: number, payload: { title: string; description?: string; priority?: string; assignedToUserId?: number | null; dueDateUtc?: string | null }): Observable<MatterTaskItem> {
    return this.http.post<MatterTaskItem>(`/api/admin/portal/matters/${matterId}/tasks`, payload, { headers: this.headers() });
  }

  updateMatterTask(taskId: number, payload: { title?: string; description?: string; priority?: string; status?: string; assignedToUserId?: number | null; clearAssignee?: boolean; dueDateUtc?: string | null; clearDueDate?: boolean }): Observable<MatterTaskItem> {
    return this.http.put<MatterTaskItem>(`/api/admin/portal/tasks/${taskId}`, payload, { headers: this.headers() });
  }

  deleteMatterTask(taskId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/tasks/${taskId}`, { headers: this.headers() });
  }

  createDocumentRequest(matterId: number, payload: { requirementName: string; category?: string; instructions?: string; dueDateUtc?: string | null }): Observable<unknown> {
    return this.http.post(`/api/admin/portal/matters/${matterId}/requests`, payload, { headers: this.headers() });
  }

  deleteDocumentRequest(itemId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/requests/${itemId}`, { headers: this.headers() });
  }

  getTemplates(): Observable<FirmTemplateItem[]> {
    return this.http.get<FirmTemplateItem[]>('/api/admin/portal/templates', { headers: this.headers() });
  }

  createTemplate(payload: Partial<FirmTemplateItem>): Observable<FirmTemplateItem> {
    return this.http.post<FirmTemplateItem>('/api/admin/portal/templates', payload, { headers: this.headers() });
  }

  updateTemplate(id: number, payload: Partial<FirmTemplateItem>): Observable<FirmTemplateItem> {
    return this.http.put<FirmTemplateItem>(`/api/admin/portal/templates/${id}`, payload, { headers: this.headers() });
  }

  deleteTemplate(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/portal/templates/${id}`, { headers: this.headers() });
  }

  applyTemplateToMatter(matterId: number, payload: { templateId: number; includeDocumentRequests: boolean; includeTasks: boolean; includeMilestones: boolean; generateAndSendSignature: boolean }): Observable<{ templateName: string; requestsAdded: number; tasksAdded: number; milestonesAdded: number; signatureRequestId: number | null }> {
    return this.http.post<{ templateName: string; requestsAdded: number; tasksAdded: number; milestonesAdded: number; signatureRequestId: number | null }>(
      `/api/admin/portal/matters/${matterId}/apply-template`,
      payload,
      { headers: this.headers() }
    );
  }

  createSignatureFromTemplate(matterId: number, payload: { templateId?: number | null; title?: string; customBody?: string }): Observable<unknown> {
    return this.http.post(`/api/admin/portal/matters/${matterId}/signatures/from-template`, payload, { headers: this.headers() });
  }

  uploadAndCreateSignature(matterId: number, file: File, title: string): Observable<unknown> {
    const form = new FormData();
    form.append('file', file);
    form.append('title', title);
    return this.http.post(`/api/admin/portal/matters/${matterId}/signatures/upload`, form, { headers: this.headers() });
  }

  // Benchmarks
  getBenchmarks(): Observable<BenchmarkRunItem[]> {
    return this.http.get<BenchmarkRunItem[]>('/api/admin/benchmarks', { headers: this.headers() });
  }
}
