import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AdminApiService,
  AdminGroupRecord,
  AdminRoleRecord,
  AdminUserRecord,
  MediaFileItem,
  SiteContentItem,
} from '../../services/admin-api.service';
import { ApiService, ArticleDetail, PracticeArea } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';
import { ThemeService } from '../../services/theme.service';

type AdminTab = 'overview' | 'blog' | 'content' | 'media' | 'users';
type UsersSubTab = 'users' | 'groups' | 'roles';
type AuthView = 'login' | 'forgot' | 'reset';

@Component({
  selector: 'app-admin',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './admin.html',
  styleUrl: './admin.css',
})
export class AdminComponent implements OnInit {
  readonly adminApi = inject(AdminApiService);
  private readonly publicApi = inject(ApiService);
  private readonly seo = inject(SeoService);
  readonly themeService = inject(ThemeService);
  readonly theme = this.themeService.theme;

  readonly authView = signal<AuthView>('login');
  readonly activeTab = signal<AdminTab>('overview');
  readonly usersSubTab = signal<UsersSubTab>('users');

  readonly toast = signal<{ type: 'success' | 'error'; text: string } | null>(null);
  readonly busy = signal(false);

  // Auth forms
  loginEmail = '';
  loginPassword = '';
  forgotEmail = 'dane@groundworkwebcompany.com';
  devResetToken = signal<string | null>(null);
  resetEmail = '';
  resetToken = '';
  resetNewPassword = '';

  // Data signals
  readonly articles = signal<ArticleDetail[]>([]);
  readonly siteContents = signal<SiteContentItem[]>([]);
  readonly practiceAreas = signal<PracticeArea[]>([]);
  readonly mediaFiles = signal<MediaFileItem[]>([]);
  readonly uploadingMedia = signal(false);
  readonly copiedMediaUrl = signal<string | null>(null);
  readonly users = signal<AdminUserRecord[]>([]);
  readonly roles = signal<AdminRoleRecord[]>([]);
  readonly groups = signal<AdminGroupRecord[]>([]);

  // Blog editor state
  readonly articleSearch = signal('');
  readonly editingArticle = signal<Partial<ArticleDetail> | null>(null);
  readonly previewArticle = signal<ArticleDetail | null>(null);

  // Site copy state
  readonly contentDrafts = signal<Record<number, string>>({});

  // Practice area editor state
  readonly editingArea = signal<{
    id?: number;
    title: string;
    slug: string;
    summary: string;
    description: string;
    servicesText: string;
    imageUrl: string;
    displayOrder: number;
  } | null>(null);

  // User editor state
  readonly editingUser = signal<{
    id?: number;
    email: string;
    fullName: string;
    password: string;
    isSuperUser: boolean;
    isActive: boolean;
    roleIds: number[];
    groupIds: number[];
  } | null>(null);

  // Role editor state
  readonly editingRole = signal<{
    id?: number;
    name: string;
    description: string;
    isSystem?: boolean;
    permissions: string[];
  } | null>(null);

  // Group editor state
  readonly editingGroup = signal<{
    id?: number;
    name: string;
    description: string;
    roleIds: number[];
    memberUserIds: number[];
  } | null>(null);

  readonly permissionMatrix = [
    { scope: 'blog', label: 'Blog & Resources' },
    { scope: 'content', label: 'Website Copy & Areas' },
    { scope: 'users', label: 'Users, Groups & Roles' },
  ];
  readonly crudActions = ['read', 'create', 'update', 'delete'] as const;

  readonly filteredArticles = computed(() => {
    const q = this.articleSearch().trim().toLowerCase();
    if (!q) return this.articles();
    return this.articles().filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q)
    );
  });

  readonly groupedSiteContents = computed(() => {
    const pageOrder = ['Home', 'Founder', 'Practice Areas', 'Resources', 'Contact', 'Footer'];
    const groups: Record<string, SiteContentItem[]> = {};
    for (const item of this.siteContents()) {
      (groups[item.page] ??= []).push(item);
    }
    return Object.entries(groups)
      .sort(([a], [b]) => {
        const ia = pageOrder.indexOf(a);
        const ib = pageOrder.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      })
      .map(([page, items]) => ({
        page,
        items: [...items].sort((x, y) => x.displayOrder - y.displayOrder),
      }));
  });

  ngOnInit(): void {
    this.seo.update({
      title: 'Admin | De Rose Attorneys Inc.',
      description: 'Internal administration portal for De Rose Attorneys Inc.',
      path: '/admin',
      robots: 'noindex, nofollow',
    });
    if (this.adminApi.token) {
      this.adminApi.fetchMe().subscribe({
        next: () => this.loadPermittedData(),
        error: () => this.adminApi.logout(),
      });
    }
  }

  toggleTheme(): void {
    this.themeService.toggle();
  }

  can(permission: string): boolean {
    return this.adminApi.hasPermission(permission);
  }

  private notify(type: 'success' | 'error', text: string): void {
    this.toast.set({ type, text });
    setTimeout(() => {
      if (this.toast()?.text === text) this.toast.set(null);
    }, 5000);
  }

  private extractError(err: any, fallback: string): string {
    return err?.error?.message || fallback;
  }

  // ---- Auth ----
  submitLogin(): void {
    this.busy.set(true);
    this.adminApi.login(this.loginEmail, this.loginPassword).subscribe({
      next: () => {
        this.busy.set(false);
        this.loginPassword = '';
        this.activeTab.set('overview');
        this.loadPermittedData();
        this.notify('success', 'Signed in to CDR Admin.');
      },
      error: (err) => {
        this.busy.set(false);
        this.notify('error', this.extractError(err, 'Sign in failed.'));
      },
    });
  }

  submitForgotPassword(): void {
    this.busy.set(true);
    this.devResetToken.set(null);
    this.adminApi.forgotPassword(this.forgotEmail).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.resetEmail = this.forgotEmail;
        if (res.devResetToken) {
          this.devResetToken.set(res.devResetToken);
          this.resetToken = res.devResetToken;
        }
        this.notify('success', res.message);
      },
      error: (err) => {
        this.busy.set(false);
        this.notify('error', this.extractError(err, 'Could not generate reset token.'));
      },
    });
  }

  submitResetPassword(): void {
    this.busy.set(true);
    this.adminApi.resetPassword(this.resetEmail, this.resetToken, this.resetNewPassword).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.resetNewPassword = '';
        this.devResetToken.set(null);
        this.authView.set('login');
        this.loginEmail = this.resetEmail;
        this.notify('success', res.message);
      },
      error: (err) => {
        this.busy.set(false);
        this.notify('error', this.extractError(err, 'Password reset failed.'));
      },
    });
  }

  signOut(): void {
    this.adminApi.logout();
    this.articles.set([]);
    this.siteContents.set([]);
    this.practiceAreas.set([]);
    this.mediaFiles.set([]);
    this.users.set([]);
    this.roles.set([]);
    this.groups.set([]);
    this.notify('success', 'Signed out.');
  }

  // ---- Data loading ----
  selectTab(tab: AdminTab): void {
    this.activeTab.set(tab);
    this.loadPermittedData();
  }

  loadPermittedData(): void {
    if (this.can('blog:read')) {
      this.adminApi.getArticles().subscribe({
        next: (list) => this.articles.set(list),
        error: () => {},
      });
    }
    if (this.can('content:read')) {
      this.adminApi.getSiteContents().subscribe({
        next: (list) => {
          this.siteContents.set(list);
          const drafts: Record<number, string> = {};
          for (const item of list) drafts[item.id] = item.value;
          this.contentDrafts.set(drafts);
        },
        error: () => {},
      });
      this.adminApi.getPracticeAreas().subscribe({
        next: (list) => this.practiceAreas.set(list),
        error: () => {},
      });
      this.adminApi.getMedia().subscribe({
        next: (list) => this.mediaFiles.set(list),
        error: () => {},
      });
    }
    if (this.can('users:read')) {
      this.adminApi.getUsers().subscribe({ next: (u) => this.users.set(u), error: () => {} });
      this.adminApi.getRoles().subscribe({ next: (r) => this.roles.set(r), error: () => {} });
      this.adminApi.getGroups().subscribe({ next: (g) => this.groups.set(g), error: () => {} });
    }
  }

  // ---- Blog CRUD ----
  openNewArticle(): void {
    this.editingArticle.set({
      title: '',
      slug: '',
      category: 'Corporate Law',
      excerpt: '',
      content: '',
      author: this.adminApi.currentUser()?.fullName || 'CDR Attorneys Inc.',
      readTimeMinutes: 5,
      isFeatured: false,
      imageUrl: '/assets/images/sandton-architecture.jpg',
    });
  }

  openEditArticle(article: ArticleDetail): void {
    this.editingArticle.set({ ...article });
  }

  saveArticle(): void {
    const draft = this.editingArticle();
    if (!draft) return;

    this.busy.set(true);
    const req$ = draft.id
      ? this.adminApi.updateArticle(draft.id, draft)
      : this.adminApi.createArticle(draft);

    req$.subscribe({
      next: () => {
        this.busy.set(false);
        this.editingArticle.set(null);
        this.publicApi.invalidateCache();
        this.loadPermittedData();
        this.notify('success', draft.id ? 'Article updated.' : 'Article created.');
      },
      error: (err) => {
        this.busy.set(false);
        this.notify('error', this.extractError(err, 'Failed to save article.'));
      },
    });
  }

  deleteArticle(article: ArticleDetail): void {
    if (!confirm(`Delete "${article.title}"?`)) return;
    this.adminApi.deleteArticle(article.id).subscribe({
      next: () => {
        this.publicApi.invalidateCache();
        this.loadPermittedData();
        this.notify('success', 'Article deleted.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete article.')),
    });
  }

  // ---- Website Copy & Practice Areas ----
  updateDraft(id: number, value: string): void {
    this.contentDrafts.update((d) => ({ ...d, [id]: value }));
  }

  saveSiteContent(item: SiteContentItem): void {
    const value = this.contentDrafts()[item.id] ?? item.value;
    this.adminApi.updateSiteContent(item.id, value, item.label).subscribe({
      next: (updated) => {
        this.siteContents.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
        this.publicApi.loadSiteContent(true);
        this.notify('success', `Saved "${updated.label}".`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to save copy.')),
    });
  }

  openNewArea(): void {
    this.editingArea.set({
      title: '',
      slug: '',
      summary: '',
      description: '',
      servicesText: '',
      imageUrl: '/assets/images/sandton-architecture.jpg',
      displayOrder: this.practiceAreas().length + 1,
    });
  }

  openEditArea(area: PracticeArea): void {
    this.editingArea.set({
      id: area.id,
      title: area.title,
      slug: area.slug,
      summary: area.summary,
      description: area.description,
      servicesText: area.services.join('\n'),
      imageUrl: area.imageUrl,
      displayOrder: area.displayOrder,
    });
  }

  savePracticeArea(): void {
    const draft = this.editingArea();
    if (!draft) return;

    const payload = {
      title: draft.title,
      slug: draft.slug,
      summary: draft.summary,
      description: draft.description,
      services: draft.servicesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      imageUrl: draft.imageUrl,
      displayOrder: draft.displayOrder,
    };

    const req$ = draft.id
      ? this.adminApi.updatePracticeArea(draft.id, payload)
      : this.adminApi.createPracticeArea(payload);

    req$.subscribe({
      next: () => {
        this.editingArea.set(null);
        this.publicApi.invalidateCache();
        this.loadPermittedData();
        this.notify('success', draft.id ? 'Practice area updated.' : 'Practice area created.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to save practice area.')),
    });
  }

  deletePracticeArea(area: PracticeArea): void {
    if (!confirm(`Delete practice area "${area.title}"?`)) return;
    this.adminApi.deletePracticeArea(area.id).subscribe({
      next: () => {
        this.publicApi.invalidateCache();
        this.loadPermittedData();
        this.notify('success', 'Practice area deleted.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete practice area.')),
    });
  }

  // ---- Media / Images Library ----
  onMediaFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      this.notify('error', 'Only JPG, PNG, WebP, and GIF images are allowed.');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.notify('error', 'Image must be 10 MB or smaller.');
      input.value = '';
      return;
    }

    this.uploadingMedia.set(true);
    this.adminApi.uploadMedia(file).subscribe({
      next: (uploaded) => {
        this.uploadingMedia.set(false);
        this.mediaFiles.update((list) => [uploaded, ...list]);
        input.value = '';
        this.notify('success', `Uploaded ${uploaded.fileName}. Click Copy Link to use it.`);
      },
      error: (err) => {
        this.uploadingMedia.set(false);
        input.value = '';
        this.notify('error', this.extractError(err, 'Failed to upload image.'));
      },
    });
  }

  copyMediaLink(url: string): void {
    const done = () => {
      this.copiedMediaUrl.set(url);
      this.notify('success', 'Image link copied to clipboard.');
      setTimeout(() => {
        if (this.copiedMediaUrl() === url) this.copiedMediaUrl.set(null);
      }, 2500);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => {
        this.fallbackCopyText(url);
        done();
      });
    } else {
      this.fallbackCopyText(url);
      done();
    }
  }

  private fallbackCopyText(text: string): void {
    if (typeof document === 'undefined') return;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // ignore fallback errors
    }
    document.body.removeChild(ta);
  }

  deleteMediaFile(item: MediaFileItem): void {
    if (!confirm(`Delete image "${item.fileName}"? Any page linking to it will stop showing it.`)) return;
    this.adminApi.deleteMedia(item.fileName).subscribe({
      next: () => {
        this.mediaFiles.update((list) => list.filter((x) => x.fileName !== item.fileName));
        this.notify('success', 'Image deleted.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete image.')),
    });
  }

  formatFileSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  // ---- Users CRUD ----
  openNewUser(): void {
    this.editingUser.set({
      email: '',
      fullName: '',
      password: '',
      isSuperUser: false,
      isActive: true,
      roleIds: [],
      groupIds: [],
    });
  }

  openEditUser(user: AdminUserRecord): void {
    this.editingUser.set({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      password: '',
      isSuperUser: user.isSuperUser,
      isActive: user.isActive,
      roleIds: user.roles.map((r) => r.id),
      groupIds: user.groups.map((g) => g.id),
    });
  }

  toggleUserRole(roleId: number): void {
    this.editingUser.update((u) => {
      if (!u) return u;
      const roleIds = u.roleIds.includes(roleId)
        ? u.roleIds.filter((id) => id !== roleId)
        : [...u.roleIds, roleId];
      return { ...u, roleIds };
    });
  }

  toggleUserGroup(groupId: number): void {
    this.editingUser.update((u) => {
      if (!u) return u;
      const groupIds = u.groupIds.includes(groupId)
        ? u.groupIds.filter((id) => id !== groupId)
        : [...u.groupIds, groupId];
      return { ...u, groupIds };
    });
  }

  saveUser(): void {
    const draft = this.editingUser();
    if (!draft) return;

    const req$ = draft.id
      ? this.adminApi.updateUser(draft.id, {
          fullName: draft.fullName,
          password: draft.password || undefined,
          isSuperUser: draft.isSuperUser,
          isActive: draft.isActive,
          roleIds: draft.roleIds,
          groupIds: draft.groupIds,
        })
      : this.adminApi.createUser({
          email: draft.email,
          fullName: draft.fullName,
          password: draft.password,
          isSuperUser: draft.isSuperUser,
          isActive: draft.isActive,
          roleIds: draft.roleIds,
          groupIds: draft.groupIds,
        });

    req$.subscribe({
      next: () => {
        this.editingUser.set(null);
        this.loadPermittedData();
        // Refresh own session in case current user's roles changed
        this.adminApi.fetchMe().subscribe();
        this.notify('success', draft.id ? 'User updated.' : 'User created.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to save user.')),
    });
  }

  deleteUser(user: AdminUserRecord): void {
    if (!confirm(`Delete user "${user.email}"?`)) return;
    this.adminApi.deleteUser(user.id).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', 'User deleted.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete user.')),
    });
  }

  // ---- Roles CRUD ----
  openNewRole(): void {
    this.editingRole.set({
      name: '',
      description: '',
      permissions: [],
    });
  }

  openEditRole(role: AdminRoleRecord): void {
    this.editingRole.set({
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      permissions: [...role.permissions],
    });
  }

  toggleRolePermission(perm: string): void {
    this.editingRole.update((r) => {
      if (!r) return r;
      const permissions = r.permissions.includes(perm)
        ? r.permissions.filter((p) => p !== perm)
        : [...r.permissions, perm];
      return { ...r, permissions };
    });
  }

  saveRole(): void {
    const draft = this.editingRole();
    if (!draft) return;

    const req$ = draft.id
      ? this.adminApi.updateRole(draft.id, {
          name: draft.name,
          description: draft.description,
          permissions: draft.permissions,
        })
      : this.adminApi.createRole({
          name: draft.name,
          description: draft.description,
          permissions: draft.permissions,
        });

    req$.subscribe({
      next: () => {
        this.editingRole.set(null);
        this.loadPermittedData();
        this.adminApi.fetchMe().subscribe();
        this.notify('success', draft.id ? 'Role updated.' : 'Role created.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to save role.')),
    });
  }

  deleteRole(role: AdminRoleRecord): void {
    if (!confirm(`Delete role "${role.name}"?`)) return;
    this.adminApi.deleteRole(role.id).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', 'Role deleted.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete role.')),
    });
  }

  // ---- Groups CRUD ----
  openNewGroup(): void {
    this.editingGroup.set({
      name: '',
      description: '',
      roleIds: [],
      memberUserIds: [],
    });
  }

  openEditGroup(group: AdminGroupRecord): void {
    this.editingGroup.set({
      id: group.id,
      name: group.name,
      description: group.description,
      roleIds: group.roles.map((r) => r.id),
      memberUserIds: group.members.map((m) => m.id),
    });
  }

  toggleGroupRole(roleId: number): void {
    this.editingGroup.update((g) => {
      if (!g) return g;
      const roleIds = g.roleIds.includes(roleId)
        ? g.roleIds.filter((id) => id !== roleId)
        : [...g.roleIds, roleId];
      return { ...g, roleIds };
    });
  }

  toggleGroupMember(userId: number): void {
    this.editingGroup.update((g) => {
      if (!g) return g;
      const memberUserIds = g.memberUserIds.includes(userId)
        ? g.memberUserIds.filter((id) => id !== userId)
        : [...g.memberUserIds, userId];
      return { ...g, memberUserIds };
    });
  }

  saveGroup(): void {
    const draft = this.editingGroup();
    if (!draft) return;

    const req$ = draft.id
      ? this.adminApi.updateGroup(draft.id, {
          name: draft.name,
          description: draft.description,
          roleIds: draft.roleIds,
          memberUserIds: draft.memberUserIds,
        })
      : this.adminApi.createGroup({
          name: draft.name,
          description: draft.description,
          roleIds: draft.roleIds,
          memberUserIds: draft.memberUserIds,
        });

    req$.subscribe({
      next: () => {
        this.editingGroup.set(null);
        this.loadPermittedData();
        this.adminApi.fetchMe().subscribe();
        this.notify('success', draft.id ? 'Group updated.' : 'Group created.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to save group.')),
    });
  }

  deleteGroup(group: AdminGroupRecord): void {
    if (!confirm(`Delete group "${group.name}"?`)) return;
    this.adminApi.deleteGroup(group.id).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', 'Group deleted.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete group.')),
    });
  }
}
