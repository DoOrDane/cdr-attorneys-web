import { Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  PortalApiService,
  PortalConfig,
  PortalDashboardResponse,
  PortalDocument,
  PortalFicaItem,
  PortalMatterDetail,
  PortalSignature,
} from '../../services/portal-api.service';
import { SeoService } from '../../services/seo.service';
import { ThemeService } from '../../services/theme.service';

type MatterTab = 'overview' | 'fica' | 'vault' | 'signatures' | 'messages' | 'billing';

const VAULT_FOLDERS = [
  'All',
  'FICA',
  'Contracts & Drafts',
  'Court Pleadings',
  'Discovery',
  'Signed Instruments',
  'Correspondence',
  'General',
];

@Component({
  selector: 'app-portal',
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe],
  template: `
    <div class="pt-shell">
      <header class="pt-topbar">
        <div class="pt-topbar-inner">
          <a routerLink="/" class="pt-brand" aria-label="De Rose Attorneys Inc. Home">
            <img
              [src]="themeService.theme() === 'dark' ? '/assets/images/derose-logo-dark.png' : '/assets/images/derose-logo-light.png'"
              alt="De Rose Attorneys Inc."
              class="pt-logo"
            />
            <span class="pt-brand-tag">Private Client Portal</span>
            @if (config().isStaging) {
              <span class="pt-env-badge">STAGING</span>
            }
          </a>

          <div class="pt-topbar-actions">
            @if (portalApi.currentClient(); as client) {
              <div class="pt-client-pill">
                <strong>{{ client.fullName }}</strong>
                @if (client.companyName) {
                  <span>&middot; {{ client.companyName }}</span>
                }
              </div>
              <button
                type="button"
                class="pt-btn pt-btn-outline pt-btn-sm"
                (click)="showSecurityModal.set(!showSecurityModal())"
              >
                {{ client.totpEnabled ? '2FA Active' : 'Enable 2FA' }}
              </button>
              <button type="button" class="pt-btn pt-btn-outline pt-btn-sm" (click)="signOut()">
                Sign Out
              </button>
            } @else {
              <a routerLink="/" class="pt-btn pt-btn-outline pt-btn-sm">&larr; Main Website</a>
            }
          </div>
        </div>
      </header>

      @if (toast(); as t) {
        <div class="pt-toast" [class.pt-toast-err]="t.type === 'error'" role="status" aria-live="polite">
          {{ t.text }}
        </div>
      }

      @if (!portalApi.isAuthenticated()) {
        <main class="pt-auth-wrap">
          <section class="pt-auth-card">
            <span class="pt-eyebrow">Confidential Client Access</span>
            <h1>De Rose Private Client Portal</h1>
            <p class="pt-muted">
              Track your legal matters, complete FICA onboarding, sign engagement documents electronically, and exchange encrypted files directly with your attorney.
            </p>

            <div class="pt-trust-row">
              <span>AES-256-GCM Vault</span>
              <span>ECTA E-Signatures</span>
              <span>Malware Scanned</span>
              <span>TOTP 2FA</span>
            </div>

            <form (ngSubmit)="submitLogin()" class="pt-form">
              <label class="pt-field">
                <span>Email Address</span>
                <input
                  type="email"
                  [(ngModel)]="loginEmail"
                  name="loginEmail"
                  required
                  autocomplete="username"
                  placeholder="you@company.co.za"
                />
              </label>
              <label class="pt-field">
                <span>Password</span>
                <input
                  type="password"
                  [(ngModel)]="loginPassword"
                  name="loginPassword"
                  required
                  autocomplete="current-password"
                  placeholder="Enter your portal password"
                />
              </label>
              @if (requiresTwoFactor()) {
                <label class="pt-field">
                  <span>6-Digit Authenticator Code</span>
                  <input
                    type="text"
                    [(ngModel)]="loginTotp"
                    name="loginTotp"
                    required
                    inputmode="numeric"
                    maxlength="6"
                    placeholder="123456"
                  />
                </label>
              }
              <button type="submit" class="pt-btn pt-btn-primary pt-btn-full" [disabled]="busy()">
                {{ busy() ? 'Signing in…' : (requiresTwoFactor() ? 'Verify Code & Sign In' : 'Sign In Securely') }}
              </button>
            </form>

            <p class="pt-auth-note">
              Need access credentials or a password reset? Contact
              <a href="mailto:info@deroseattorneys.co.za">info&#64;deroseattorneys.co.za</a>
              or call <a href="tel:+27813277331">081 327 7331</a>.
            </p>
          </section>
        </main>
      } @else if (portalApi.currentClient()?.mustChangePassword) {
        <main class="pt-auth-wrap">
          <section class="pt-auth-card">
            <span class="pt-eyebrow">First-Time Security Step</span>
            <h1>Create your private password</h1>
            <p class="pt-muted">
              For your confidentiality, please replace the temporary password issued by De Rose Attorneys with a private password (minimum 10 characters).
            </p>

            <form (ngSubmit)="submitPasswordChange()" class="pt-form">
              <label class="pt-field">
                <span>Temporary / Current Password</span>
                <input type="password" [(ngModel)]="currentPw" name="currentPw" required autocomplete="current-password" />
              </label>
              <label class="pt-field">
                <span>New Private Password (10+ characters)</span>
                <input type="password" [(ngModel)]="newPw" name="newPw" required minlength="10" autocomplete="new-password" />
              </label>
              <label class="pt-field">
                <span>Confirm New Password</span>
                <input type="password" [(ngModel)]="confirmPw" name="confirmPw" required minlength="10" autocomplete="new-password" />
              </label>
              <button type="submit" class="pt-btn pt-btn-primary pt-btn-full" [disabled]="busy()">
                {{ busy() ? 'Saving…' : 'Update Password & Enter Portal' }}
              </button>
            </form>
          </section>
        </main>
      } @else {
        <main class="pt-main">
          @if (showSecurityModal()) {
            <section class="pt-card pt-sec-panel">
              <div class="pt-card-head">
                <div>
                  <span class="pt-eyebrow">Account Security</span>
                  <h3>Two-Factor Authentication (TOTP)</h3>
                  <p class="pt-muted">Protect your confidential matters with Google Authenticator, Microsoft Authenticator, or Bitwarden.</p>
                </div>
                <button type="button" class="pt-btn pt-btn-outline pt-btn-sm" (click)="showSecurityModal.set(false)">Close</button>
              </div>

              @if (!portalApi.currentClient()?.totpEnabled) {
                @if (!totpSetup()) {
                  <button type="button" class="pt-btn pt-btn-primary pt-btn-sm" (click)="startTotpSetup()">Generate 2FA Secret</button>
                } @else if (totpSetup(); as setup) {
                  <div class="pt-form" style="max-width: 460px;">
                    <p class="pt-muted">Add this key manually into your authenticator app:</p>
                    <code class="pt-secret-code">{{ setup.secret }}</code>
                    <p class="pt-hash" style="word-break: break-all;">{{ setup.otpauthUri }}</p>
                    <label class="pt-field">
                      <span>Enter 6-digit code to confirm</span>
                      <input type="text" [(ngModel)]="totpVerifyCode" name="totpVerifyCode" maxlength="6" inputmode="numeric" placeholder="123456" />
                    </label>
                    <button type="button" class="pt-btn pt-btn-primary pt-btn-sm" (click)="confirmTotpSetup()">Verify &amp; Enable 2FA</button>
                  </div>
                }
              } @else {
                <div class="pt-form" style="max-width: 420px;">
                  <p class="pt-pill pt-pill-ok" style="align-self: flex-start;">2FA Enabled</p>
                  <label class="pt-field"><span>Current Password</span><input type="password" [(ngModel)]="disable2faPw" name="d2pw" /></label>
                  <label class="pt-field"><span>Current 6-Digit Code</span><input type="text" [(ngModel)]="disable2faCode" name="d2code" maxlength="6" /></label>
                  <button type="button" class="pt-btn pt-btn-outline pt-btn-sm" (click)="turnOffTotp()">Disable 2FA</button>
                </div>
              }
            </section>
          }

          @if (dashboard(); as dash) {
            <section class="pt-kpi-grid">
              <div class="pt-kpi-card">
                <span class="pt-kpi-label">Active Matters</span>
                <strong class="pt-kpi-val">{{ dash.summary.activeMatters }}</strong>
              </div>
              <button type="button" class="pt-kpi-card pt-kpi-btn" [class.pt-kpi-accent]="dash.summary.pendingFica > 0" (click)="matterTab.set('fica')">
                <span class="pt-kpi-label">Documents Needed</span>
                <strong class="pt-kpi-val">{{ dash.summary.pendingFica }}</strong>
              </button>
              <button type="button" class="pt-kpi-card pt-kpi-btn" [class.pt-kpi-accent]="dash.summary.pendingSignatures > 0" (click)="matterTab.set('signatures')">
                <span class="pt-kpi-label">Awaiting Signature</span>
                <strong class="pt-kpi-val">{{ dash.summary.pendingSignatures }}</strong>
              </button>
              <button type="button" class="pt-kpi-card pt-kpi-btn" (click)="matterTab.set('vault')">
                <span class="pt-kpi-label">Encrypted Files</span>
                <strong class="pt-kpi-val">{{ dash.summary.totalDocuments }}</strong>
              </button>
            </section>

            <!-- ACTION-FIRST LANDING CHECKLIST -->
            @if (dash.matters.length > 0) {
              @if (dash.actionItems.length > 0) {
                <section class="pt-card pt-action-banner" aria-label="Actions required from you">
                  <div class="pt-card-head" style="margin-bottom: 12px;">
                    <div>
                      <span class="pt-eyebrow">What We Need From You Right Now</span>
                      <h3>{{ dash.actionItems.length }} outstanding {{ dash.actionItems.length === 1 ? 'action' : 'actions' }}</h3>
                      <p class="pt-muted">Complete the items below directly — no hunting through menus.</p>
                    </div>
                  </div>
                  <div class="pt-action-list">
                    @for (ai of dash.actionItems; track ai.kind + '-' + ai.itemId) {
                      <div class="pt-action-row" [class.pt-action-urgent]="ai.status === 'ActionRequired'">
                        <div>
                          <div class="pt-fica-meta" style="margin: 0 0 4px;">
                            <span class="pt-pill" [class.pt-pill-warn]="ai.status === 'ActionRequired'" [class.pt-pill-lg]="ai.kind === 'signature'">
                              {{ ai.kind === 'signature' ? 'E-Signature' : (ai.status === 'ActionRequired' ? 'Re-Upload Needed' : (ai.category || 'Document Request')) }}
                            </span>
                            <span class="pt-muted">{{ ai.matterReference }} &middot; {{ ai.matterTitle }}</span>
                            @if (ai.dueDateUtc) {
                              <span class="pt-muted">&middot; Due {{ ai.dueDateUtc | date: 'mediumDate' }}</span>
                            }
                          </div>
                          <strong>{{ ai.title }}</strong>
                          @if (ai.instructions) {
                            <div class="pt-muted" style="font-size: 12.5px; margin-top: 2px;">{{ ai.instructions }}</div>
                          }
                          @if (ai.notes && ai.notes !== ai.instructions) {
                            <div class="pt-muted" style="font-size: 12px; margin-top: 2px;"><em>Note:</em> {{ ai.notes }}</div>
                          }
                        </div>
                        <div class="pt-topbar-actions">
                          @if (ai.kind === 'fica') {
                            <label class="pt-btn pt-btn-primary pt-btn-sm pt-file-btn">
                              {{ uploading() ? 'Uploading…' : 'Upload Now' }}
                              <input
                                type="file"
                                accept=".pdf,.docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.webp,.txt"
                                hidden
                                [disabled]="uploading()"
                                (change)="onUploadActionItem($event, ai.matterId, ai.itemId)"
                              />
                            </label>
                          } @else {
                            <button type="button" class="pt-btn pt-btn-primary pt-btn-sm" (click)="openSignatureFromAction(ai.matterId, ai.itemId)">
                              Review &amp; Sign &rarr;
                            </button>
                          }
                        </div>
                      </div>
                    }
                  </div>
                </section>
              } @else {
                <section class="pt-card pt-all-clear">
                  <span class="pt-pill pt-pill-ok">All Caught Up</span>
                  <span class="pt-muted">There are no outstanding FICA documents or signatures waiting on you right now.</span>
                </section>
              }
            }

            @if (dash.matters.length === 0) {
              <section class="pt-card">
                <h2>No active matters yet</h2>
                <p class="pt-muted">
                  Your account is active and encrypted. As soon as your attorney opens a matter file for you, it will appear here.
                </p>
              </section>
            } @else {
              <div class="pt-workspace">
                <aside class="pt-matter-list" aria-label="Your legal matters">
                  <span class="pt-list-heading">Your Matters</span>
                  @for (m of dash.matters; track m.id) {
                    <button
                      type="button"
                      class="pt-matter-item"
                      [class.active]="selectedMatter()?.id === m.id"
                      (click)="selectMatter(m.id)"
                    >
                      <span class="pt-ref">{{ m.referenceNumber }}</span>
                      <strong>{{ m.title }}</strong>
                      <div class="pt-matter-item-meta">
                        <span class="pt-pill">{{ m.status }}</span>
                        <span>{{ m.progressPercent }}%</span>
                      </div>
                      <div class="pt-progress-sm">
                        <div [style.width.%]="m.progressPercent"></div>
                      </div>
                    </button>
                  }
                </aside>

                @if (selectedMatter(); as matter) {
                  <section class="pt-detail">
                    <div class="pt-card pt-detail-head">
                      <div class="pt-detail-head-top">
                        <div>
                          <span class="pt-ref">{{ matter.referenceNumber }} &middot; {{ matter.practiceArea }}</span>
                          <h2>{{ matter.title }}</h2>
                        </div>
                        <span class="pt-pill pt-pill-lg">{{ matter.status }}</span>
                      </div>

                      <div class="pt-progress-row">
                        <span>Matter Progress</span>
                        <strong>{{ matter.progressPercent }}%</strong>
                      </div>
                      <div class="pt-progress-lg">
                        <div [style.width.%]="matter.progressPercent"></div>
                      </div>

                      @if (matter.nextMilestoneTitle) {
                        <div class="pt-next-bar">
                          <span class="pt-eyebrow">Next Milestone</span>
                          <strong>{{ matter.nextMilestoneTitle }}</strong>
                          @if (matter.nextMilestoneDate) {
                            <span class="pt-muted">&middot; Target: {{ matter.nextMilestoneDate | date: 'mediumDate' }}</span>
                          }
                        </div>
                      }
                    </div>

                    <nav class="pt-tabs" aria-label="Matter sections">
                      <button type="button" [class.active]="matterTab() === 'overview'" (click)="matterTab.set('overview')">Overview &amp; Timeline</button>
                      <button type="button" [class.active]="matterTab() === 'fica'" (click)="matterTab.set('fica')">
                        Document Requests ({{ pendingFicaCount(matter) }})
                      </button>
                      <button type="button" [class.active]="matterTab() === 'vault'" (click)="matterTab.set('vault')">
                        Encrypted Vault ({{ matter.documents.length }})
                      </button>
                      <button type="button" [class.active]="matterTab() === 'signatures'" (click)="matterTab.set('signatures')">
                        E-Signatures ({{ pendingSigCount(matter) }})
                      </button>
                      <button type="button" [class.active]="matterTab() === 'messages'" (click)="matterTab.set('messages')">
                        Messages ({{ matter.messages.length }})
                      </button>
                      <button type="button" [class.active]="matterTab() === 'billing'" (click)="matterTab.set('billing')">
                        Trust &amp; Billing
                      </button>
                    </nav>

                    <!-- OVERVIEW -->
                    @if (matterTab() === 'overview') {
                      @if (matter.retention?.dataPurgedAtUtc) {
                        <div class="pt-card pt-purged-banner" style="margin-bottom: 16px;">
                          <span class="pt-pill pt-pill-warn">POPIA / UK GDPR Data Purged</span>
                          <p class="pt-muted" style="margin-top: 6px;">
                            Personal records, vault documents, and message history for this resolved matter were permanently erased on
                            {{ matter.retention.dataPurgedAtUtc | date: 'mediumDate' }} in accordance with data-retention compliance.
                          </p>
                        </div>
                      }

                      <div class="pt-two-col">
                        <div class="pt-stack">
                          @if (!matter.retention?.dataPurgedAtUtc) {
                            <div class="pt-card pt-next-steps-card">
                              <div class="pt-card-head" style="margin-bottom: 10px;">
                                <div>
                                  <span class="pt-eyebrow">Your Next Steps on This Matter</span>
                                  <h3>Action Checklist</h3>
                                </div>
                                <span class="pt-pill" [class.pt-pill-ok]="pendingFicaCount(matter) === 0 && pendingSigCount(matter) === 0">
                                  {{ verifiedFicaCount(matter) }} / {{ matter.ficaItems.length }} FICA Verified
                                </span>
                              </div>

                              @if (pendingFicaItems(matter).length === 0 && pendingSignatures(matter).length === 0) {
                                <p class="pt-muted">Everything requested for this matter is complete. Your legal team will notify you if anything else is needed.</p>
                              } @else {
                                <div class="pt-action-list">
                                  @for (sig of pendingSignatures(matter); track sig.id) {
                                    <div class="pt-action-row">
                                      <div>
                                        <span class="pt-pill pt-pill-lg">Signature Needed</span>
                                        <div style="margin-top: 4px;"><strong>{{ sig.title }}</strong></div>
                                      </div>
                                      @if (sig.sourceDocumentId) {
                                        <button type="button" class="pt-btn pt-btn-primary pt-btn-sm" (click)="openSignModal(sig)">Review &amp; Sign</button>
                                      } @else {
                                        <span class="pt-muted">Awaiting PDF</span>
                                      }
                                    </div>
                                  }
                                  @for (item of pendingFicaItems(matter); track item.id) {
                                    <div class="pt-action-row" [class.pt-action-urgent]="item.status === 'ActionRequired'">
                                      <div>
                                        <span class="pt-pill" [class.pt-pill-warn]="item.status === 'ActionRequired'">{{ item.status === 'ActionRequired' ? 'Action Required' : 'FICA Outstanding' }}</span>
                                        <div style="margin-top: 4px;"><strong>{{ item.requirementName }}</strong></div>
                                        @if (item.notes) { <div class="pt-muted" style="font-size: 12.5px;">{{ item.notes }}</div> }
                                      </div>
                                      <label class="pt-btn pt-btn-outline pt-btn-sm pt-file-btn">
                                        {{ uploading() ? 'Uploading…' : 'Upload Encrypted Copy' }}
                                        <input
                                          type="file"
                                          accept=".pdf,.docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.webp,.txt"
                                          hidden
                                          [disabled]="uploading()"
                                          (change)="onUploadFile($event, matter.id, 'FICA', 'FICA', item)"
                                        />
                                      </label>
                                    </div>
                                  }
                                </div>
                              }
                            </div>
                          }

                          <div class="pt-card">
                            <h3>Matter Summary</h3>
                            <p class="pt-body">{{ matter.summary || 'Your attorney will post regular executive updates on this matter here.' }}</p>

                            <h3 style="margin-top: 24px;">Milestone Timeline</h3>
                            @if (matter.milestones.length === 0) {
                              <p class="pt-muted">No milestones published yet.</p>
                            } @else {
                              <ol class="pt-timeline">
                                @for (ms of matter.milestones; track ms.id) {
                                  <li [class.done]="ms.isCompleted">
                                    <div class="pt-tl-dot" aria-hidden="true"></div>
                                    <div class="pt-tl-body">
                                      <div class="pt-tl-head">
                                        <strong>{{ ms.title }}</strong>
                                        <span class="pt-muted">{{ ms.eventDate | date: 'mediumDate' }}</span>
                                      </div>
                                      @if (ms.description) {
                                        <p>{{ ms.description }}</p>
                                      }
                                    </div>
                                  </li>
                                }
                              </ol>
                            }
                          </div>
                        </div>

                        <div class="pt-stack">
                          <div class="pt-card pt-counsel-card">
                            <span class="pt-eyebrow">Your Legal Team</span>
                            <h3>{{ matter.leadAttorney || 'Assigned Legal Team' }}</h3>
                            <p class="pt-muted">De Rose Attorneys Inc.</p>
                            @if (matter.assignedTeam && matter.assignedTeam.length > 0) {
                              <ul class="pt-team-list">
                                @for (tm of matter.assignedTeam; track tm.fullName + tm.matterRole) {
                                  <li>
                                    <strong>{{ tm.fullName }}</strong>
                                    <span class="pt-muted">{{ tm.matterRole }}</span>
                                  </li>
                                }
                              </ul>
                            }
                            <div class="pt-counsel-links">
                              <a href="tel:+27813277331" class="pt-btn pt-btn-outline pt-btn-full">Call 081 327 7331</a>
                              @if (!matter.retention?.dataPurgedAtUtc) {
                                <button type="button" class="pt-btn pt-btn-primary pt-btn-full" (click)="matterTab.set('messages')">
                                  Send Secure Message
                                </button>
                              }
                            </div>
                            <div class="pt-sec-note">
                              <strong>Ethical Wall &amp; Encryption</strong>
                              <p>Only your assigned legal team can view this matter. Files are malware-scanned, encrypted with AES-256-GCM, and verified with SHA-256.</p>
                            </div>
                          </div>

                          @if (matter.retention; as ret) {
                            <div class="pt-card pt-ret-card">
                              <span class="pt-eyebrow">POPIA &amp; UK GDPR Retention</span>
                              @if (ret.dataPurgedAtUtc) {
                                <p class="pt-muted">Records purged on <strong>{{ ret.dataPurgedAtUtc | date: 'mediumDate' }}</strong>.</p>
                              } @else if (ret.retentionExpiresAtUtc) {
                                <p class="pt-muted">Scheduled deletion review: <strong>{{ ret.retentionExpiresAtUtc | date: 'mediumDate' }}</strong> ({{ ret.retentionDays }} days post-settlement).</p>
                              } @else if (ret.resolvedAtUtc) {
                                <p class="pt-muted">Matter resolved {{ ret.resolvedAtUtc | date: 'mediumDate' }}. Retention countdown begins once final billing is settled.</p>
                              } @else {
                                <p class="pt-muted">Active matter. Data is retained for {{ ret.retentionDays }} days after resolution and final settlement, then queued for secure erasure.</p>
                              }
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- DOCUMENT REQUESTS & FICA -->
                    @if (matterTab() === 'fica') {
                      <div class="pt-card">
                        <h3>Requested Documents &amp; FICA Checklist</h3>
                        <p class="pt-muted">
                          Each item below includes exact instructions from your attorney. Uploads are malware-scanned and encrypted with AES-256-GCM before entering your vault.
                        </p>
                        <div class="pt-fica-list">
                          @for (item of matter.ficaItems; track item.id) {
                            <div class="pt-fica-row">
                              <div>
                                <div class="pt-fica-meta" style="margin: 0 0 4px;">
                                  <span class="pt-pill">{{ item.category || 'FICA' }}</span>
                                  <span class="pt-pill" [class.pt-pill-ok]="item.status === 'Verified'" [class.pt-pill-warn]="item.status === 'ActionRequired'">
                                    {{ item.status === 'Submitted' ? 'Submitted — Under Review' : item.status }}
                                  </span>
                                  @if (item.dueDateUtc) {
                                    <span class="pt-muted">Due {{ item.dueDateUtc | date: 'mediumDate' }}</span>
                                  }
                                </div>
                                <strong>{{ item.requirementName }}</strong>
                                @if (item.instructions) {
                                  <div class="pt-muted" style="font-size: 12.5px; margin-top: 3px;">{{ item.instructions }}</div>
                                }
                                @if (item.notes) {
                                  <div class="pt-muted" style="font-size: 12px; margin-top: 3px;"><em>Attorney Note:</em> {{ item.notes }}</div>
                                }
                              </div>
                              @if (item.status !== 'Verified') {
                                <label class="pt-btn pt-btn-outline pt-btn-sm pt-file-btn">
                                  {{ uploading() ? 'Scanning & Encrypting…' : (item.status === 'Submitted' ? 'Replace Upload' : 'Upload Encrypted Copy') }}
                                  <input
                                    type="file"
                                    accept=".pdf,.docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.webp,.txt"
                                    hidden
                                    [disabled]="uploading()"
                                    (change)="onUploadFile($event, matter.id, item.category || 'FICA', item.category === 'FICA' ? 'FICA' : 'Correspondence', item)"
                                  />
                                </label>
                              }
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- ENCRYPTED VAULT -->
                    @if (matterTab() === 'vault') {
                      <div class="pt-card">
                        <div class="pt-card-head">
                          <div>
                            <h3>Encrypted Document Vault</h3>
                            <p class="pt-muted">Up to {{ config().maxUploadMb }} MB per file &middot; AES-256-GCM at rest &middot; Malware scanned.</p>
                          </div>
                          <div class="pt-vault-upload-row">
                            <select [(ngModel)]="uploadFolder" name="uploadFolder" class="pt-select">
                              @for (f of uploadableFolders; track f) {
                                <option [value]="f">{{ f }}</option>
                              }
                            </select>
                            <label class="pt-btn pt-btn-primary pt-btn-sm pt-file-btn">
                              {{ uploading() ? 'Scanning…' : '+ Upload File' }}
                              <input
                                type="file"
                                accept=".pdf,.docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.webp,.txt"
                                hidden
                                [disabled]="uploading()"
                                (change)="onUploadFile($event, matter.id, 'Client Upload', uploadFolder)"
                              />
                            </label>
                          </div>
                        </div>

                        <div class="pt-folder-bar">
                          @for (f of vaultFolders; track f) {
                            <button
                              type="button"
                              class="pt-folder-pill"
                              [class.active]="selectedFolder() === f"
                              (click)="selectedFolder.set(f)"
                            >
                              {{ f }}
                            </button>
                          }
                        </div>

                        @if (filteredDocuments().length === 0) {
                          <p class="pt-muted">No documents in this folder yet.</p>
                        } @else {
                          <div class="pt-table-wrap">
                            <table class="pt-table">
                              <thead>
                                <tr>
                                  <th>File Name</th>
                                  <th>Folder</th>
                                  <th>Uploaded By</th>
                                  <th>Size</th>
                                  <th>Date</th>
                                  <th>Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                @for (doc of filteredDocuments(); track doc.id) {
                                  <tr>
                                    <td>
                                      <strong>{{ doc.originalFileName }}</strong>
                                      <div class="pt-hash" [title]="doc.sha256Hash">AES-256 &middot; SHA-256: {{ doc.sha256Hash.slice(0, 12) }}&hellip;</div>
                                    </td>
                                    <td><span class="pt-pill">{{ doc.folder || 'General' }}</span></td>
                                    <td>{{ doc.uploadedByName }} ({{ doc.uploadedByRole }})</td>
                                    <td>{{ formatSize(doc.sizeBytes) }}</td>
                                    <td>{{ doc.uploadedAt | date: 'mediumDate' }}</td>
                                    <td>
                                      <button type="button" class="pt-btn pt-btn-outline pt-btn-sm" (click)="downloadDoc(doc)">
                                        Download
                                      </button>
                                    </td>
                                  </tr>
                                }
                              </tbody>
                            </table>
                          </div>
                        }
                      </div>
                    }

                    <!-- E-SIGNATURES (NATIVE) -->
                    @if (matterTab() === 'signatures') {
                      <div class="pt-card">
                        <h3>Electronic Signatures</h3>
                        <p class="pt-muted">
                          Review and execute mandates, fee agreements, and legal instruments right here — sealed with an HMAC-SHA256 ECTA (Act 25 of 2002) audit certificate.
                        </p>
                        @if (matter.signatures.length === 0) {
                          <p class="pt-muted">No signature requests pending for this matter.</p>
                        } @else {
                          <div class="pt-sig-list">
                            @for (sig of matter.signatures; track sig.id) {
                              <div class="pt-sig-row">
                                <div>
                                  <strong>{{ sig.title }}</strong>
                                  <div class="pt-fica-meta">
                                    <span class="pt-pill" [class.pt-pill-ok]="sig.status === 'Signed'">{{ sig.status }}</span>
                                    <span class="pt-muted">{{ sig.externalProvider }}</span>
                                    @if (sig.verificationCode) {
                                      <code>{{ sig.verificationCode }}</code>
                                    }
                                    @if (sig.signedAt) {
                                      <span class="pt-muted">&middot; Signed {{ sig.signedAt | date: 'mediumDate' }}</span>
                                    }
                                  </div>
                                </div>
                                <div class="pt-topbar-actions">
                                  @if (sig.status !== 'Signed' && sig.sourceDocumentId) {
                                    <button type="button" class="pt-btn pt-btn-primary pt-btn-sm" (click)="openSignModal(sig)">
                                      Review &amp; Sign
                                    </button>
                                  }
                                  @if (sig.status === 'Signed' && sig.signedDocumentId) {
                                    <button type="button" class="pt-btn pt-btn-outline pt-btn-sm" (click)="downloadSignedDoc(sig)">
                                      Download Signed PDF
                                    </button>
                                  }
                                </div>
                              </div>
                            }
                          </div>
                        }
                      </div>
                    }

                    <!-- MESSAGES (CLIENT ALWAYS ENABLED) -->
                    @if (matterTab() === 'messages') {
                      <div class="pt-card">
                        <div class="pt-card-head" style="margin-bottom: 10px;">
                          <div>
                            <h3>Secure Matter Messages</h3>
                            <p class="pt-muted">Message your legal team directly inside the encrypted Groundwork portal instead of unencrypted email.</p>
                          </div>
                          <span class="pt-pill pt-pill-ok">Encrypted</span>
                        </div>

                        @if (matter.retention?.dataPurgedAtUtc) {
                          <p class="pt-muted">Message history was erased in accordance with POPIA/UK GDPR data retention.</p>
                        } @else {
                          <div class="pt-msg-thread">
                            @if (matter.messages.length === 0) {
                              <p class="pt-muted">No messages yet. Start a secure conversation with {{ matter.leadAttorney || 'your legal team' }} below.</p>
                            } @else {
                              @for (msg of matter.messages; track msg.id) {
                                <div class="pt-msg" [class.pt-msg-client]="msg.senderRole === 'Client'">
                                  <div class="pt-msg-head">
                                    <strong>{{ msg.senderName }}</strong>
                                    <span>{{ msg.senderRole }} &middot; {{ msg.createdAt | date: 'short' }}</span>
                                  </div>
                                  <p>{{ msg.body }}</p>
                                </div>
                              }
                            }
                          </div>

                          <form (ngSubmit)="submitMessage(matter.id)" class="pt-msg-form">
                            <textarea
                              rows="3"
                              [(ngModel)]="messageDraft"
                              name="messageDraft"
                              placeholder="Write a confidential message to your attorney…"
                              required
                            ></textarea>
                            <button type="submit" class="pt-btn pt-btn-primary" [disabled]="busy() || !messageDraft.trim()">
                              Send Message
                            </button>
                          </form>
                        }
                      </div>
                    }

                    <!-- BILLING -->
                    @if (matterTab() === 'billing') {
                      <div class="pt-billing-kpis">
                        <div class="pt-kpi-card">
                          <span class="pt-kpi-label">Retainer / Payments</span>
                          <strong class="pt-kpi-val">R {{ matter.billingSummary.retainerDepositedZar | number: '1.2-2' }}</strong>
                        </div>
                        <div class="pt-kpi-card">
                          <span class="pt-kpi-label">Fees &amp; Disbursements</span>
                          <strong class="pt-kpi-val">R {{ matter.billingSummary.billedToDateZar | number: '1.2-2' }}</strong>
                        </div>
                        <div class="pt-kpi-card pt-kpi-accent">
                          <span class="pt-kpi-label">Trust Balance</span>
                          <strong class="pt-kpi-val">R {{ matter.billingSummary.trustBalanceZar | number: '1.2-2' }}</strong>
                        </div>
                      </div>

                      <div class="pt-card">
                        <h3>Trust &amp; Fee Ledger</h3>
                        @if (matter.ledgerEntries.length === 0) {
                          <p class="pt-muted">No trust or billing entries recorded for this matter yet.</p>
                        } @else {
                          <div class="pt-table-wrap">
                            <table class="pt-table">
                              <thead>
                                <tr>
                                  <th>Date</th>
                                  <th>Type</th>
                                  <th>Description</th>
                                  <th>Reference</th>
                                  <th>Amount (ZAR)</th>
                                </tr>
                              </thead>
                              <tbody>
                                @for (entry of matter.ledgerEntries; track entry.id) {
                                  <tr>
                                    <td>{{ entry.entryDate | date: 'mediumDate' }}</td>
                                    <td><span class="pt-pill">{{ entry.entryType }}</span></td>
                                    <td>{{ entry.description }}</td>
                                    <td>{{ entry.reference || '—' }}</td>
                                    <td><strong>R {{ entry.amountZar | number: '1.2-2' }}</strong></td>
                                  </tr>
                                }
                              </tbody>
                            </table>
                          </div>
                        }
                      </div>
                    }
                  </section>
                }
              </div>
            }
          } @else {
            <div class="pt-card"><p class="pt-muted">Loading your private portal&hellip;</p></div>
          }
        </main>
      }

      <!-- NATIVE IN-PORTAL E-SIGN MODAL -->
      @if (signingTarget(); as target) {
        <div class="pt-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sign-modal-title">
          <div class="pt-modal">
            <div class="pt-card-head">
              <div>
                <span class="pt-eyebrow">De Rose Native E-Sign &middot; ECTA Act 25 of 2002</span>
                <h2 id="sign-modal-title">{{ target.title }}</h2>
              </div>
              <button type="button" class="pt-btn pt-btn-outline pt-btn-sm" (click)="closeSignModal()">Cancel</button>
            </div>

            @if (pdfPreviewUrl(); as safeUrl) {
              <iframe [src]="safeUrl" class="pt-pdf-frame" title="Document preview for signing"></iframe>
            } @else {
              <div class="pt-pdf-loading">Decrypting document preview&hellip;</div>
            }

            <div class="pt-sign-controls">
              <div class="pt-tabs">
                <button type="button" [class.active]="signMode() === 'draw'" (click)="setSignMode('draw')">Draw Signature</button>
                <button type="button" [class.active]="signMode() === 'type'" (click)="setSignMode('type')">Type Signature</button>
              </div>

              @if (signMode() === 'type') {
                <div class="pt-vault-upload-row">
                  <input
                    type="text"
                    [(ngModel)]="typedSignature"
                    name="typedSignature"
                    placeholder="Type your full legal name"
                    class="pt-select"
                    style="flex: 1;"
                    (ngModelChange)="renderTypedSignature()"
                  />
                </div>
              }

              <canvas
                #sigCanvas
                width="620"
                height="150"
                class="pt-sig-canvas"
                (pointerdown)="startDraw($event)"
                (pointermove)="moveDraw($event)"
                (pointerup)="endDraw()"
                (pointerleave)="endDraw()"
              ></canvas>

              <div class="pt-sign-footer">
                <label class="pt-consent">
                  <input type="checkbox" [(ngModel)]="signConsent" name="signConsent" />
                  <span>
                    I confirm that I am <strong>{{ portalApi.currentClient()?.fullName }}</strong>, have reviewed this document, and consent to execute it electronically under the South African Electronic Communications and Transactions Act, 2002 (Act 25 of 2002).
                  </span>
                </label>
                <div class="pt-topbar-actions">
                  <button type="button" class="pt-btn pt-btn-outline pt-btn-sm" (click)="clearCanvas()">Clear</button>
                  <button type="button" class="pt-btn pt-btn-primary" [disabled]="busy() || !signConsent" (click)="executeSignature()">
                    {{ busy() ? 'Sealing PDF…' : 'Execute & Sign Document' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .pt-shell { min-height: 100vh; background: var(--bg-paper); color: var(--text-primary); }
    .pt-topbar { border-bottom: 1px solid var(--border-hairline); background: var(--bg-header); position: sticky; top: 0; z-index: 40; backdrop-filter: blur(12px); }
    .pt-topbar-inner { max-width: 1280px; margin: 0 auto; padding: 14px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .pt-brand { display: inline-flex; align-items: center; gap: 12px; text-decoration: none; }
    .pt-logo { height: 36px; width: auto; object-fit: contain; }
    .pt-brand-tag { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent-brass); padding-left: 12px; border-left: 1px solid var(--border-hairline); }
    .pt-env-badge { font-size: 10px; font-weight: 700; letter-spacing: 0.12em; padding: 3px 8px; border-radius: 999px; background: var(--accent-brass); color: #0b0c0e; }
    .pt-topbar-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .pt-client-pill { font-size: 13px; color: var(--text-secondary); }
    .pt-toast { position: fixed; bottom: 24px; right: 24px; z-index: 200; padding: 12px 18px; background: var(--bg-ink); color: var(--text-on-dark); border: 1px solid var(--accent-brass); border-radius: 4px; font-size: 13.5px; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35); }
    .pt-toast-err { border-color: #c94a4a; background: #2a1111; }
    .pt-auth-wrap { min-height: calc(100vh - 70px); display: grid; place-items: center; padding: 32px 20px; }
    .pt-auth-card { width: 100%; max-width: 480px; background: var(--bg-surface); border: 1px solid var(--border-hairline); padding: clamp(28px, 4vw, 44px); border-radius: 4px; }
    .pt-auth-card h1 { font-family: var(--font-serif); font-size: clamp(28px, 4vw, 36px); font-weight: 500; margin: 10px 0 12px; line-height: 1.15; }
    .pt-eyebrow { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent-brass); }
    .pt-muted { color: var(--text-muted); font-size: 14px; line-height: 1.6; margin: 0; }
    .pt-trust-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 18px 0 22px; }
    .pt-trust-row span { font-size: 11px; font-weight: 600; padding: 4px 10px; border: 1px solid var(--border-hairline); border-radius: 999px; color: var(--text-secondary); }
    .pt-form { display: flex; flex-direction: column; gap: 14px; }
    .pt-field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; }
    .pt-field input, .pt-msg-form textarea, .pt-select { width: 100%; padding: 10px 12px; background: var(--bg-paper); color: var(--text-primary); border: 1px solid var(--border-hairline); border-radius: 4px; font-family: inherit; font-size: 14px; }
    .pt-select { width: auto; min-width: 150px; }
    .pt-auth-note { margin: 22px 0 0; font-size: 13px; color: var(--text-muted); text-align: center; }
    .pt-auth-note a { color: var(--accent-brass); }
    .pt-main { max-width: 1280px; margin: 0 auto; padding: 28px 24px 64px; }
    .pt-sec-panel { margin-bottom: 20px; border-color: var(--accent-brass); }
    .pt-secret-code { display: inline-block; font-size: 15px; padding: 8px 12px; background: var(--bg-paper); border: 1px solid var(--accent-brass); border-radius: 4px; letter-spacing: 0.08em; }
    .pt-kpi-grid, .pt-billing-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 22px; }
    .pt-kpi-card { background: var(--bg-surface); border: 1px solid var(--border-hairline); padding: 18px 20px; border-radius: 4px; display: flex; flex-direction: column; gap: 6px; text-align: left; font-family: inherit; }
    .pt-kpi-btn { cursor: pointer; }
    .pt-kpi-btn:hover { border-color: var(--accent-brass); }
    .pt-action-banner { margin-bottom: 20px; border-color: var(--accent-brass); }
    .pt-all-clear { margin-bottom: 20px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 20px; }
    .pt-action-list { display: flex; flex-direction: column; gap: 10px; }
    .pt-action-row { display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 14px; border: 1px solid var(--border-hairline); border-radius: 4px; background: var(--bg-paper); }
    .pt-action-urgent { border-color: #c94a4a; }
    .pt-stack { display: flex; flex-direction: column; gap: 16px; }
    .pt-next-steps-card { border-color: var(--accent-brass); }
    .pt-purged-banner { border-color: #c94a4a; }
    .pt-team-list { list-style: none; padding: 0; margin: 12px 0; display: flex; flex-direction: column; gap: 8px; }
    .pt-team-list li { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; border-bottom: 1px solid var(--border-hairline); padding-bottom: 6px; }
    .pt-kpi-accent { border-color: var(--accent-brass); }
    .pt-kpi-label { font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-muted); }
    .pt-kpi-val { font-family: var(--font-serif); font-size: 28px; font-weight: 500; color: var(--text-primary); }
    .pt-workspace { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 20px; align-items: start; }
    .pt-matter-list { display: flex; flex-direction: column; gap: 10px; }
    .pt-list-heading { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--text-muted); padding: 0 4px; }
    .pt-matter-item { text-align: left; background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: 4px; padding: 14px 16px; color: var(--text-primary); cursor: pointer; display: flex; flex-direction: column; gap: 8px; font-family: inherit; }
    .pt-matter-item.active { border-color: var(--accent-brass); box-shadow: inset 3px 0 0 var(--accent-brass); }
    .pt-ref { font-size: 11.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent-brass); }
    .pt-matter-item-meta { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--text-muted); }
    .pt-progress-sm, .pt-progress-lg { width: 100%; background: var(--bg-stone); border-radius: 999px; overflow: hidden; }
    .pt-progress-sm { height: 4px; }
    .pt-progress-lg { height: 8px; margin-bottom: 14px; }
    .pt-progress-sm > div, .pt-progress-lg > div { height: 100%; background: var(--accent-brass); }
    .pt-detail { display: flex; flex-direction: column; gap: 16px; }
    .pt-card { background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: 4px; padding: 22px 24px; }
    .pt-card h2, .pt-card h3 { font-family: var(--font-serif); font-weight: 500; margin: 4px 0 10px; color: var(--text-primary); }
    .pt-detail-head-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
    .pt-progress-row { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px; }
    .pt-next-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 14px; background: var(--bg-paper); border: 1px solid var(--border-hairline); border-radius: 4px; font-size: 13.5px; }
    .pt-tabs { display: flex; flex-wrap: wrap; gap: 6px; border-bottom: 1px solid var(--border-hairline); padding-bottom: 8px; }
    .pt-tabs button { background: var(--bg-surface); border: 1px solid var(--border-hairline); color: var(--text-secondary); padding: 8px 14px; border-radius: 4px; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
    .pt-tabs button.active { border-color: var(--accent-brass); color: var(--accent-brass); }
    .pt-folder-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
    .pt-folder-pill { background: var(--bg-paper); border: 1px solid var(--border-hairline); color: var(--text-secondary); padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; font-family: inherit; }
    .pt-folder-pill.active { border-color: var(--accent-brass); color: var(--accent-brass); }
    .pt-vault-upload-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .pt-two-col { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(240px, 0.9fr); gap: 16px; align-items: start; }
    .pt-body { line-height: 1.7; color: var(--text-secondary); margin: 0; }
    .pt-timeline { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 16px; }
    .pt-timeline li { display: flex; gap: 14px; align-items: flex-start; }
    .pt-tl-dot { width: 11px; height: 11px; border-radius: 50%; border: 2px solid var(--accent-brass); margin-top: 5px; flex-shrink: 0; }
    .pt-timeline li.done .pt-tl-dot { background: var(--accent-brass); }
    .pt-tl-body { flex: 1; }
    .pt-tl-head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .pt-tl-body p { margin: 4px 0 0; font-size: 13.5px; color: var(--text-secondary); }
    .pt-counsel-links { display: flex; flex-direction: column; gap: 10px; margin: 16px 0; }
    .pt-sec-note { padding: 12px 14px; border-left: 2px solid var(--accent-brass); background: var(--bg-paper); font-size: 12.5px; }
    .pt-sec-note p { margin: 4px 0 0; color: var(--text-muted); }
    .pt-fica-list, .pt-sig-list { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }
    .pt-fica-row, .pt-sig-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; padding: 14px 16px; border: 1px solid var(--border-hairline); border-radius: 4px; background: var(--bg-paper); }
    .pt-fica-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 6px; font-size: 12.5px; }
    .pt-card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
    .pt-table-wrap { overflow-x: auto; }
    .pt-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .pt-table th, .pt-table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border-hairline); }
    .pt-table th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--text-muted); }
    .pt-hash { font-family: monospace; font-size: 11px; color: var(--text-muted); margin-top: 2px; }
    .pt-pill { display: inline-block; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--border-hairline); color: var(--text-secondary); white-space: nowrap; }
    .pt-pill-lg { border-color: var(--accent-brass); color: var(--accent-brass); }
    .pt-pill-ok { border-color: #2e8b57; color: #2e8b57; }
    .pt-pill-warn { border-color: #c94a4a; color: #c94a4a; }
    .pt-msg-thread { display: flex; flex-direction: column; gap: 12px; margin: 16px 0; max-height: 360px; overflow-y: auto; }
    .pt-msg { padding: 12px 14px; border: 1px solid var(--border-hairline); border-radius: 4px; background: var(--bg-paper); }
    .pt-msg-client { border-left: 3px solid var(--accent-brass); }
    .pt-msg-head { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-muted); margin-bottom: 6px; }
    .pt-msg p { margin: 0; white-space: pre-wrap; line-height: 1.55; }
    .pt-msg-form { display: flex; flex-direction: column; gap: 10px; align-items: flex-end; }
    .pt-btn { display: inline-flex; align-items: center; justify-content: center; padding: 10px 18px; border-radius: 4px; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
    .pt-btn-sm { padding: 7px 12px; font-size: 12.5px; }
    .pt-btn-full { width: 100%; }
    .pt-btn-primary { background: var(--btn-primary-bg); color: var(--btn-primary-text); }
    .pt-btn-primary:hover:not(:disabled) { background: var(--btn-primary-hover-bg); color: var(--btn-primary-hover-text); }
    .pt-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .pt-btn-outline { background: transparent; border-color: var(--border-hairline); color: var(--text-primary); }
    .pt-btn-outline:hover { border-color: var(--accent-brass); color: var(--accent-brass); }
    .pt-file-btn { cursor: pointer; }
    .pt-modal-backdrop { position: fixed; inset: 0; z-index: 120; background: rgba(0, 0, 0, 0.78); display: grid; place-items: center; padding: 20px; }
    .pt-modal { width: 100%; max-width: 820px; max-height: 92vh; overflow-y: auto; background: var(--bg-surface); border: 1px solid var(--accent-brass); border-radius: 4px; padding: 24px; display: flex; flex-direction: column; gap: 16px; }
    .pt-pdf-frame { width: 100%; height: 320px; border: 1px solid var(--border-hairline); border-radius: 4px; background: #fff; }
    .pt-pdf-loading { height: 180px; display: grid; place-items: center; border: 1px solid var(--border-hairline); border-radius: 4px; color: var(--text-muted); }
    .pt-sign-controls { display: flex; flex-direction: column; gap: 12px; }
    .pt-sig-canvas { width: 100%; height: 150px; background: #FAF9F6; border: 1px dashed var(--accent-brass); border-radius: 4px; cursor: crosshair; touch-action: none; }
    .pt-sign-footer { display: flex; flex-direction: column; gap: 12px; }
    .pt-consent { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; color: var(--text-secondary); cursor: pointer; }
    @media (max-width: 900px) { .pt-workspace, .pt-two-col { grid-template-columns: 1fr; } }
  `,
})
export class PortalComponent implements OnInit {
  @ViewChild('sigCanvas') sigCanvas?: ElementRef<HTMLCanvasElement>;

  readonly portalApi = inject(PortalApiService);
  readonly themeService = inject(ThemeService);
  private readonly seo = inject(SeoService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly vaultFolders = VAULT_FOLDERS;
  readonly uploadableFolders = VAULT_FOLDERS.filter((f) => f !== 'All' && f !== 'Signed Instruments');

  readonly config = signal<PortalConfig>({
    isStaging: false,
    maxUploadMb: 50,
    encryptionAlgorithm: 'AES-256-GCM',
    malwareScanningEnabled: false,
  });
  readonly dashboard = signal<PortalDashboardResponse | null>(null);
  readonly selectedMatter = signal<PortalMatterDetail | null>(null);
  readonly matterTab = signal<MatterTab>('overview');
  readonly selectedFolder = signal('All');
  readonly toast = signal<{ type: 'success' | 'error'; text: string } | null>(null);
  readonly busy = signal(false);
  readonly uploading = signal(false);
  readonly requiresTwoFactor = signal(false);
  readonly showSecurityModal = signal(false);
  readonly totpSetup = signal<{ secret: string; otpauthUri: string } | null>(null);

  // Native E-Sign modal state
  readonly signingTarget = signal<PortalSignature | null>(null);
  readonly pdfPreviewUrl = signal<SafeResourceUrl | null>(null);
  readonly signMode = signal<'draw' | 'type'>('draw');
  private rawPreviewBlobUrl: string | null = null;
  private isDrawing = false;
  private hasInk = false;

  loginEmail = '';
  loginPassword = '';
  loginTotp = '';
  currentPw = '';
  newPw = '';
  confirmPw = '';
  messageDraft = '';
  uploadFolder = 'General';
  totpVerifyCode = '';
  disable2faPw = '';
  disable2faCode = '';
  typedSignature = '';
  signConsent = false;

  readonly filteredDocuments = computed(() => {
    const m = this.selectedMatter();
    if (!m) return [];
    const f = this.selectedFolder();
    if (f === 'All') return m.documents;
    return m.documents.filter((d) => (d.folder || 'General') === f);
  });

  ngOnInit(): void {
    this.seo.update({
      title: 'Client Portal | De Rose Attorneys Inc.',
      description: 'Encrypted private client portal for De Rose Attorneys Inc.',
      path: '/portal',
      robots: 'noindex, nofollow',
    });
    this.portalApi.getConfig().subscribe({ next: (c) => this.config.set(c), error: () => {} });
    if (this.portalApi.token) {
      this.loadDashboard();
    }
  }

  private notify(type: 'success' | 'error', text: string): void {
    this.toast.set({ type, text });
    setTimeout(() => {
      if (this.toast()?.text === text) this.toast.set(null);
    }, 5000);
  }

  submitLogin(): void {
    this.busy.set(true);
    this.portalApi.login(this.loginEmail, this.loginPassword, this.requiresTwoFactor() ? this.loginTotp : undefined).subscribe({
      next: (res) => {
        this.busy.set(false);
        if (res.requiresTwoFactor) {
          this.requiresTwoFactor.set(true);
          this.notify('success', 'Enter the 6-digit code from your authenticator app.');
          return;
        }
        this.currentPw = this.loginPassword;
        this.loginPassword = '';
        this.loginTotp = '';
        this.requiresTwoFactor.set(false);
        if (res.client && !res.client.mustChangePassword) {
          this.loadDashboard();
        }
        this.notify('success', 'Signed in securely.');
      },
      error: (err) => {
        this.busy.set(false);
        this.notify('error', err?.error?.message || 'Sign in failed.');
      },
    });
  }

  submitPasswordChange(): void {
    if (this.newPw !== this.confirmPw) {
      this.notify('error', 'New passwords do not match.');
      return;
    }
    this.busy.set(true);
    this.portalApi.changePassword(this.currentPw, this.newPw).subscribe({
      next: () => {
        this.busy.set(false);
        this.currentPw = '';
        this.newPw = '';
        this.confirmPw = '';
        this.notify('success', 'Password updated. Welcome to your portal.');
        this.loadDashboard();
      },
      error: (err) => {
        this.busy.set(false);
        this.notify('error', err?.error?.message || 'Failed to update password.');
      },
    });
  }

  startTotpSetup(): void {
    this.portalApi.setup2fa().subscribe({
      next: (res) => this.totpSetup.set(res),
      error: (err) => this.notify('error', err?.error?.message || 'Could not start 2FA setup.'),
    });
  }

  confirmTotpSetup(): void {
    this.portalApi.verify2fa(this.totpVerifyCode).subscribe({
      next: (res) => {
        this.totpSetup.set(null);
        this.totpVerifyCode = '';
        this.notify('success', res.message);
      },
      error: (err) => this.notify('error', err?.error?.message || 'Invalid code.'),
    });
  }

  turnOffTotp(): void {
    this.portalApi.disable2fa(this.disable2faPw, this.disable2faCode).subscribe({
      next: (res) => {
        this.disable2faPw = '';
        this.disable2faCode = '';
        this.notify('success', res.message);
      },
      error: (err) => this.notify('error', err?.error?.message || 'Could not disable 2FA.'),
    });
  }

  signOut(): void {
    this.portalApi.logout();
    this.dashboard.set(null);
    this.selectedMatter.set(null);
    this.showSecurityModal.set(false);
    this.closeSignModal();
    this.notify('success', 'Signed out securely.');
  }

  loadDashboard(): void {
    this.portalApi.getDashboard().subscribe({
      next: (res) => {
        this.dashboard.set(res);
        const currentId = this.selectedMatter()?.id;
        if (currentId && res.matters.some((m) => m.id === currentId)) {
          this.selectMatter(currentId);
        } else if (res.matters.length > 0) {
          this.selectMatter(res.matters[0].id);
        }
      },
      error: () => this.portalApi.logout(),
    });
  }

  selectMatter(id: number): void {
    this.portalApi.getMatter(id).subscribe({
      next: (detail) => this.selectedMatter.set(detail),
      error: (err) => this.notify('error', err?.error?.message || 'Could not load matter.'),
    });
  }

  onUploadFile(event: Event, matterId: number, category: string, folder: string, ficaItem?: PortalFicaItem): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > this.config().maxUploadMb * 1024 * 1024) {
      this.notify('error', `File must be ${this.config().maxUploadMb} MB or smaller.`);
      input.value = '';
      return;
    }

    this.uploading.set(true);
    this.portalApi.uploadDocument(matterId, file, category, folder, ficaItem?.id).subscribe({
      next: () => {
        this.uploading.set(false);
        input.value = '';
        this.notify('success', 'File scanned, encrypted (AES-256-GCM), and uploaded.');
        this.loadDashboard();
      },
      error: (err) => {
        this.uploading.set(false);
        input.value = '';
        this.notify('error', err?.error?.message || 'Upload failed.');
      },
    });
  }

  downloadDoc(doc: PortalDocument): void {
    this.portalApi.downloadDocument(doc.id).subscribe({
      next: (blob) => this.triggerBlobDownload(blob, doc.originalFileName),
      error: () => this.notify('error', 'Failed to decrypt/download document.'),
    });
  }

  downloadSignedDoc(sig: PortalSignature): void {
    if (!sig.signedDocumentId) return;
    this.portalApi.downloadDocument(sig.signedDocumentId).subscribe({
      next: (blob) => this.triggerBlobDownload(blob, `${sig.title}-SIGNED.pdf`),
      error: () => this.notify('error', 'Failed to download signed PDF.'),
    });
  }

  private triggerBlobDownload(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---- Native PDF E-Sign Modal ----
  openSignModal(sig: PortalSignature): void {
    this.signingTarget.set(sig);
    this.signConsent = false;
    this.signMode.set('draw');
    this.typedSignature = this.portalApi.currentClient()?.fullName ?? '';
    this.hasInk = false;
    this.pdfPreviewUrl.set(null);

    this.portalApi.getSignatureSourcePdf(sig.id).subscribe({
      next: (blob) => {
        if (this.rawPreviewBlobUrl) URL.revokeObjectURL(this.rawPreviewBlobUrl);
        this.rawPreviewBlobUrl = URL.createObjectURL(blob);
        this.pdfPreviewUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.rawPreviewBlobUrl));
      },
      error: () => this.notify('error', 'Could not load PDF preview.'),
    });
  }

  closeSignModal(): void {
    this.signingTarget.set(null);
    this.pdfPreviewUrl.set(null);
    if (this.rawPreviewBlobUrl) {
      URL.revokeObjectURL(this.rawPreviewBlobUrl);
      this.rawPreviewBlobUrl = null;
    }
  }

  setSignMode(mode: 'draw' | 'type'): void {
    this.signMode.set(mode);
    this.clearCanvas();
    if (mode === 'type') {
      setTimeout(() => this.renderTypedSignature(), 0);
    }
  }

  renderTypedSignature(): void {
    const canvas = this.sigCanvas?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const text = this.typedSignature.trim();
    if (!text) {
      this.hasInk = false;
      return;
    }
    ctx.fillStyle = '#0D0D0D';
    ctx.font = 'italic 46px Georgia, "Newsreader", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    this.hasInk = true;
  }

  startDraw(ev: PointerEvent): void {
    if (this.signMode() !== 'draw') return;
    const canvas = this.sigCanvas?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
    ctx.strokeStyle = '#0D0D0D';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    this.isDrawing = true;
    this.hasInk = true;
  }

  moveDraw(ev: PointerEvent): void {
    if (!this.isDrawing || this.signMode() !== 'draw') return;
    const canvas = this.sigCanvas?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  endDraw(): void {
    this.isDrawing = false;
  }

  clearCanvas(): void {
    const canvas = this.sigCanvas?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.hasInk = false;
  }

  executeSignature(): void {
    const sig = this.signingTarget();
    const canvas = this.sigCanvas?.nativeElement;
    if (!sig || !canvas) return;
    if (!this.hasInk) {
      this.notify('error', 'Please draw or type your signature before executing.');
      return;
    }

    const dataUrl = canvas.toDataURL('image/png');
    this.busy.set(true);
    this.portalApi.signDocument(sig.id, dataUrl, this.signConsent).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.closeSignModal();
        this.loadDashboard();
        this.notify('success', `Document executed & sealed (${res.verificationCode}).`);
      },
      error: (err) => {
        this.busy.set(false);
        this.notify('error', err?.error?.message || 'Failed to execute signature.');
      },
    });
  }

  submitMessage(matterId: number): void {
    const body = this.messageDraft.trim();
    if (!body) return;
    this.busy.set(true);
    this.portalApi.sendMessage(matterId, body).subscribe({
      next: () => {
        this.busy.set(false);
        this.messageDraft = '';
        this.selectMatter(matterId);
        this.notify('success', 'Secure message sent.');
      },
      error: (err) => {
        this.busy.set(false);
        if (err?.status === 404) {
          this.loadDashboard();
          this.notify('error', 'This matter list was out of date and has been refreshed. Please try again.');
          return;
        }
        this.notify('error', err?.error?.message || 'Could not send message.');
      },
    });
  }

  pendingFicaCount(m: PortalMatterDetail): number {
    return m.ficaItems.filter((f) => f.status !== 'Verified' && f.status !== 'Purged').length;
  }

  verifiedFicaCount(m: PortalMatterDetail): number {
    return m.ficaItems.filter((f) => f.status === 'Verified').length;
  }

  pendingFicaItems(m: PortalMatterDetail): PortalFicaItem[] {
    return m.ficaItems.filter((f) => f.status === 'ActionRequired' || f.status === 'Pending');
  }

  pendingSignatures(m: PortalMatterDetail): PortalSignature[] {
    return m.signatures.filter((s) => s.status === 'Pending' || s.status === 'Viewed');
  }

  pendingSigCount(m: PortalMatterDetail): number {
    return this.pendingSignatures(m).length;
  }

  onUploadActionItem(event: Event, matterId: number, ficaItemId: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > this.config().maxUploadMb * 1024 * 1024) {
      this.notify('error', `File must be ${this.config().maxUploadMb} MB or smaller.`);
      input.value = '';
      return;
    }
    this.uploading.set(true);
    this.portalApi.uploadDocument(matterId, file, 'FICA', 'FICA', ficaItemId).subscribe({
      next: () => {
        this.uploading.set(false);
        input.value = '';
        this.notify('success', 'FICA document scanned, encrypted, and uploaded.');
        this.loadDashboard();
      },
      error: (err) => {
        this.uploading.set(false);
        input.value = '';
        this.notify('error', err?.error?.message || 'Upload failed.');
      },
    });
  }

  openSignatureFromAction(matterId: number, sigId: number): void {
    this.matterTab.set('signatures');
    this.portalApi.getMatter(matterId).subscribe({
      next: (detail) => {
        this.selectedMatter.set(detail);
        const sig = detail.signatures.find((s) => s.id === sigId);
        if (sig && sig.sourceDocumentId) {
          this.openSignModal(sig);
        }
      },
      error: (err) => this.notify('error', err?.error?.message || 'Could not load matter.'),
    });
  }

  formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
}
