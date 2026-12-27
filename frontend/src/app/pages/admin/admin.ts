import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AdminApiService,
  AdminGroupRecord,
  AdminPortalClient,
  AdminPortalMatterDetail,
  AdminPortalMatterSummary,
  AdminRoleRecord,
  AdminUserRecord,
  BenchmarkRunItem,
  MediaFileItem,
  PortalAuditLogItem,
  PortalShareLinkItem,
  PortalStaffUser,
  RetentionAlertsResponse,
  SiteContentItem,
  TenantUsageSummary,
} from '../../services/admin-api.service';
import { ApiService, ArticleDetail, PracticeArea } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';
import { ThemeService } from '../../services/theme.service';

type AdminTab = 'overview' | 'blog' | 'content' | 'media' | 'portal' | 'benchmarks' | 'users';
type PortalSubTab = 'matters' | 'clients' | 'retention' | 'usage' | 'audit';
type MatterShowTab = 'summary' | 'fica' | 'vault' | 'messages' | 'billing' | 'team' | 'retention';
type UsersSubTab = 'users' | 'groups' | 'roles';
type AuthView = 'login' | 'forgot' | 'reset';

@Component({
  selector: 'app-admin',
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe],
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
  readonly portalSubTab = signal<PortalSubTab>('matters');
  readonly matterShowTab = signal<MatterShowTab>('summary');
  readonly matterSearch = signal('');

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
  readonly portalClients = signal<AdminPortalClient[]>([]);
  readonly portalMatters = signal<AdminPortalMatterSummary[]>([]);
  readonly portalStaff = signal<PortalStaffUser[]>([]);
  readonly retentionAlerts = signal<RetentionAlertsResponse | null>(null);
  readonly tenantUsage = signal<TenantUsageSummary | null>(null);
  readonly selectedPortalMatter = signal<AdminPortalMatterDetail | null>(null);
  readonly portalAuditLogs = signal<PortalAuditLogItem[]>([]);
  readonly portalShareLinks = signal<PortalShareLinkItem[]>([]);
  readonly benchmarkRuns = signal<BenchmarkRunItem[]>([]);
  readonly shareTargetDocId = signal<number | null>(null);
  readonly createdShareLink = signal<{ shareUrl: string; recipientLabel: string; expiresAtUtc: string } | null>(null);
  shareForm = { recipientLabel: '', password: '', expiresInHours: 72, maxDownloads: 5 };
  newDocFolder = 'General';
  readonly vaultFolders = ['General', 'FICA', 'Contracts & Drafts', 'Court Pleadings', 'Discovery', 'Signed Instruments', 'Correspondence'];
  readonly matterRolePresets = ['Lead Attorney', 'Co-Chair / Co-Counsel', 'Paralegal', 'Candidate Attorney', 'Billing Clerk', 'Read-Only Observer'];
  readonly issuedCredentials = signal<{ fullName: string; email: string; temporaryPassword: string; portalUrl: string } | null>(null);
  readonly showNewClientForm = signal(false);
  readonly showNewMatterForm = signal(false);

  // Portal attorney workbench forms (zero hardcoded names)
  newClient = { fullName: '', companyName: '', email: '', phone: '', idOrRegNumber: '', clientType: 'Individual', nextcloudFolderUrl: '', sendEmail: false };
  newMatter = { clientId: 0, title: '', practiceArea: 'Corporate & Commercial Law', status: 'Onboarding & FICA', progressPercent: 15, leadAttorneyUserId: 0, summary: '', nextMilestoneTitle: '', retentionDays: 1825 };
  matterEdit = { title: '', practiceArea: '', status: 'Active', progressPercent: 25, leadAttorneyUserId: null as number | null, summary: '', nextMilestoneTitle: '' };
  teamForm = {
    userId: 0,
    matterRole: 'Paralegal',
    canViewDocuments: true,
    canUploadDocuments: true,
    canManageFica: true,
    canRequestSignatures: false,
    canMessageClient: false,
    canManageLedger: false,
    canManageTeam: false,
    accessDurationDays: 30 as number | null,
    notes: '',
  };
  retentionForm = { retentionDays: 1825, retentionPolicyNote: '' };
  purgeConfirmRef = '';
  purgeReason = '';
  newMilestone = { title: '', description: '', isCompleted: false, isClientVisible: true };
  newDocCategory = 'Legal Document';
  newDocVisible = true;
  newSig: { title: string; sourceDocumentId: number | null } = { title: '', sourceDocumentId: null };
  newAttorneyMsg = '';
  newLedger = { entryType: 'RetainerDeposit', description: '', amountZar: 0, reference: '' };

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
    { scope: 'portal', label: 'Client Portal & Vault' },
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

  readonly filteredMatters = computed(() => {
    const q = this.matterSearch().trim().toLowerCase();
    const list = this.portalMatters();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.referenceNumber.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.clientName.toLowerCase().includes(q) ||
        m.clientEmail.toLowerCase().includes(q) ||
        m.status.toLowerCase().includes(q)
    );
  });

  readonly totalRetentionAlerts = computed(() => {
    const ra = this.retentionAlerts();
    if (!ra) return 0;
    return (
      ra.purgeDueMatters.length +
      ra.awaitingSettlementMatters.length +
      ra.upcomingPurgeMatters.length +
      ra.expiringAssignments.length
    );
  });

  readonly hasCmsOrUserAccess = computed(() => {
    const u = this.adminApi.currentUser();
    if (!u) return false;
    return u.isSuperUser || this.can('blog:read') || this.can('content:read') || this.can('users:read');
  });

  private applyDefaultLandingTab(): void {
    if (this.can('portal:read') && !this.hasCmsOrUserAccess()) {
      this.activeTab.set('portal');
      this.portalSubTab.set('matters');
      this.selectedPortalMatter.set(null);
    }
  }

  ngOnInit(): void {
    this.seo.update({
      title: 'Admin | De Rose Attorneys Inc.',
      description: 'Internal administration portal for De Rose Attorneys Inc.',
      path: '/admin',
      robots: 'noindex, nofollow',
    });
    if (this.adminApi.token) {
      this.adminApi.fetchMe().subscribe({
        next: () => {
          this.applyDefaultLandingTab();
          this.loadPermittedData();
        },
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
        this.applyDefaultLandingTab();
        this.loadPermittedData();
        this.notify('success', 'Signed in to De Rose Admin.');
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
    this.portalClients.set([]);
    this.portalMatters.set([]);
    this.selectedPortalMatter.set(null);
    this.portalAuditLogs.set([]);
    this.tenantUsage.set(null);
    this.benchmarkRuns.set([]);
    this.issuedCredentials.set(null);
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

  openPortalSection(section: PortalSubTab): void {
    this.activeTab.set('portal');
    this.portalSubTab.set(section);
    if (section === 'matters') {
      this.selectedPortalMatter.set(null);
    }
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
      this.adminApi.getBenchmarks().subscribe({
        next: (list) => this.benchmarkRuns.set(list),
        error: () => {},
      });
    }
    if (this.can('portal:read')) {
      this.adminApi.getPortalStaff().subscribe({
        next: (staff) => {
          this.portalStaff.set(staff);
          const me = this.adminApi.currentUser();
          if (!this.newMatter.leadAttorneyUserId && staff.length > 0) {
            const matchMe = me ? staff.find((s) => s.id === me.id) : undefined;
            this.newMatter.leadAttorneyUserId = matchMe ? matchMe.id : staff[0].id;
          }
          if (!this.teamForm.userId && staff.length > 0) {
            this.teamForm.userId = staff[0].id;
          }
        },
        error: () => {},
      });
      this.adminApi.getRetentionAlerts().subscribe({
        next: (alerts) => this.retentionAlerts.set(alerts),
        error: () => {},
      });
      this.adminApi.getPortalClients().subscribe({
        next: (list) => {
          this.portalClients.set(list);
          if (list.length > 0 && !this.newMatter.clientId) this.newMatter.clientId = list[0].id;
        },
        error: () => {},
      });
      this.adminApi.getPortalMatters().subscribe({
        next: (list) => {
          this.portalMatters.set(list);
          const curId = this.selectedPortalMatter()?.id;
          if (curId && !list.some((m) => m.id === curId)) {
            this.selectedPortalMatter.set(null);
          }
        },
        error: () => {},
      });
      this.adminApi.getPortalAuditLogs().subscribe({
        next: (list) => this.portalAuditLogs.set(list),
        error: () => {},
      });
    }
    if (this.can('portal:oversight')) {
      this.adminApi.getPortalUsage().subscribe({
        next: (u) => this.tenantUsage.set(u),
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

  // ---- Client Portal (Attorney Workbench) ----
  submitNewClient(): void {
    this.adminApi.createPortalClient(this.newClient).subscribe({
      next: (res) => {
        this.issuedCredentials.set({
          fullName: res.client.fullName,
          email: res.client.email,
          temporaryPassword: res.temporaryPassword,
          portalUrl: res.portalUrl,
        });
        this.newClient = { fullName: '', companyName: '', email: '', phone: '', idOrRegNumber: '', clientType: 'Individual', nextcloudFolderUrl: '', sendEmail: false };
        this.showNewClientForm.set(false);
        this.newMatter.clientId = res.client.id;
        this.loadPermittedData();
        this.notify('success', `Client "${res.client.fullName}" created. Share the one-time credentials shown above.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to create client.')),
    });
  }

  reissueCredentials(client: AdminPortalClient): void {
    if (!confirm(`Generate a new temporary password for ${client.email}? Their current password will stop working.`)) return;
    this.adminApi.issuePortalCredentials(client.id).subscribe({
      next: (res) => {
        this.issuedCredentials.set({
          fullName: res.fullName,
          email: res.email,
          temporaryPassword: res.temporaryPassword,
          portalUrl: res.portalUrl,
        });
        this.loadPermittedData();
        this.notify('success', 'New temporary credentials issued.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to issue credentials.')),
    });
  }

  toggleClientActive(client: AdminPortalClient): void {
    this.adminApi.updatePortalClient(client.id, { ...client, isActive: !client.isActive }).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', client.isActive ? 'Client suspended.' : 'Client reactivated.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to update client.')),
    });
  }

  copyCredentialsText(cred: { fullName: string; email: string; temporaryPassword: string; portalUrl: string }): void {
    const text = `De Rose Attorneys Inc. — Client Portal Access\nPortal: ${cred.portalUrl}\nEmail: ${cred.email}\nTemporary Password: ${cred.temporaryPassword}\n(You will be prompted to set a private password on first login.)`;
    this.copyMediaLink(text);
  }

  selectPortalMatter(id: number, targetTab?: MatterShowTab): void {
    this.adminApi.getPortalMatter(id).subscribe({
      next: (m) => {
        this.selectedPortalMatter.set(m);
        if (targetTab) {
          this.matterShowTab.set(targetTab);
        }
        this.matterEdit = {
          title: m.title,
          practiceArea: m.practiceArea,
          status: m.status,
          progressPercent: m.progressPercent,
          leadAttorneyUserId: m.leadAttorneyUserId,
          summary: m.summary,
          nextMilestoneTitle: m.nextMilestoneTitle,
        };
        this.retentionForm = {
          retentionDays: m.retention?.retentionDays ?? 1825,
          retentionPolicyNote: m.retention?.retentionPolicyNote ?? '',
        };
        this.purgeConfirmRef = '';
        this.purgeReason = '';
        const firstPdf = m.documents.find((d) => d.originalFileName.toLowerCase().endsWith('.pdf'));
        this.newSig.sourceDocumentId = firstPdf ? firstPdf.id : null;
        if (m.myCapabilities?.canViewDocuments) {
          this.adminApi.getPortalShareLinks(id).subscribe({
            next: (links) => this.portalShareLinks.set(links),
            error: () => this.portalShareLinks.set([]),
          });
        } else {
          this.portalShareLinks.set([]);
        }
      },
      error: (err) => this.notify('error', this.extractError(err, 'Could not load matter.')),
    });
  }

  jumpToMatter(matterId: number, tab: MatterShowTab = 'summary'): void {
    this.activeTab.set('portal');
    this.portalSubTab.set('matters');
    this.selectPortalMatter(matterId, tab);
  }

  backToMattersList(): void {
    this.selectedPortalMatter.set(null);
    this.matterShowTab.set('summary');
    this.adminApi.getPortalMatters().subscribe({ next: (list) => this.portalMatters.set(list), error: () => {} });
  }

  toggleMatterMessaging(enabled: boolean): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.toggleMatterMessaging(m.id, enabled).subscribe({
      next: () => {
        this.selectPortalMatter(m.id);
        this.adminApi.getPortalMatters().subscribe({ next: (list) => this.portalMatters.set(list), error: () => {} });
        this.notify('success', enabled ? 'Secure messaging enabled on this matter.' : 'Secure messaging disabled on this matter.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to toggle messaging.')),
    });
  }

  applyTeamRolePreset(role: string): void {
    this.teamForm.matterRole = role;
    // Secure messaging (canMessageClient) is ALWAYS opt-in (false) across all presets
    if (role === 'Lead Attorney' || role === 'Co-Chair / Co-Counsel') {
      Object.assign(this.teamForm, { canViewDocuments: true, canUploadDocuments: true, canManageFica: true, canRequestSignatures: true, canMessageClient: false, canManageLedger: true, canManageTeam: role === 'Lead Attorney' });
    } else if (role === 'Paralegal' || role === 'Candidate Attorney') {
      Object.assign(this.teamForm, { canViewDocuments: true, canUploadDocuments: true, canManageFica: true, canRequestSignatures: false, canMessageClient: false, canManageLedger: false, canManageTeam: false });
    } else if (role === 'Billing Clerk') {
      Object.assign(this.teamForm, { canViewDocuments: false, canUploadDocuments: false, canManageFica: false, canRequestSignatures: false, canMessageClient: false, canManageLedger: true, canManageTeam: false });
    } else {
      Object.assign(this.teamForm, { canViewDocuments: true, canUploadDocuments: false, canManageFica: false, canRequestSignatures: false, canMessageClient: false, canManageLedger: false, canManageTeam: false });
    }
  }

  submitAssignTeam(): void {
    const m = this.selectedPortalMatter();
    if (!m || !this.teamForm.userId) {
      this.notify('error', 'Select a registered staff user to assign.');
      return;
    }
    this.adminApi.assignMatterTeam(m.id, { ...this.teamForm }).subscribe({
      next: () => {
        this.teamForm.notes = '';
        this.selectPortalMatter(m.id);
        this.adminApi.getRetentionAlerts().subscribe({ next: (a) => this.retentionAlerts.set(a), error: () => {} });
        this.notify('success', `Assigned ${this.teamForm.matterRole} to ${m.referenceNumber}.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to assign team member.')),
    });
  }

  revokeTeamAssignment(assignmentId: number): void {
    const m = this.selectedPortalMatter();
    if (!m || !confirm('Immediately revoke this team member’s access to this matter?')) return;
    this.adminApi.revokeMatterTeam(assignmentId).subscribe({
      next: () => {
        this.selectPortalMatter(m.id);
        this.notify('success', 'Access revoked.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to revoke access.')),
    });
  }

  saveRetentionPolicy(): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.updateMatterRetention(m.id, this.retentionForm).subscribe({
      next: () => {
        this.selectPortalMatter(m.id);
        this.adminApi.getRetentionAlerts().subscribe({ next: (a) => this.retentionAlerts.set(a), error: () => {} });
        this.notify('success', 'Retention policy updated.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to update retention policy.')),
    });
  }

  markMatterResolved(): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.updateMatterRetention(m.id, { markResolved: true }).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', `${m.referenceNumber} marked Resolved.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to mark resolved.')),
    });
  }

  markBillsSettled(): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.updateMatterRetention(m.id, { markBillsSettled: true }).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', `Bills marked settled — retention countdown active.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to mark bills settled.')),
    });
  }

  executePurgeMatter(): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    if (this.purgeConfirmRef.trim() !== m.referenceNumber || !this.purgeReason.trim()) {
      this.notify('error', `Type exact reference '${m.referenceNumber}' and a compliance reason.`);
      return;
    }
    if (!confirm(`IRREVERSIBLE POPIA/GDPR ERASURE: permanently shred all vault documents, messages, and signatures for ${m.referenceNumber}?`)) return;
    this.adminApi.purgeMatterData(m.id, this.purgeConfirmRef.trim(), this.purgeReason.trim()).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', `Matter ${m.referenceNumber} data cryptographically purged.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to purge matter data.')),
    });
  }

  submitNewMatter(): void {
    if (!this.newMatter.clientId || !this.newMatter.title.trim() || !this.newMatter.leadAttorneyUserId) {
      this.notify('error', 'Select a client, Lead Attorney, and enter a matter title.');
      return;
    }
    this.adminApi.createPortalMatter(this.newMatter).subscribe({
      next: (created) => {
        this.showNewMatterForm.set(false);
        this.newMatter.title = '';
        this.newMatter.summary = '';
        this.newMatter.nextMilestoneTitle = '';
        this.selectedPortalMatter.set(created);
        this.loadPermittedData();
        this.notify('success', `Matter ${created.referenceNumber} opened.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to open matter.')),
    });
  }

  saveMatterDetails(): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.updatePortalMatter(m.id, this.matterEdit).subscribe({
      next: () => {
        this.loadPermittedData();
        this.notify('success', `Saved ${m.referenceNumber}.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to save matter.')),
    });
  }

  submitNewMilestone(): void {
    const m = this.selectedPortalMatter();
    if (!m || !this.newMilestone.title.trim()) return;
    this.adminApi.addPortalMilestone(m.id, this.newMilestone).subscribe({
      next: () => {
        this.newMilestone = { title: '', description: '', isCompleted: false, isClientVisible: true };
        this.selectPortalMatter(m.id);
        this.notify('success', 'Milestone added.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to add milestone.')),
    });
  }

  deleteMilestone(id: number): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.deletePortalMilestone(id).subscribe({
      next: () => this.selectPortalMatter(m.id),
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete milestone.')),
    });
  }

  updateFicaStatus(ficaId: number, status: string, notes: string): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.updatePortalFica(ficaId, status, notes).subscribe({
      next: () => {
        this.selectPortalMatter(m.id);
        this.notify('success', `FICA item updated to ${status}.`);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to update FICA item.')),
    });
  }

  onPortalDocSelected(event: Event): void {
    const m = this.selectedPortalMatter();
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!m || !file) return;
    this.adminApi.uploadPortalDocument(m.id, file, this.newDocCategory, this.newDocFolder, this.newDocVisible).subscribe({
      next: () => {
        input.value = '';
        this.selectPortalMatter(m.id);
        this.notify('success', 'Document scanned, encrypted (AES-256-GCM), and uploaded.');
      },
      error: (err) => {
        input.value = '';
        this.notify('error', this.extractError(err, 'Failed to upload document.'));
      },
    });
  }

  openShareForm(docId: number): void {
    this.shareTargetDocId.set(this.shareTargetDocId() === docId ? null : docId);
    this.shareForm = { recipientLabel: '', password: '', expiresInHours: 72, maxDownloads: 5 };
  }

  submitShareLink(docId: number): void {
    const m = this.selectedPortalMatter();
    if (!m || !this.shareForm.password || this.shareForm.password.length < 8) {
      this.notify('error', 'Enter a share password of at least 8 characters.');
      return;
    }
    this.adminApi.createPortalShareLink(docId, this.shareForm).subscribe({
      next: (res) => {
        this.createdShareLink.set({ shareUrl: res.shareUrl, recipientLabel: this.shareForm.recipientLabel || 'External Recipient', expiresAtUtc: res.expiresAtUtc });
        this.shareTargetDocId.set(null);
        this.selectPortalMatter(m.id);
        this.copyMediaLink(res.shareUrl);
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to create share link.')),
    });
  }

  revokeShareLink(linkId: number): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.revokePortalShareLink(linkId).subscribe({
      next: () => {
        this.selectPortalMatter(m.id);
        this.notify('success', 'External share link revoked.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to revoke link.')),
    });
  }

  pdfDocuments(m: AdminPortalMatterDetail) {
    return m.documents.filter((d) => d.originalFileName.toLowerCase().endsWith('.pdf'));
  }

  toggleDocVis(docId: number, isClientVisible: boolean): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.togglePortalDocumentVisibility(docId, isClientVisible).subscribe({
      next: () => {
        this.selectPortalMatter(m.id);
        this.notify('success', isClientVisible ? 'Document shared with client.' : 'Document marked internal only.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to update visibility.')),
    });
  }

  downloadPortalDoc(docId: number, fileName: string): void {
    this.adminApi.downloadPortalDocument(docId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
      error: () => this.notify('error', 'Failed to decrypt/download document.'),
    });
  }

  deletePortalDoc(docId: number): void {
    const m = this.selectedPortalMatter();
    if (!m || !confirm('Permanently delete this encrypted document?')) return;
    this.adminApi.deletePortalDocument(docId).subscribe({
      next: () => {
        this.selectPortalMatter(m.id);
        this.notify('success', 'Encrypted document deleted.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete document.')),
    });
  }

  submitNewSignature(): void {
    const m = this.selectedPortalMatter();
    if (!m || !this.newSig.title.trim()) return;
    if (!this.newSig.sourceDocumentId) {
      this.notify('error', 'Upload and select a PDF document from the vault to send for e-signature.');
      return;
    }
    this.adminApi.addPortalSignature(m.id, this.newSig.title, this.newSig.sourceDocumentId).subscribe({
      next: () => {
        this.newSig = { title: '', sourceDocumentId: this.newSig.sourceDocumentId };
        this.selectPortalMatter(m.id);
        this.notify('success', 'Native e-signature request sent to client portal.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to create signature request.')),
    });
  }

  setSignatureStatus(sigId: number, status: string): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.updatePortalSignature(sigId, status).subscribe({
      next: () => this.selectPortalMatter(m.id),
      error: (err) => this.notify('error', this.extractError(err, 'Failed to update signature.')),
    });
  }

  submitAttorneyMessage(): void {
    const m = this.selectedPortalMatter();
    if (!m || !this.newAttorneyMsg.trim()) return;
    this.adminApi.sendPortalMessage(m.id, this.newAttorneyMsg).subscribe({
      next: () => {
        this.newAttorneyMsg = '';
        this.selectPortalMatter(m.id);
        this.notify('success', 'Reply sent to client.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to send message.')),
    });
  }

  submitLedgerEntry(): void {
    const m = this.selectedPortalMatter();
    if (!m || !this.newLedger.description.trim() || this.newLedger.amountZar <= 0) return;
    this.adminApi.addPortalLedgerEntry(m.id, this.newLedger).subscribe({
      next: () => {
        this.newLedger = { entryType: 'RetainerDeposit', description: '', amountZar: 0, reference: '' };
        this.selectPortalMatter(m.id);
        this.notify('success', 'Ledger entry added.');
      },
      error: (err) => this.notify('error', this.extractError(err, 'Failed to add ledger entry.')),
    });
  }

  deleteLedgerEntry(entryId: number): void {
    const m = this.selectedPortalMatter();
    if (!m) return;
    this.adminApi.deletePortalLedgerEntry(entryId).subscribe({
      next: () => this.selectPortalMatter(m.id),
      error: (err) => this.notify('error', this.extractError(err, 'Failed to delete entry.')),
    });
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
