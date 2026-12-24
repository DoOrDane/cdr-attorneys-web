import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, EnquiryResponse } from '../../services/api.service';
import { SeoService } from '../../services/seo.service';

@Component({
  selector: 'app-contact',
  imports: [FormsModule, DatePipe],
  template: `
    <section class="page-header">
      <div class="container">
        <span class="eyebrow">{{ api.copy('contact.hero.eyebrow', 'Connect') }}</span>
        <h1>{{ api.copy('contact.hero.headline', 'Contact Us') }}</h1>
        <p class="page-sub">
          {{ api.copy('contact.hero.lead', 'Whether you have a quick commercial question or an urgent High Court matter, we’re here to advise.') }}
        </p>
      </div>
    </section>

    <section class="contact-section">
      <div class="container contact-grid">
        <div class="contact-info">
          <span class="eyebrow">{{ api.copy('contact.counsel.eyebrow', 'Direct Counsel') }}</span>
          <h2>{{ api.copy('contact.counsel.headline', 'Let’s discuss your matter.') }}</h2>
          <p class="lead">
            {{ api.copy('contact.counsel.lead', 'De Rose Attorneys Inc. advises local and international clients on South African legal matters. Use the contact form to tell us how to reach you.') }}
          </p>

          <dl class="details-list">
            <div>
              <dt>Office Hours</dt>
              <dd class="hours-value">{{ api.copy('contact.hours', 'Monday – Friday, 08:30 – 17:00\nEvenings & weekends by appointment') }}</dd>
            </div>
          </dl>
        </div>

        <div class="wizard-card">
          @if (submittedEnquiry(); as receipt) {
            <div class="receipt" role="status" aria-live="polite">
              <div class="receipt-icon" aria-hidden="true">&#10003;</div>
              <span class="eyebrow">Details Received</span>
              <h2>Thank you, {{ receipt.fullName }}.</h2>
              <p class="receipt-copy">
                We have logged your <strong>{{ receipt.matterType }}</strong> enquiry
                and will respond via
                @if (receipt.preferredContact === 'phone' && receipt.phone) {
                  telephone at <strong>{{ receipt.phone }}</strong>
                } @else {
                  email at <strong>{{ receipt.email }}</strong>
                }
                within one business day.
              </p>

              <dl class="receipt-meta">
                <div>
                  <dt>Reference</dt>
                  <dd class="ref-code">{{ receipt.referenceNumber }}</dd>
                </div>
                <div>
                  <dt>Submitted</dt>
                  <dd>{{ receipt.createdAt | date: 'medium' }}</dd>
                </div>
              </dl>

              <button type="button" class="btn-secondary" (click)="resetForm()">
                Submit Another Enquiry
              </button>
            </div>
          } @else {
            <div class="wizard-top" data-nosnippet>
              <div class="wizard-step-row">
                <span class="step-label">Step {{ step() }} of 4</span>
                <span class="step-pct">{{ step() * 25 }}%</span>
              </div>
              <div class="progress-track" aria-hidden="true">
                <div class="progress-fill" [style.width.%]="step() * 25"></div>
              </div>
            </div>

            <form (ngSubmit)="onSubmit()" class="wizard-body">
              @if (step() === 1) {
                <div class="step-panel">
                  <label for="wizName" class="step-prompt">How should we address you?</label>
                  <p class="step-hint">Enter your full name or the name of your authorised representative.</p>
                  <input
                    id="wizName"
                    type="text"
                    class="underline-input"
                    [(ngModel)]="fullName"
                    name="fullName"
                    placeholder="Your full name"
                    autocomplete="name"
                    required
                  />
                </div>
              }

              @if (step() === 2) {
                <div class="step-panel">
                  <span class="step-prompt">How would you prefer us to contact you?</span>
                  <p class="step-hint">Choose your preferred channel and enter your details below.</p>

                  <div class="segmented" role="group" aria-label="Preferred contact method">
                    <button
                      type="button"
                      class="seg-btn"
                      [class.active]="preferredContact() === 'email'"
                      (click)="preferredContact.set('email')"
                    >
                      Email
                    </button>
                    <button
                      type="button"
                      class="seg-btn"
                      [class.active]="preferredContact() === 'phone'"
                      (click)="preferredContact.set('phone')"
                    >
                      Phone
                    </button>
                  </div>

                  @if (preferredContact() === 'email') {
                    <label for="wizEmail" class="sr-only">Email address</label>
                    <input
                      id="wizEmail"
                      type="email"
                      class="underline-input"
                      [(ngModel)]="email"
                      name="email"
                      placeholder="your.name@company.co.za"
                      autocomplete="email"
                    />
                  } @else {
                    <label for="wizPhone" class="sr-only">Phone number</label>
                    <input
                      id="wizPhone"
                      type="tel"
                      class="underline-input"
                      [(ngModel)]="phone"
                      name="phone"
                      placeholder="e.g. 081 000 0000"
                      autocomplete="tel"
                    />
                  }
                </div>
              }

              @if (step() === 3) {
                <div class="step-panel">
                  <span class="step-prompt">What is the nature of your matter?</span>
                  <p class="step-hint">Select the area that best fits your enquiry.</p>

                  <div class="matter-grid" role="radiogroup" aria-label="Nature of matter">
                    @for (opt of matterOptions; track opt) {
                      <button
                        type="button"
                        class="matter-pill"
                        [class.selected]="matterType() === opt"
                        (click)="matterType.set(opt)"
                      >
                        {{ opt }}
                      </button>
                    }
                  </div>
                </div>
              }

              @if (step() === 4) {
                <div class="step-panel">
                  <label for="wizMessage" class="step-prompt">How can we help?</label>
                  <p class="step-hint">
                    Share a brief summary of your matter (minimum 10 characters).
                  </p>
                  <textarea
                    id="wizMessage"
                    rows="5"
                    class="underline-input"
                    [(ngModel)]="message"
                    name="message"
                    placeholder="Outline the parties, key dates, or commercial outcome you are seeking..."
                  ></textarea>
                  <div class="char-hint">
                    {{ message.trim().length }} / 10 minimum characters
                  </div>
                </div>
              }

              @if (submitError()) {
                <p class="error-banner" role="alert">{{ submitError() }}</p>
              }

              <div class="wizard-actions">
                @if (step() > 1) {
                  <button type="button" class="btn-secondary" (click)="prevStep()">
                    &larr; Back
                  </button>
                } @else {
                  <span></span>
                }

                @if (step() < 4) {
                  <button
                    type="button"
                    class="btn-primary"
                    [disabled]="!canAdvance()"
                    (click)="nextStep()"
                  >
                    Next &rarr;
                  </button>
                } @else {
                  <button
                    type="submit"
                    class="btn-primary"
                    [disabled]="!canSubmit() || submitting()"
                  >
                    {{ submitting() ? 'Sending Details...' : 'Send Details' }}
                  </button>
                }
              </div>
            </form>
          }
        </div>
      </div>
    </section>
  `,
  styles: `
    .page-header {
      padding: clamp(44px, 5vw, 72px) 0 32px;
      border-bottom: 1px solid var(--accent-brass);
    }

    .page-header h1 {
      font-family: var(--font-serif);
      font-size: clamp(36px, 4.5vw, 54px);
      font-weight: 500;
      letter-spacing: -0.02em;
      margin: 12px 0 10px;
      line-height: 1.08;
    }

    .page-sub {
      font-size: 17px;
      color: var(--text-secondary);
      max-width: 56ch;
      margin: 0;
    }

    .contact-section {
      padding: clamp(48px, 6vw, 84px) 0;
      border-bottom: 1px solid var(--border-hairline);
    }

    .contact-grid {
      display: grid;
      grid-template-columns: 0.9fr 1.1fr;
      gap: clamp(32px, 5vw, 72px);
      align-items: start;
    }

    .contact-info h2 {
      font-family: var(--font-serif);
      font-size: clamp(28px, 3vw, 36px);
      font-weight: 500;
      margin: 12px 0 14px;
    }

    .lead {
      font-size: 16px;
      line-height: 1.7;
      color: var(--text-secondary);
      margin: 0 0 28px;
    }

    .details-list {
      margin: 0 0 28px;
      border-top: 1px solid var(--border-hairline);
    }

    .details-list > div {
      display: grid;
      grid-template-columns: 140px 1fr;
      gap: 16px;
      padding: 16px 0;
      border-bottom: 1px solid var(--border-hairline);
    }

    .details-list dt {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      padding-top: 3px;
    }

    .details-list dd {
      margin: 0;
      font-size: 15px;
      color: var(--text-primary);
    }

    .phone-link {
      font-weight: 600;
      color: var(--accent-brass);
    }

    .hours-value {
      white-space: pre-line;
    }

    .wizard-card {
      background: var(--bg-surface);
      border: 1px solid var(--accent-brass);
      padding: clamp(28px, 4vw, 44px);
      border-radius: var(--radius-sm);
    }

    .wizard-top {
      margin-bottom: 28px;
    }

    .wizard-step-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }

    .step-label {
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--accent-brass);
    }

    .step-pct {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
    }

    .progress-track {
      height: 3px;
      background: var(--border-hairline);
      border-radius: 2px;
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      background: var(--accent-brass);
      transition: width 0.25s ease;
    }

    .step-panel {
      min-height: 180px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .step-prompt {
      font-family: var(--font-serif);
      font-size: 26px;
      font-weight: 500;
      line-height: 1.25;
      color: var(--text-primary);
    }

    .step-hint {
      margin: 0 0 10px;
      font-size: 14px;
      color: var(--text-secondary);
    }

    .underline-input {
      width: 100%;
      padding: 12px 4px;
      border: none;
      border-bottom: 1.5px solid var(--border-hairline);
      background: transparent;
      color: var(--text-primary);
      font-family: var(--font-sans);
      font-size: 16px;
      transition: border-color 0.2s ease;
    }

    .underline-input:focus {
      outline: none;
      border-bottom-color: var(--accent-brass);
    }

    .segmented {
      display: inline-grid;
      grid-template-columns: 1fr 1fr;
      border: 1px solid var(--border-hairline);
      border-radius: var(--radius-sm);
      overflow: hidden;
      max-width: 260px;
      margin-bottom: 8px;
    }

    .seg-btn {
      padding: 10px 18px;
      border: none;
      background: transparent;
      color: var(--text-secondary);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    .seg-btn.active {
      background: var(--btn-primary-bg);
      color: var(--btn-primary-text);
    }

    .matter-grid {
      display: grid;
      gap: 10px;
    }

    .matter-pill {
      text-align: left;
      padding: 12px 16px;
      border: 1px solid var(--border-hairline);
      background: transparent;
      color: var(--text-primary);
      border-radius: var(--radius-sm);
      font-size: 14.5px;
      font-weight: 500;
      cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .matter-pill:hover {
      border-color: var(--accent-brass);
    }

    .matter-pill.selected {
      border-color: var(--accent-brass);
      background: var(--bg-stone);
      font-weight: 700;
    }

    .char-hint {
      font-size: 12px;
      color: var(--text-muted);
    }

    .wizard-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 28px;
      padding-top: 20px;
      border-top: 1px solid var(--border-hairline);
    }

    .error-banner {
      margin: 14px 0 0;
      padding: 12px 14px;
      border-left: 3px solid #b42318;
      background: rgba(180, 35, 24, 0.08);
      color: #b42318;
      font-size: 13.5px;
    }

    .receipt {
      text-align: center;
      padding: 12px 4px;
    }

    .receipt-icon {
      width: 52px;
      height: 52px;
      margin: 0 auto 16px;
      border-radius: 50%;
      border: 2px solid var(--accent-brass);
      color: var(--accent-brass);
      display: grid;
      place-items: center;
      font-size: 22px;
      font-weight: 700;
    }

    .receipt h2 {
      font-family: var(--font-serif);
      font-size: 30px;
      font-weight: 500;
      margin: 10px 0 12px;
    }

    .receipt-copy {
      color: var(--text-secondary);
      font-size: 15.5px;
      line-height: 1.65;
      margin: 0 0 24px;
    }

    .receipt-meta {
      text-align: left;
      margin: 0 0 24px;
      border-top: 1px solid var(--border-hairline);
    }

    .receipt-meta > div {
      display: flex;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid var(--border-hairline);
      font-size: 14px;
    }

    .receipt-meta dt {
      color: var(--text-muted);
    }

    .receipt-meta dd {
      margin: 0;
      font-weight: 600;
    }

    .ref-code {
      color: var(--accent-brass);
      letter-spacing: 0.04em;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      border: 0;
    }

    .map-section {
      padding: clamp(48px, 6vw, 80px) 0;
    }

    .map-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }

    .map-header h2 {
      font-family: var(--font-serif);
      font-size: 28px;
      font-weight: 500;
      margin: 8px 0 0;
    }

    .map-link {
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--accent-brass);
    }

    .map-frame {
      border: 1px solid var(--border-hairline);
      border-radius: var(--radius-sm);
      overflow: hidden;
      height: 360px;
    }

    .map-frame iframe {
      width: 100%;
      height: 100%;
      border: 0;
    }

    @media (max-width: 900px) {
      .contact-grid {
        grid-template-columns: 1fr;
      }

      .details-list > div {
        grid-template-columns: 1fr;
        gap: 4px;
      }
    }
  `,
})
export class ContactComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  readonly matterOptions = [
    'Corporate & Commercial Law',
    'Contract Drafting & Advisory',
    'Commercial Litigation & Dispute Resolution',
    'Debt Collection & Recovery',
    'Labour & Employment Law',
    'Property & Sectional Title Law',
    'Insolvency & Liquidation',
    'General Civil Law',
  ];

  readonly step = signal<1 | 2 | 3 | 4>(1);
  readonly preferredContact = signal<'email' | 'phone'>('email');
  readonly matterType = signal<string>('');

  fullName = '';
  email = '';
  phone = '';
  message = '';

  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submittedEnquiry = signal<EnquiryResponse | null>(null);

  canAdvance(): boolean {
    const s = this.step();
    if (s === 1) return this.fullName.trim().length >= 2;
    if (s === 2) {
      return this.preferredContact() === 'email'
        ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())
        : this.phone.trim().length >= 7;
    }
    if (s === 3) return this.matterType().trim().length > 0;
    return false;
  }

  canSubmit(): boolean {
    return this.message.trim().length >= 10;
  }

  ngOnInit(): void {
    this.seo.update({
      title: 'Contact a South African Commercial Attorney | De Rose Attorneys Inc.',
      description:
        'Arrange a confidential consultation with De Rose Attorneys Inc. advising throughout South Africa and on international matters.',
      path: '/contact',
    });

    const preselected = this.route.snapshot.queryParamMap.get('matter');
    if (preselected && this.matterOptions.includes(preselected)) {
      this.matterType.set(preselected);
    }
  }

  nextStep(): void {
    const s = this.step();
    if (s < 4) this.step.set((s + 1) as 1 | 2 | 3 | 4);
  }

  prevStep(): void {
    const s = this.step();
    if (s > 1) this.step.set((s - 1) as 1 | 2 | 3 | 4);
  }

  onSubmit(): void {
    if (!this.canSubmit() || this.submitting()) return;
    this.submitting.set(true);
    this.submitError.set(null);

    const pref = this.preferredContact();
    this.api
      .submitEnquiry({
        fullName: this.fullName.trim(),
        email: pref === 'email' ? this.email.trim() : undefined,
        phone: pref === 'phone' ? this.phone.trim() : undefined,
        preferredContact: pref,
        matterType: this.matterType(),
        message: this.message.trim(),
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.submittedEnquiry.set(res);
        },
        error: () => {
          this.submitting.set(false);
          this.submitError.set(
            `Unable to submit your enquiry right now. Please verify your details or call ${this.api.copy('contact.phone', '081 327 7331')}.`
          );
        },
      });
  }

  resetForm(): void {
    this.submittedEnquiry.set(null);
    this.submitError.set(null);
    this.step.set(1);
    this.fullName = '';
    this.email = '';
    this.phone = '';
    this.matterType.set('');
    this.message = '';
  }
}
