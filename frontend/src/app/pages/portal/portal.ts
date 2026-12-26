import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  PortalApiService,
  PortalConfig,
  PortalDashboardResponse,
  PortalDocument,
  PortalFicaItem,
  PortalMatterDetail,
} from '../../services/portal-api.service';
import { SeoService } from '../../services/seo.service';
import { ThemeService } from '../../services/theme.service';

type MatterTab = 'overview' | 'fica' | 'vault' | 'signatures' | 'messages' | 'billing';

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
              @if (client.nextcloudFolderUrl) {
                <a
                  [href]="client.nextcloudFolderUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="pt-btn pt-btn-outline pt-btn-sm"
                >
                  Document Vault &#8599;
                </a>
              }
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
              Track your legal matters, complete FICA onboarding, sign engagement documents, and exchange encrypted files directly with your attorney.
            </p>

            <div class="pt-trust-row">
              <span>AES-256-GCM Vault</span>
              <span>POPIA &amp; UK GDPR</span>
              <span>SHA-256 Verified</span>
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
              <button type="submit" class="pt-btn pt-btn-primary pt-btn-full" [disabled]="busy()">
                {{ busy() ? 'Signing in…' : 'Sign In Securely' }}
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
          @if (dashboard(); as dash) {
            <section class="pt-kpi-grid">
              <div class="pt-kpi-card">
                <span class="pt-kpi-label">Active Matters</span>
                <strong class="pt-kpi-val">{{ dash.summary.activeMatters }}</strong>
              </div>
              <div class="pt-kpi-card" [class.pt-kpi-accent]="dash.summary.pendingFica > 0">
                <span class="pt-kpi-label">FICA Actions</span>
                <strong class="pt-kpi-val">{{ dash.summary.pendingFica }}</strong>
              </div>
              <div class="pt-kpi-card" [class.pt-kpi-accent]="dash.summary.pendingSignatures > 0">
                <span class="pt-kpi-label">Awaiting Signature</span>
                <strong class="pt-kpi-val">{{ dash.summary.pendingSignatures }}</strong>
              </div>
              <div class="pt-kpi-card">
                <span class="pt-kpi-label">Encrypted Files</span>
                <strong class="pt-kpi-val">{{ dash.summary.totalDocuments }}</strong>
              </div>
            </section>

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
                        FICA ({{ pendingFicaCount(matter) }})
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
                      <div class="pt-two-col">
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

                        <div class="pt-card pt-counsel-card">
                          <span class="pt-eyebrow">Direct Attorney</span>
                          <h3>{{ matter.leadAttorney }}</h3>
                          <p class="pt-muted">De Rose Attorneys Inc.</p>
                          <div class="pt-counsel-links">
                            <a href="tel:+27813277331" class="pt-btn pt-btn-outline pt-btn-full">Call 081 327 7331</a>
                            <button type="button" class="pt-btn pt-btn-primary pt-btn-full" (click)="matterTab.set('messages')">
                              Send Secure Message
                            </button>
                          </div>
                          <div class="pt-sec-note">
                            <strong>Security Guarantee</strong>
                            <p>Every file stored in this matter is encrypted at rest using AES-256-GCM and verified with SHA-256 integrity checks. Access is logged.</p>
                          </div>
                        </div>
                      </div>
                    }

                    <!-- FICA -->
                    @if (matterTab() === 'fica') {
                      <div class="pt-card">
                        <h3>FICA &amp; Onboarding Checklist</h3>
                        <p class="pt-muted">
                          South African law firms are required under the Financial Intelligence Centre Act (FICA) to verify client identity before acting. Upload documents directly into your encrypted vault below.
                        </p>
                        <div class="pt-fica-list">
                          @for (item of matter.ficaItems; track item.id) {
                            <div class="pt-fica-row">
                              <div>
                                <strong>{{ item.requirementName }}</strong>
                                <div class="pt-fica-meta">
                                  <span class="pt-pill" [class.pt-pill-ok]="item.status === 'Verified'" [class.pt-pill-warn]="item.status === 'ActionRequired'">
                                    {{ item.status }}
                                  </span>
                                  @if (item.notes) {
                                    <span class="pt-muted">{{ item.notes }}</span>
                                  }
                                </div>
                              </div>
                              @if (item.status !== 'Verified') {
                                <label class="pt-btn pt-btn-outline pt-btn-sm pt-file-btn">
                                  {{ uploading() ? 'Encrypting…' : 'Upload Encrypted Copy' }}
                                  <input
                                    type="file"
                                    accept=".pdf,.docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.webp,.txt"
                                    hidden
                                    [disabled]="uploading()"
                                    (change)="onUploadFile($event, matter.id, 'FICA', item)"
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
                            <p class="pt-muted">All files are encrypted with AES-256-GCM at rest and checked via SHA-256 on download.</p>
                          </div>
                          <label class="pt-btn pt-btn-primary pt-btn-sm pt-file-btn">
                            {{ uploading() ? 'Encrypting…' : '+ Upload Encrypted File' }}
                            <input
                              type="file"
                              accept=".pdf,.docx,.doc,.xlsx,.xls,.jpg,.jpeg,.png,.webp,.txt"
                              hidden
                              [disabled]="uploading()"
                              (change)="onUploadFile($event, matter.id, 'Client Upload')"
                            />
                          </label>
                        </div>

                        @if (matter.documents.length === 0) {
                          <p class="pt-muted">No documents uploaded to this matter yet.</p>
                        } @else {
                          <div class="pt-table-wrap">
                            <table class="pt-table">
                              <thead>
                                <tr>
                                  <th>File Name</th>
                                  <th>Category</th>
                                  <th>Uploaded By</th>
                                  <th>Size</th>
                                  <th>Date</th>
                                  <th>Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                @for (doc of matter.documents; track doc.id) {
                                  <tr>
                                    <td>
                                      <strong>{{ doc.originalFileName }}</strong>
                                      <div class="pt-hash" [title]="doc.sha256Hash">AES-256 &middot; SHA-256: {{ doc.sha256Hash.slice(0, 12) }}&hellip;</div>
                                    </td>
                                    <td><span class="pt-pill">{{ doc.category }}</span></td>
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

                    <!-- E-SIGNATURES -->
                    @if (matterTab() === 'signatures') {
                      <div class="pt-card">
                        <h3>Electronic Signature Requests</h3>
                        <p class="pt-muted">
                          Mandates, fee agreements, and legal instruments powered by self-hosted DocuSeal with tamper-evident audit trails.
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
                                    <span class="pt-muted">{{ sig.externalProvider }} &middot; Requested {{ sig.requestedAt | date: 'mediumDate' }}</span>
                                    @if (sig.signedAt) {
                                      <span class="pt-muted">&middot; Signed {{ sig.signedAt | date: 'mediumDate' }}</span>
                                    }
                                  </div>
                                </div>
                                @if (sig.signingUrl && sig.status !== 'Signed') {
                                  <a
                                    [href]="sig.signingUrl"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="pt-btn pt-btn-primary pt-btn-sm"
                                  >
                                    Review &amp; Sign &#8599;
                                  </a>
                                }
                              </div>
                            }
                          </div>
                        }
                      </div>
                    }

                    <!-- MESSAGES -->
                    @if (matterTab() === 'messages') {
                      <div class="pt-card">
                        <h3>Secure Matter Messages</h3>
                        <p class="pt-muted">Keep confidential case discussions inside your encrypted portal instead of unencrypted email.</p>

                        <div class="pt-msg-thread">
                          @if (matter.messages.length === 0) {
                            <p class="pt-muted">No messages yet. Start a secure conversation with {{ matter.leadAttorney }} below.</p>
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
    </div>
  `,
  styles: `
    .pt-shell {
      min-height: 100vh;
      background: var(--bg-paper);
      color: var(--text-primary);
    }

    .pt-topbar {
      border-bottom: 1px solid var(--border-hairline);
      background: var(--bg-header);
      position: sticky;
      top: 0;
      z-index: 40;
      backdrop-filter: blur(12px);
    }

    .pt-topbar-inner {
      max-width: 1280px;
      margin: 0 auto;
      padding: 14px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .pt-brand {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      text-decoration: none;
    }

    .pt-logo {
      height: 36px;
      width: auto;
      object-fit: contain;
    }

    .pt-brand-tag {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--accent-brass);
      padding-left: 12px;
      border-left: 1px solid var(--border-hairline);
    }

    .pt-env-badge {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.12em;
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--accent-brass);
      color: #0b0c0e;
    }

    .pt-topbar-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .pt-client-pill {
      font-size: 13px;
      color: var(--text-secondary);
    }

    .pt-toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 100;
      padding: 12px 18px;
      background: var(--bg-ink);
      color: var(--text-on-dark);
      border: 1px solid var(--accent-brass);
      border-radius: 4px;
      font-size: 13.5px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
    }

    .pt-toast-err {
      border-color: #c94a4a;
      background: #2a1111;
    }

    .pt-auth-wrap {
      min-height: calc(100vh - 70px);
      display: grid;
      place-items: center;
      padding: 32px 20px;
    }

    .pt-auth-card {
      width: 100%;
      max-width: 480px;
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      padding: clamp(28px, 4vw, 44px);
      border-radius: 4px;
    }

    .pt-auth-card h1 {
      font-family: var(--font-serif);
      font-size: clamp(28px, 4vw, 36px);
      font-weight: 500;
      margin: 10px 0 12px;
      line-height: 1.15;
    }

    .pt-eyebrow {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--accent-brass);
    }

    .pt-muted {
      color: var(--text-muted);
      font-size: 14px;
      line-height: 1.6;
      margin: 0;
    }

    .pt-trust-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 18px 0 22px;
    }

    .pt-trust-row span {
      font-size: 11px;
      font-weight: 600;
      padding: 4px 10px;
      border: 1px solid var(--border-hairline);
      border-radius: 999px;
      color: var(--text-secondary);
    }

    .pt-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .pt-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
    }

    .pt-field input,
    .pt-msg-form textarea {
      width: 100%;
      padding: 11px 12px;
      background: var(--bg-paper);
      color: var(--text-primary);
      border: 1px solid var(--border-hairline);
      border-radius: 4px;
      font-family: inherit;
      font-size: 14px;
    }

    .pt-auth-note {
      margin: 22px 0 0;
      font-size: 13px;
      color: var(--text-muted);
      text-align: center;
    }

    .pt-auth-note a {
      color: var(--accent-brass);
    }

    .pt-main {
      max-width: 1280px;
      margin: 0 auto;
      padding: 28px 24px 64px;
    }

    .pt-kpi-grid,
    .pt-billing-kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 14px;
      margin-bottom: 22px;
    }

    .pt-kpi-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      padding: 18px 20px;
      border-radius: 4px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .pt-kpi-accent {
      border-color: var(--accent-brass);
    }

    .pt-kpi-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .pt-kpi-val {
      font-family: var(--font-serif);
      font-size: 28px;
      font-weight: 500;
      color: var(--text-primary);
    }

    .pt-workspace {
      display: grid;
      grid-template-columns: 300px minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }

    .pt-matter-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .pt-list-heading {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      padding: 0 4px;
    }

    .pt-matter-item {
      text-align: left;
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      border-radius: 4px;
      padding: 14px 16px;
      color: var(--text-primary);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-family: inherit;
    }

    .pt-matter-item.active {
      border-color: var(--accent-brass);
      box-shadow: inset 3px 0 0 var(--accent-brass);
    }

    .pt-ref {
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--accent-brass);
    }

    .pt-matter-item-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: var(--text-muted);
    }

    .pt-progress-sm,
    .pt-progress-lg {
      width: 100%;
      background: var(--bg-stone);
      border-radius: 999px;
      overflow: hidden;
    }

    .pt-progress-sm { height: 4px; }
    .pt-progress-lg { height: 8px; margin-bottom: 14px; }

    .pt-progress-sm > div,
    .pt-progress-lg > div {
      height: 100%;
      background: var(--accent-brass);
    }

    .pt-detail {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .pt-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      border-radius: 4px;
      padding: 22px 24px;
    }

    .pt-card h2,
    .pt-card h3 {
      font-family: var(--font-serif);
      font-weight: 500;
      margin: 4px 0 10px;
      color: var(--text-primary);
    }

    .pt-detail-head-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }

    .pt-progress-row {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      margin-bottom: 6px;
    }

    .pt-next-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 12px 14px;
      background: var(--bg-paper);
      border: 1px solid var(--border-hairline);
      border-radius: 4px;
      font-size: 13.5px;
    }

    .pt-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      border-bottom: 1px solid var(--border-hairline);
      padding-bottom: 8px;
    }

    .pt-tabs button {
      background: transparent;
      border: 1px solid transparent;
      color: var(--text-secondary);
      padding: 8px 14px;
      border-radius: 4px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    .pt-tabs button.active {
      background: var(--bg-surface);
      border-color: var(--accent-brass);
      color: var(--text-primary);
    }

    .pt-two-col {
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(240px, 0.9fr);
      gap: 16px;
      align-items: start;
    }

    .pt-body {
      line-height: 1.7;
      color: var(--text-secondary);
      margin: 0;
    }

    .pt-timeline {
      list-style: none;
      margin: 14px 0 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .pt-timeline li {
      display: flex;
      gap: 14px;
      align-items: flex-start;
    }

    .pt-tl-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      border: 2px solid var(--accent-brass);
      margin-top: 5px;
      flex-shrink: 0;
    }

    .pt-timeline li.done .pt-tl-dot {
      background: var(--accent-brass);
    }

    .pt-tl-body {
      flex: 1;
    }

    .pt-tl-head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .pt-tl-body p {
      margin: 4px 0 0;
      font-size: 13.5px;
      color: var(--text-secondary);
    }

    .pt-counsel-links {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin: 16px 0;
    }

    .pt-sec-note {
      padding: 12px 14px;
      border-left: 2px solid var(--accent-brass);
      background: var(--bg-paper);
      font-size: 12.5px;
    }

    .pt-sec-note p {
      margin: 4px 0 0;
      color: var(--text-muted);
    }

    .pt-fica-list,
    .pt-sig-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 16px;
    }

    .pt-fica-row,
    .pt-sig-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
      padding: 14px 16px;
      border: 1px solid var(--border-hairline);
      border-radius: 4px;
      background: var(--bg-paper);
    }

    .pt-fica-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 6px;
      font-size: 12.5px;
    }

    .pt-card-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }

    .pt-table-wrap {
      overflow-x: auto;
    }

    .pt-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
    }

    .pt-table th,
    .pt-table td {
      text-align: left;
      padding: 10px 12px;
      border-bottom: 1px solid var(--border-hairline);
    }

    .pt-table th {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--text-muted);
    }

    .pt-hash {
      font-family: monospace;
      font-size: 11px;
      color: var(--text-muted);
      margin-top: 2px;
    }

    .pt-pill {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid var(--border-hairline);
      color: var(--text-secondary);
      white-space: nowrap;
    }

    .pt-pill-lg {
      border-color: var(--accent-brass);
      color: var(--accent-brass);
    }

    .pt-pill-ok {
      border-color: #2e8b57;
      color: #2e8b57;
    }

    .pt-pill-warn {
      border-color: #c94a4a;
      color: #c94a4a;
    }

    .pt-msg-thread {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin: 16px 0;
      max-height: 360px;
      overflow-y: auto;
    }

    .pt-msg {
      padding: 12px 14px;
      border: 1px solid var(--border-hairline);
      border-radius: 4px;
      background: var(--bg-paper);
    }

    .pt-msg-client {
      border-left: 3px solid var(--accent-brass);
    }

    .pt-msg-head {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: var(--text-muted);
      margin-bottom: 6px;
    }

    .pt-msg p {
      margin: 0;
      white-space: pre-wrap;
      line-height: 1.55;
    }

    .pt-msg-form {
      display: flex;
      flex-direction: column;
      gap: 10px;
      align-items: flex-end;
    }

    .pt-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 10px 18px;
      border-radius: 4px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      border: 1px solid transparent;
    }

    .pt-btn-sm {
      padding: 7px 12px;
      font-size: 12.5px;
    }

    .pt-btn-full {
      width: 100%;
    }

    .pt-btn-primary {
      background: var(--btn-primary-bg);
      color: var(--btn-primary-text);
    }

    .pt-btn-primary:hover:not(:disabled) {
      background: var(--btn-primary-hover-bg);
      color: var(--btn-primary-hover-text);
    }

    .pt-btn-outline {
      background: transparent;
      border-color: var(--border-hairline);
      color: var(--text-primary);
    }

    .pt-btn-outline:hover {
      border-color: var(--accent-brass);
      color: var(--accent-brass);
    }

    .pt-file-btn {
      cursor: pointer;
    }

    @media (max-width: 900px) {
      .pt-workspace,
      .pt-two-col {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PortalComponent implements OnInit {
  readonly portalApi = inject(PortalApiService);
  readonly themeService = inject(ThemeService);
  private readonly seo = inject(SeoService);

  readonly config = signal<PortalConfig>({
    docuSealUrl: 'https://staging-sign.deroseattorneys.co.za',
    nextcloudUrl: 'https://staging-vault.deroseattorneys.co.za',
    isStaging: false,
  });
  readonly dashboard = signal<PortalDashboardResponse | null>(null);
  readonly selectedMatter = signal<PortalMatterDetail | null>(null);
  readonly matterTab = signal<MatterTab>('overview');
  readonly toast = signal<{ type: 'success' | 'error'; text: string } | null>(null);
  readonly busy = signal(false);
  readonly uploading = signal(false);

  loginEmail = '';
  loginPassword = '';
  currentPw = '';
  newPw = '';
  confirmPw = '';
  messageDraft = '';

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
    this.portalApi.login(this.loginEmail, this.loginPassword).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.currentPw = this.loginPassword;
        this.loginPassword = '';
        if (!res.client.mustChangePassword) {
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

  signOut(): void {
    this.portalApi.logout();
    this.dashboard.set(null);
    this.selectedMatter.set(null);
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
      error: () => {
        this.portalApi.logout();
      },
    });
  }

  selectMatter(id: number): void {
    this.portalApi.getMatter(id).subscribe({
      next: (detail) => this.selectedMatter.set(detail),
      error: (err) => this.notify('error', err?.error?.message || 'Could not load matter.'),
    });
  }

  onUploadFile(event: Event, matterId: number, category: string, ficaItem?: PortalFicaItem): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      this.notify('error', 'File must be 15 MB or smaller.');
      input.value = '';
      return;
    }

    this.uploading.set(true);
    this.portalApi.uploadDocument(matterId, file, category, ficaItem?.id).subscribe({
      next: () => {
        this.uploading.set(false);
        input.value = '';
        this.notify('success', 'Document encrypted (AES-256-GCM) and uploaded.');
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
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.originalFileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
      error: () => this.notify('error', 'Failed to decrypt/download document.'),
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
        this.notify('error', err?.error?.message || 'Could not send message.');
      },
    });
  }

  pendingFicaCount(m: PortalMatterDetail): number {
    return m.ficaItems.filter((f) => f.status !== 'Verified').length;
  }

  pendingSigCount(m: PortalMatterDetail): number {
    return m.signatures.filter((s) => s.status === 'Pending' || s.status === 'Viewed').length;
  }

  formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
}
