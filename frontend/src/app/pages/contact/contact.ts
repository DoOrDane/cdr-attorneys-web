import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, EnquiryResponse } from '../../services/api.service';

@Component({
  selector: 'app-contact',
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <section class="contact-section">
      <div class="container contact-grid">
        <div class="contact-info">
          <span class="eyebrow">Contact</span>
          <h1>Let&rsquo;s talk.</h1>
          <p class="lead">
            Tell us about your corporate or commercial matter and we&rsquo;ll
            respond promptly. CDR Attorneys Inc. serves businesses in Sandton,
            Bedfordview and across Johannesburg. Everything you share is treated
            in the strictest confidence.
          </p>

          <dl class="details-list">
            <div>
              <dt>Telephone</dt>
              <dd><a href="tel:0813277331" class="phone-link">081 327 7331</a></dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                <a href="mailto:enquiries@cdr-attorneys.co.za"
                  >enquiries@cdr-attorneys.co.za</a
                >
              </dd>
            </div>
            <div>
              <dt>Office</dt>
              <dd>
                4A Shannon Road, Bedfordview,<br />
                Germiston, 2007
              </dd>
            </div>
            <div>
              <dt>Office Hours</dt>
              <dd>
                Monday &ndash; Friday, 08:30 &ndash; 17:00<br />
                Evenings &amp; weekends by appointment
              </dd>
            </div>
          </dl>
        </div>

        <div class="form-card">
          @if (submittedEnquiry(); as receipt) {
            <div class="receipt">
              <span class="eyebrow">Enquiry Logged</span>
              <h2>Thank you, {{ receipt.fullName }}.</h2>
              <p>
                Your enquiry regarding <strong>{{ receipt.matterType }}</strong>
                has been recorded in our system. We will respond within one
                business day.
              </p>
              <dl class="receipt-meta">
                <div>
                  <dt>Reference Number</dt>
                  <dd class="ref-code">{{ receipt.referenceNumber }}</dd>
                </div>
                <div>
                  <dt>Submitted</dt>
                  <dd>{{ receipt.createdAt | date: 'medium' }}</dd>
                </div>
              </dl>
              <button type="button" class="btn-secondary" (click)="resetForm()">
                Submit another enquiry
              </button>
            </div>
          } @else {
            <form [formGroup]="enquiryForm" (ngSubmit)="onSubmit()" class="enquiry-form">
              <div class="field">
                <label for="fullName">Full name *</label>
                <input
                  id="fullName"
                  type="text"
                  formControlName="fullName"
                  placeholder="Your full name"
                />
              </div>

              <div class="field-row">
                <div class="field">
                  <label for="email">Email address *</label>
                  <input
                    id="email"
                    type="email"
                    formControlName="email"
                    placeholder="you@company.co.za"
                  />
                </div>
                <div class="field">
                  <label for="phone">Phone</label>
                  <input
                    id="phone"
                    type="tel"
                    formControlName="phone"
                    placeholder="081 000 0000"
                  />
                </div>
              </div>

              <div class="field">
                <label for="matterType">Nature of matter *</label>
                <select id="matterType" formControlName="matterType">
                  <option value="">Select an area&hellip;</option>
                  @for (opt of matterOptions; track opt) {
                    <option [value]="opt">{{ opt }}</option>
                  }
                </select>
              </div>

              <div class="field">
                <label for="message">How can we help? *</label>
                <textarea
                  id="message"
                  rows="4"
                  formControlName="message"
                  placeholder="A brief summary of your matter (minimum 10 characters)"
                ></textarea>
              </div>

              @if (submitError()) {
                <p class="error-banner">{{ submitError() }}</p>
              }

              <button
                type="submit"
                class="btn-primary"
                [disabled]="enquiryForm.invalid || submitting()"
              >
                {{ submitting() ? 'Submitting enquiry…' : 'Send enquiry' }}
              </button>

              <p class="disclaimer">
                By sending an enquiry you agree to be contacted regarding your
                request. No attorney-client relationship is created until formally
                confirmed.
              </p>
            </form>
          }
        </div>
      </div>
    </section>

    <section class="map-section">
      <div class="container">
        <div class="map-header">
          <div>
            <span class="eyebrow">Find Us</span>
            <h2>Bedfordview, Germiston</h2>
          </div>
          <a
            href="https://www.google.com/maps/search/?api=1&query=4A+Shannon+Road,+Bedfordview,+Germiston,+2007"
            target="_blank"
            rel="noopener"
            class="map-link"
          >
            Open in Google Maps &nearr;
          </a>
        </div>
        <div class="map-frame">
          <iframe
            title="CDR Attorneys Inc. — 4A Shannon Road, Bedfordview, Germiston"
            src="https://maps.google.com/maps?q=4A%20Shannon%20Road%2C%20Bedfordview%2C%20Germiston%2C%202007&z=15&output=embed"
            loading="lazy"
            referrerpolicy="no-referrer-when-downgrade"
            allowfullscreen
          ></iframe>
        </div>
      </div>
    </section>
  `,
  styles: `
    .contact-section {
      padding: clamp(48px, 6vw, 88px) 0;
    }

    .contact-grid {
      display: grid;
      grid-template-columns: 0.9fr 1.1fr;
      gap: clamp(36px, 5vw, 72px);
      align-items: start;
    }

    .contact-info h1 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(38px, 5vw, 60px);
      line-height: 1.04;
      margin: 16px 0 20px;
    }

    .lead {
      color: var(--text-secondary);
      font-size: 16.5px;
      line-height: 1.7;
      margin: 0 0 36px;
      max-width: 44ch;
    }

    .details-list {
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .details-list dt {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-bottom: 6px;
    }

    .details-list dd {
      margin: 0;
      font-size: 16px;
      color: var(--text-primary);
      line-height: 1.6;
    }

    .phone-link {
      font-family: var(--font-serif);
      font-size: 28px;
      font-weight: 500;
    }

    .details-list a:hover {
      color: var(--accent-brass);
    }

    .form-card {
      background-color: var(--bg-surface);
      border: 1px solid var(--border-hairline);
      padding: clamp(28px, 4vw, 44px);
    }

    .enquiry-form {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .field-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .field label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .field input,
    .field select,
    .field textarea {
      width: 100%;
      padding: 12px 14px;
      border: 1px solid var(--border-hairline);
      background-color: var(--bg-paper);
      font-family: var(--font-sans);
      font-size: 15px;
      color: var(--text-primary);
      border-radius: var(--radius-sm);
    }

    .field input:focus,
    .field select:focus,
    .field textarea:focus {
      outline: none;
      border-color: var(--accent-brass);
      background-color: var(--bg-surface);
    }

    .disclaimer {
      font-size: 12.5px;
      color: var(--text-muted);
      margin: 4px 0 0;
      line-height: 1.55;
    }

    .error-banner {
      margin: 0;
      padding: 12px 14px;
      background-color: #fdf2f2;
      border: 1px solid #f5c2c2;
      color: #9b2c2c;
      font-size: 14px;
    }

    .receipt h2 {
      font-family: var(--font-serif);
      font-size: 32px;
      font-weight: 500;
      margin: 14px 0 12px;
    }

    .receipt p {
      color: var(--text-secondary);
      margin: 0 0 24px;
    }

    .receipt-meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      padding: 18px;
      background-color: var(--bg-stone);
      border: 1px solid var(--border-hairline);
      margin: 0 0 24px;
    }

    .receipt-meta dt {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-bottom: 4px;
    }

    .receipt-meta dd {
      margin: 0;
      font-size: 14.5px;
      font-weight: 600;
    }

    .ref-code {
      color: var(--accent-brass);
      font-family: monospace;
      font-size: 15px;
    }

    .map-section {
      background-color: var(--bg-stone);
      border-top: 1px solid var(--border-hairline);
      padding: clamp(48px, 6vw, 80px) 0;
    }

    .map-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 24px;
    }

    .map-header h2 {
      font-family: var(--font-serif);
      font-weight: 500;
      font-size: clamp(26px, 3vw, 36px);
      margin: 10px 0 0;
    }

    .map-link {
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--accent-brass);
    }

    .map-frame {
      border: 1px solid var(--border-hairline);
      background-color: var(--bg-surface);
      padding: 8px;
    }

    .map-frame iframe {
      width: 100%;
      height: clamp(280px, 34vw, 400px);
      border: 0;
      display: block;
    }

    @media (max-width: 900px) {
      .contact-grid {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 560px) {
      .field-row,
      .receipt-meta {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ContactComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  readonly matterOptions = [
    'General enquiry',
    'Corporate & Commercial Law',
    'Contract Drafting & Advisory',
    'Commercial Litigation & Dispute Resolution',
    'Debt Collection & Recovery',
  ];

  readonly enquiryForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(200)]],
    phone: [''],
    matterType: ['', [Validators.required]],
    message: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(4000)]],
  });

  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly submittedEnquiry = signal<EnquiryResponse | null>(null);

  ngOnInit(): void {
    const preselected = this.route.snapshot.queryParamMap.get('matter');
    if (preselected && this.matterOptions.includes(preselected)) {
      this.enquiryForm.patchValue({ matterType: preselected });
    }
  }

  onSubmit(): void {
    if (this.enquiryForm.invalid) return;
    this.submitting.set(true);
    this.submitError.set(null);

    const raw = this.enquiryForm.getRawValue();
    this.api
      .submitEnquiry({
        fullName: raw.fullName,
        email: raw.email,
        phone: raw.phone || undefined,
        matterType: raw.matterType,
        message: raw.message,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.submittedEnquiry.set(res);
          this.enquiryForm.reset();
        },
        error: () => {
          this.submitting.set(false);
          this.submitError.set(
            'Unable to submit your enquiry right now. Please verify your details or call 081 327 7331.'
          );
        },
      });
  }

  resetForm(): void {
    this.submittedEnquiry.set(null);
    this.submitError.set(null);
  }
}
