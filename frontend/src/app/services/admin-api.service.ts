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
}
