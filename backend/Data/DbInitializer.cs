using System.Security.Cryptography;
using CdrAttorneys.Api.Models;
using CdrAttorneys.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Data;

public static class DbInitializer
{
    public static async Task SeedAsync(AppDbContext db, AuthService authService)
    {
        var desiredAreas = new List<PracticeArea>
        {
            new()
            {
                Slug = "corporate-commercial-law",
                Title = "Corporate & Commercial Law",
                Summary = "Company formation, shareholder and partnership agreements, mergers and acquisitions, and commercial advisory throughout South Africa and on international matters.",
                Description = "From company formation and shareholder agreements to mergers and acquisitions, we deliver corporate and commercial law services that give businesses a clear commercial footing.",
                Services =
                [
                    "Company formation & CIPC registration",
                    "Shareholder & partnership agreements",
                    "Mergers, acquisitions & disposals",
                    "Corporate governance & Companies Act advisory"
                ],
                ImageUrl = "/assets/images/executive-boardroom.jpg",
                DisplayOrder = 1
            },
            new()
            {
                Slug = "contract-drafting-advisory",
                Title = "Contract Drafting & Advisory",
                Summary = "Precisely drafted, negotiated and reviewed commercial contracts that protect your business, allocate risk fairly and stand up to scrutiny.",
                Description = "We draft, negotiate and review commercial contracts that protect your business, allocate risk fairly and hold up under scrutiny — the backbone of every sound commercial relationship.",
                Services =
                [
                    "Commercial & supply agreements",
                    "Service level agreements (SLAs)",
                    "Standard terms, conditions & policies",
                    "Contract review, risk audit & negotiation"
                ],
                ImageUrl = "/assets/images/contract-signing.jpg",
                DisplayOrder = 2
            },
            new()
            {
                Slug = "commercial-litigation-dispute-resolution",
                Title = "Commercial Litigation & Dispute Resolution",
                Summary = "Strategic representation in commercial disputes — from negotiation and mediation to High Court litigation and arbitration.",
                Description = "When a commercial dispute must be resolved or defended, we pursue the most efficient route to a sound outcome — from negotiation and mediation to High Court litigation and arbitration.",
                Services =
                [
                    "High Court & Magistrate's Court litigation",
                    "Commercial mediation & arbitration",
                    "Urgent & interdict applications",
                    "Breach of contract & shareholder disputes"
                ],
                ImageUrl = "/assets/images/johannesburg-courthouse.jpg",
                DisplayOrder = 3
            },
            new()
            {
                Slug = "debt-collection-recovery",
                Title = "Debt Collection & Recovery",
                Summary = "Firm, efficient commercial debt collection and recovery, fully documented and reported at every stage of the process.",
                Description = "Recovering what your business is owed should be firm, efficient and well-documented. We manage commercial debt collection and recovery end to end, with clear reporting at every stage.",
                Services =
                [
                    "Statutory & commercial letters of demand",
                    "Summons, default & summary judgment",
                    "Warrants of execution & asset attachment",
                    "Ongoing commercial collections management"
                ],
                ImageUrl = "/assets/images/sandton-architecture.jpg",
                DisplayOrder = 4
            },
            new()
            {
                Slug = "labour-employment-law",
                Title = "Labour & Employment Law",
                Summary = "Practical workplace and employment counsel for employers and executives, from contracts and disciplinary processes to CCMA and Labour Court representation.",
                Description = "We advise employers and senior executives across South Africa on compliant employment structuring, workplace disputes, restructuring, and representation before the CCMA, bargaining councils, and the Labour Court.",
                Services =
                [
                    "Employment contracts, policies & restraint of trade",
                    "Disciplinary inquiries & dismissal advisory",
                    "CCMA, bargaining council & Labour Court representation",
                    "Retrenchments (Section 189) & workplace restructuring"
                ],
                ImageUrl = "/assets/images/labour-employment-law.png",
                DisplayOrder = 5
            },
            new()
            {
                Slug = "property-sectional-title-law",
                Title = "Property & Sectional Title Law",
                Summary = "Commercial and residential property advisory, lease agreements, sectional title governance, body corporate disputes, and property-related litigation.",
                Description = "From commercial leases and property sale agreements to sectional title scheme disputes and CSOS matters, we provide clear, commercially grounded property law counsel.",
                Services =
                [
                    "Commercial & residential lease drafting and disputes",
                    "Sale of property & development agreements",
                    "Sectional title, body corporate & CSOS disputes",
                    "Evictions & property-related interdicts"
                ],
                ImageUrl = "/assets/images/property-sectional-title.png",
                DisplayOrder = 6
            },
            new()
            {
                Slug = "insolvency-liquidation",
                Title = "Insolvency & Liquidation",
                Summary = "Decisive representation in liquidations, sequestrations, business rescue proceedings, and creditor claims under South African insolvency law.",
                Description = "When financial distress threatens a business or recovery requires formal insolvency steps, we act swiftly on liquidation applications, sequestrations, business rescue advisory, and creditor protection.",
                Services =
                [
                    "Voluntary & compulsory liquidation applications",
                    "Sequestration & rehabilitation applications",
                    "Business rescue advisory & creditor representation",
                    "Insolvency enquiries & disputed claims"
                ],
                ImageUrl = "/assets/images/insolvency-liquidation.png",
                DisplayOrder = 7
            },
            new()
            {
                Slug = "general-civil-law",
                Title = "General Civil Law",
                Summary = "Broad civil litigation, delictual claims, contractual disputes, and High Court and Magistrate's Court representation across South Africa.",
                Description = "Beyond corporate and commercial mandates, we represent individuals and businesses in general civil disputes, motion proceedings, and trial litigation across South African courts.",
                Services =
                [
                    "High Court & Magistrate's Court civil litigation",
                    "Delictual & damages claims",
                    "Motion proceedings & urgent applications",
                    "Settlement negotiations & enforcement of orders"
                ],
                ImageUrl = "/assets/images/general-civil-law.png",
                DisplayOrder = 8
            }
        };

        foreach (var area in desiredAreas)
        {
            var existing = await db.PracticeAreas.FirstOrDefaultAsync(p => p.Slug == area.Slug);
            if (existing is null)
            {
                db.PracticeAreas.Add(area);
            }
            else
            {
                if (area.Slug == "corporate-commercial-law" &&
                    (existing.Summary.Contains("Johannesburg") || existing.Description.Contains("Johannesburg")))
                {
                    existing.Summary = area.Summary;
                    existing.Description = area.Description;
                }
                if (existing.ImageUrl != area.ImageUrl && area.DisplayOrder >= 5)
                {
                    existing.ImageUrl = area.ImageUrl;
                }
            }
        }

        if (!await db.Articles.AnyAsync())
        {
            db.Articles.AddRange(
                new Article
                {
                    Slug = "shareholder-agreements-protecting-your-business-from-day-one",
                    Title = "Shareholder Agreements: Protecting Your Business From Day One",
                    Category = "Corporate & Commercial",
                    Excerpt = "Why every company with more than one owner needs a properly drafted shareholder agreement — and the costly disputes a few clear clauses can prevent.",
                    Content = """
                    When founders launch a company in South Africa, energy is understandably focused on winning clients, building product, and securing cash flow. The Memorandum of Incorporation (MOI) filed at CIPC is often a standard template. Yet the moment a co-founder wants to exit, a silent partner stops contributing, or a third party offers to buy a stake, that generic framework rarely answers the hard questions.

                    Under the Companies Act 71 of 2008, a shareholders' agreement cannot contradict the company's MOI. Any inconsistency renders the conflicting provision in the shareholders' agreement void. That is why we always review or align the MOI alongside the shareholders' agreement so that both documents speak with one voice.

                    Four clauses deserve particular attention from day one:

                    1. Decision-making thresholds and reserved matters: Distinguish clearly between day-to-day operational authority (held by directors or managing executives) and major decisions — such as taking on debt above a set limit, issuing new shares, or disposing of core assets — that require special shareholder approval.

                    2. Pre-emptive rights and transfer restrictions: Without a right of first refusal, a co-owner could sell their shares to an unknown third party or even a competitor. Clear valuation mechanisms (such as an agreed formula or independent auditor determination) prevent deadlock when a shareholder wishes to exit.

                    3. Deadlock resolution: In a 50/50 shareholding, a disagreement over strategy can paralyse the business. Well-crafted deadlock clauses provide a structured escalation path — from mediation to buy-sell mechanisms — before litigation becomes the only option.

                    4. Good leaver vs. bad leaver provisions: If an executive shareholder resigns amicably or retires due to ill health, their shares should be valued fairly. If a shareholder is dismissed for fraud or material breach, the agreement should protect the remaining owners from paying a premium for misconduct.

                    Putting a tailored shareholders' agreement in place while relationships are constructive is one of the highest-return investments a growing business can make.
                    """,
                    Author = "CDR Attorneys Inc.",
                    ReadTimeMinutes = 8,
                    PublishedAt = new DateTime(2026, 10, 14, 0, 0, 0, DateTimeKind.Utc),
                    IsFeatured = true,
                    ImageUrl = "/assets/images/executive-boardroom.jpg"
                },
                new Article
                {
                    Slug = "drafting-commercial-contracts-that-hold-up-in-court",
                    Title = "Drafting Commercial Contracts That Hold Up in Court",
                    Category = "Contracts",
                    Excerpt = "The clauses that most often decide commercial disputes — and how careful drafting reduces your risk.",
                    Content = """
                    Most commercial disputes do not arise because parties acted in bad faith; they arise because a contract was ambiguous at the exact point where commercial pressure hit. In South African law, courts give effect to the plain, contextual meaning of the words the parties chose.

                    When reviewing or drafting commercial agreements, we focus on the operational clauses that are most frequently tested in litigation:

                    • Scope and deliverables: Vague descriptions of services or milestones invite scope creep and withheld payments. Attach clear schedules with measurable acceptance criteria.
                    • Limitation of liability and indemnities: Uncapped consequential damages can wipe out a supplier's annual margin on a single project. Define what is excluded, set a commercially sensible cap, and align it with your insurance cover.
                    • Breach and termination mechanics: Specify exact cure periods (for example, 7 or 14 business days' written notice), what constitutes a material breach, and what happens to work-in-progress and accrued fees upon termination.
                    • Jurisdiction and dispute resolution: Deciding upfront whether disputes go to arbitration, mediation first, or the High Court saves months of procedural skirmishing later.

                    A contract should never be a copy-paste formality. It is a risk-allocation instrument designed for the realities of your industry.
                    """,
                    Author = "CDR Attorneys Inc.",
                    ReadTimeMinutes = 6,
                    PublishedAt = new DateTime(2026, 9, 28, 0, 0, 0, DateTimeKind.Utc),
                    IsFeatured = false,
                    ImageUrl = "/assets/images/contract-signing.jpg"
                },
                new Article
                {
                    Slug = "commercial-litigation-in-south-africa-what-to-expect",
                    Title = "Commercial Litigation in South Africa: What to Expect",
                    Category = "Litigation",
                    Excerpt = "From letter of demand to judgment — a clear walk-through of the commercial litigation process.",
                    Content = """
                    Entering litigation without a clear view of timelines, costs, and procedural milestones puts any business at a disadvantage. Whether you are enforcing a claim or defending one in the Magistrate's Court or High Court, understanding the sequence helps you make commercial decisions at every turn.

                    1. Pre-litigation assessment and letter of demand: Every matter starts with a documentary audit — contracts, invoices, correspondence, and delivery notes. A formal letter of demand sets out the legal basis of the claim and gives the counterparty a final opportunity to settle without court costs.

                    2. Summons and pleadings: If demand fails, a summons is issued and served by the sheriff. Where a claim is based on a liquid document or an uncontested debt, summary judgment or default judgment may shorten the timeline significantly.

                    3. Discovery and trial preparation: In defended actions, both parties must disclose relevant documents. Many commercial matters settle during or shortly after discovery, once the strength of the documentary record becomes clear.

                    4. Judgment and execution: Obtaining judgment is only half the battle; converting a court order into cash requires targeted enforcement against bank accounts, movable property, or immovable assets.

                    Our approach is to keep you informed on cost-benefit at every stage so litigation remains a business tool, never an open-ended expense.
                    """,
                    Author = "CDR Attorneys Inc.",
                    ReadTimeMinutes = 7,
                    PublishedAt = new DateTime(2026, 9, 10, 0, 0, 0, DateTimeKind.Utc),
                    IsFeatured = false,
                    ImageUrl = "/assets/images/johannesburg-courthouse.jpg"
                },
                new Article
                {
                    Slug = "debt-collection-and-recovery-practical-guide-for-businesses",
                    Title = "Debt Collection & Recovery: A Practical Guide for Businesses",
                    Category = "Debt Recovery",
                    Excerpt = "Practical steps to recover overdue commercial debt efficiently — and lawfully — in South Africa.",
                    Content = """
                    Overdue accounts receivable quietly erode working capital. The longer an invoice remains unpaid past 60 or 90 days, the lower the probability of full recovery. Yet many businesses hesitate to escalate because they fear damaging a client relationship or incurring disproportionate legal fees.

                    A structured recovery workflow solves both problems:

                    • Tighten credit onboarding: Ensure every credit application includes full registration details, physical domicilium addresses, suretyships where appropriate, and clear interest and legal-cost clauses (attorney-and-client scale).
                    • Escalate early and consistently: A polite internal reminder at 14 days, a final credit-control notice at 30 days, and a formal attorney's letter of demand at 45–60 days signals seriousness while leaving room for structured payment arrangements.
                    • Secure acknowledgements of debt (AODs): If a debtor asks for terms, formalise the arrangement in a written AOD with an acceleration clause so that any missed instalment makes the full balance immediately due.
                    • Act decisively on default: Where promises are broken, move swiftly to summons and judgment before other creditors exhaust the debtor's liquidity.

                    Consistent, well-documented recovery protects your cash flow and trains customers to prioritise your invoices.
                    """,
                    Author = "CDR Attorneys Inc.",
                    ReadTimeMinutes = 5,
                    PublishedAt = new DateTime(2026, 8, 22, 0, 0, 0, DateTimeKind.Utc),
                    IsFeatured = false,
                    ImageUrl = "/assets/images/sandton-architecture.jpg"
                },
                new Article
                {
                    Slug = "directors-duties-under-the-companies-act",
                    Title = "Directors' Duties Under the Companies Act",
                    Category = "Corporate & Commercial",
                    Excerpt = "What the Companies Act expects of directors — and how to stay on the right side of your fiduciary duties.",
                    Content = """
                    Serving as a director of a South African company carries statutory responsibilities that extend well beyond attending board meetings. Section 76 of the Companies Act 71 of 2008 codifies the standards of directors' conduct, while Section 77 establishes personal liability where those standards are breached.

                    Every director — whether executive, non-executive, or prescribed officer — must exercise their powers and perform their functions:
                    1. In good faith and for a proper purpose;
                    2. In the best interests of the company; and
                    3. With the degree of care, skill, and diligence reasonably expected of a person carrying out the same functions and having the general knowledge, skill, and experience of that director.

                    In addition, directors must disclose personal financial interests in contracts or transactions before the board votes on them, and must never trade recklessly or while the company is financially distressed without taking formal steps under Chapter 6 (business rescue) or winding up.

                    Good governance is practical protection: keep accurate board minutes, document commercial rationale for major decisions, and seek early legal advice whenever solvency or conflicts of interest are in question.
                    """,
                    Author = "CDR Attorneys Inc.",
                    ReadTimeMinutes = 6,
                    PublishedAt = new DateTime(2026, 8, 5, 0, 0, 0, DateTimeKind.Utc),
                    IsFeatured = false,
                    ImageUrl = "/assets/images/executive-boardroom.jpg"
                },
                new Article
                {
                    Slug = "resolving-business-disputes-mediation-vs-litigation",
                    Title = "Resolving Business Disputes: Mediation vs Litigation",
                    Category = "Dispute Resolution",
                    Excerpt = "When to settle, when to mediate and when to litigate — weighing cost, speed and commercial relationships.",
                    Content = """
                    Not every commercial dispute belongs in a courtroom. When a key supplier, joint-venture partner, or major client is on the other side of a disagreement, the commercial cost of an adversarial trial can outweigh the amount in dispute.

                    Mediation offers a confidential, structured negotiation facilitated by an independent mediator. It allows parties to craft creative commercial solutions — such as revised payment schedules, future supply commitments, or partial credits — that a court has no power to order. Moreover, High Court Rule 41A now requires parties to consider mediation before proceeding to trial.

                    Litigation, on the other hand, is essential when you need binding precedent, urgent interdictory relief to stop unlawful conduct, or an enforceable judgment against an uncooperative debtor.

                    The right strategy often combines both: preparing the legal case thoroughly so you negotiate from a position of strength, while keeping the door open for a commercial settlement that preserves value.
                    """,
                    Author = "CDR Attorneys Inc.",
                    ReadTimeMinutes = 5,
                    PublishedAt = new DateTime(2026, 7, 19, 0, 0, 0, DateTimeKind.Utc),
                    IsFeatured = false,
                    ImageUrl = "/assets/images/johannesburg-courthouse.jpg"
                },
                new Article
                {
                    Slug = "restraint-of-trade-clauses-are-they-enforceable",
                    Title = "Restraint of Trade Clauses: Are They Enforceable?",
                    Category = "Contracts",
                    Excerpt = "How South African courts treat restraint of trade — and how to draft clauses that actually stand.",
                    Content = """
                    A common misconception in South Africa is that restraint of trade clauses are automatically unenforceable. In fact, under South African law (following Magna Alloys and Research (SA) (Pty) Ltd v Ellis), a restraint of trade is prima facie valid and enforceable unless the party seeking to escape it proves that enforcement would be contrary to public policy.

                    Courts evaluate reasonableness across four practical dimensions:
                    • Is there a legitimate protectable interest? Trade secrets, confidential pricing models, and established client connections qualify; merely stifling ordinary competition does not.
                    • Geographic scope: A restraint covering all of South Africa may be struck down or pared back if the business only operates in Gauteng.
                    • Duration: Restraints of 6 to 24 months are common, depending on how quickly confidential information becomes stale or client relationships turn over.
                    • Activity scope: The restriction should mirror the specific role or business line in which the individual actually worked.

                    Tailoring the restraint to the actual risk — rather than using an overbroad template — is what makes it enforceable when you need an urgent High Court interdict.
                    """,
                    Author = "CDR Attorneys Inc.",
                    ReadTimeMinutes = 6,
                    PublishedAt = new DateTime(2026, 7, 2, 0, 0, 0, DateTimeKind.Utc),
                    IsFeatured = false,
                    ImageUrl = "/assets/images/contract-signing.jpg"
                }
            );
        }

        await db.SaveChangesAsync();

        await SeedRbacAsync(db, authService);
        await SeedSiteContentAsync(db);
    }

    private static async Task SeedRbacAsync(AppDbContext db, AuthService authService)
    {
        var desiredRoles = new List<Role>
        {
            new()
            {
                Name = "Super Admin",
                Description = "Full access to all blog, website copy, client portal (firm-wide oversight & purge), and user/RBAC management.",
                IsSystem = true,
                Permissions = [.. Permissions.All]
            },
            new()
            {
                Name = "Managing Partner",
                Description = "Firm-wide portal oversight (all matters, team assignments, retention & POPIA/GDPR purge), blog, copy, and staff user management.",
                IsSystem = false,
                Permissions =
                [
                    Permissions.PortalRead, Permissions.PortalCreate, Permissions.PortalUpdate, Permissions.PortalDelete,
                    Permissions.PortalOversight, Permissions.PortalPurge,
                    Permissions.BlogRead, Permissions.BlogCreate, Permissions.BlogUpdate, Permissions.BlogDelete,
                    Permissions.ContentRead, Permissions.ContentCreate, Permissions.ContentUpdate, Permissions.ContentDelete,
                    Permissions.UsersRead, Permissions.UsersCreate, Permissions.UsersUpdate
                ]
            },
            new()
            {
                Name = "Attorney",
                Description = "Matter-walled access: can open matters and access ONLY matters actively assigned to them. No firm-wide oversight or data purge.",
                IsSystem = false,
                Permissions =
                [
                    Permissions.PortalRead, Permissions.PortalCreate, Permissions.PortalUpdate,
                    Permissions.BlogRead, Permissions.BlogCreate, Permissions.BlogUpdate,
                    Permissions.ContentRead
                ]
            },
            new()
            {
                Name = "Paralegal / Candidate Attorney",
                Description = "Strictly matter-walled and capability-scoped access to assigned matters only.",
                IsSystem = false,
                Permissions = [Permissions.PortalRead, Permissions.PortalUpdate]
            },
            new()
            {
                Name = "Billing & Trust Clerk",
                Description = "Strictly matter-walled access for trust & fee ledger management on assigned matters only.",
                IsSystem = false,
                Permissions = [Permissions.PortalRead, Permissions.PortalUpdate]
            },
            new()
            {
                Name = "Blog Editor",
                Description = "Can view, create, edit, and delete blog articles & resources.",
                IsSystem = false,
                Permissions = [Permissions.BlogRead, Permissions.BlogCreate, Permissions.BlogUpdate, Permissions.BlogDelete]
            },
            new()
            {
                Name = "Web Editor",
                Description = "Can view, create, and edit website copy and practice area wording.",
                IsSystem = false,
                Permissions = [Permissions.ContentRead, Permissions.ContentCreate, Permissions.ContentUpdate]
            },
            new()
            {
                Name = "Read-Only Auditor",
                Description = "Read-only access across blog articles, website copy, and user directory.",
                IsSystem = false,
                Permissions = [Permissions.BlogRead, Permissions.ContentRead, Permissions.UsersRead]
            }
        };

        var dirty = false;
        foreach (var desired in desiredRoles)
        {
            var existing = await db.Roles.FirstOrDefaultAsync(r => r.Name == desired.Name);
            if (existing is null)
            {
                db.Roles.Add(desired);
                dirty = true;
            }
            else if (desired.Name == "Super Admin" && Permissions.All.Any(p => !existing.Permissions.Contains(p)))
            {
                existing.Permissions = [.. Permissions.All];
                dirty = true;
            }
        }
        if (dirty) await db.SaveChangesAsync();

        if (!await db.Users.AnyAsync(u => u.Email == "dane@groundworkwebcompany.com"))
        {
            var superAdminRole = await db.Roles.FirstAsync(r => r.Name == "Super Admin");
            var superUser = new User
            {
                Email = "dane@groundworkwebcompany.com",
                FullName = "Dane (Groundwork Web Company)",
                IsSuperUser = true,
                IsActive = true
            };
            var randomPassword = Convert.ToBase64String(RandomNumberGenerator.GetBytes(18));
            superUser.PasswordHash = authService.HashPassword(superUser, randomPassword);
            superUser.UserRoles.Add(new UserRole { RoleId = superAdminRole.Id });

            db.Users.Add(superUser);
            await db.SaveChangesAsync();
        }
    }

    private static async Task SeedSiteContentAsync(AppDbContext db)
    {
        var items = new List<SiteContent>
        {
            new()
            {
                Key = "home.hero.eyebrow",
                Page = "Home",
                Section = "Hero",
                Label = "Hero Eyebrow",
                Value = "Corporate & Commercial Law · South Africa",
                DisplayOrder = 1
            },
            new()
            {
                Key = "home.hero.headline",
                Page = "Home",
                Section = "Hero",
                Label = "Hero Headline",
                Value = "Corporate and commercial counsel, practised with clarity.",
                DisplayOrder = 2
            },
            new()
            {
                Key = "home.hero.lead",
                Page = "Home",
                Section = "Hero",
                Label = "Hero Lead Paragraph",
                Value = "A modern, independent law firm combining legal expertise with commercial understanding. We deliver practical, strategic and personalised legal solutions to businesses and individuals across South Africa.",
                DisplayOrder = 3
            },
            new()
            {
                Key = "home.hero.ctaPrimary",
                Page = "Home",
                Section = "Hero",
                Label = "Primary Button Text",
                Value = "Explore practice areas",
                DisplayOrder = 4
            },
            new()
            {
                Key = "home.hero.ctaSecondary",
                Page = "Home",
                Section = "Hero",
                Label = "Secondary Button Text",
                Value = "Arrange a consultation",
                DisplayOrder = 5
            },
            new()
            {
                Key = "home.ethos.eyebrow",
                Page = "Home",
                Section = "Approach",
                Label = "Approach Eyebrow",
                Value = "Our Approach",
                DisplayOrder = 6
            },
            new()
            {
                Key = "home.ethos.quote",
                Page = "Home",
                Section = "Approach",
                Label = "Approach Quote",
                Value = "The law rewards preparation and clarity. We bring both to every brief, and treat each commercial matter as if it were our own.",
                DisplayOrder = 7
            },
            new()
            {
                Key = "home.ethos.body1",
                Page = "Home",
                Section = "Approach",
                Label = "Approach Paragraph 1",
                Value = "De Rose Attorneys Inc. exists to give companies a sharper commercial edge. We pair rigorous legal training with an MBA-informed understanding of business, so our advice accounts for the deal, the numbers, and the relationship — not just the statute book.",
                DisplayOrder = 8
            },
            new()
            {
                Key = "home.ethos.body2",
                Page = "Home",
                Section = "Approach",
                Label = "Approach Paragraph 2",
                Value = "From a single supply agreement to urgent High Court litigation or structured debt recovery, you deal directly with your attorney rather than a rotating cast of juniors.",
                DisplayOrder = 9
            },
            new()
            {
                Key = "home.practice.eyebrow",
                Page = "Home",
                Section = "Practice Areas",
                Label = "Practice Areas Eyebrow",
                Value = "Practice Areas",
                DisplayOrder = 10
            },
            new()
            {
                Key = "home.practice.headline",
                Page = "Home",
                Section = "Practice Areas",
                Label = "Practice Areas Headline",
                Value = "Focused corporate, commercial and civil legal services.",
                DisplayOrder = 11
            },
            new()
            {
                Key = "home.hero.focus",
                Page = "Home",
                Section = "Hero",
                Label = "Hero Focus Fact",
                Value = "Corporate, Contracts & Recovery",
                DisplayOrder = 12
            },
            new()
            {
                Key = "home.firm.eyebrow",
                Page = "Home",
                Section = "Why Clients Retain Us",
                Label = "Firm Section Eyebrow",
                Value = "Why Clients Retain Us",
                DisplayOrder = 13
            },
            new()
            {
                Key = "home.firm.headline",
                Page = "Home",
                Section = "Why Clients Retain Us",
                Label = "Firm Section Headline",
                Value = "A practice built around outcomes, not the billing clock.",
                DisplayOrder = 14
            },
            new()
            {
                Key = "home.cta.eyebrow",
                Page = "Home",
                Section = "Call to Action",
                Label = "CTA Eyebrow",
                Value = "Speak With Us",
                DisplayOrder = 15
            },
            new()
            {
                Key = "home.cta.headline",
                Page = "Home",
                Section = "Call to Action",
                Label = "CTA Headline",
                Value = "Tell us about your commercial matter.",
                DisplayOrder = 16
            },
            new()
            {
                Key = "home.cta.body",
                Page = "Home",
                Section = "Call to Action",
                Label = "CTA Body",
                Value = "A brief, confidential conversation is the best place to start. We will give you a candid view of your position and how we can assist.",
                DisplayOrder = 17
            },
            // Founder page
            new()
            {
                Key = "founder.eyebrow",
                Page = "Founder",
                Section = "Hero",
                Label = "Page Eyebrow",
                Value = "Founder & Principal",
                DisplayOrder = 1
            },
            new()
            {
                Key = "founder.headline",
                Page = "Founder",
                Section = "Hero",
                Label = "Page Headline",
                Value = "Meet the founder.",
                DisplayOrder = 2
            },
            new()
            {
                Key = "founder.lead",
                Page = "Founder",
                Section = "Hero",
                Label = "Page Lead",
                Value = "Direct, commercially grounded legal counsel led by an admitted attorney of the High Court of South Africa.",
                DisplayOrder = 3
            },
            new()
            {
                Key = "founder.name",
                Page = "Founder",
                Section = "Profile",
                Label = "Founder Full Name",
                Value = "Chad De Rose",
                DisplayOrder = 4
            },
            new()
            {
                Key = "founder.role",
                Page = "Founder",
                Section = "Profile",
                Label = "Role & Title",
                Value = "Founder & Director · De Rose Attorneys Inc.",
                DisplayOrder = 5
            },
            new()
            {
                Key = "founder.photoUrl",
                Page = "Founder",
                Section = "Profile",
                Label = "Portrait Image URL (optional)",
                Value = "",
                DisplayOrder = 6
            },
            new()
            {
                Key = "founder.credentials",
                Page = "Founder",
                Section = "Profile",
                Label = "Qualifications & Admissions (one per line)",
                Value = "Admitted Attorney of the High Court of South Africa\nBA & LLB — University of the Witwatersrand\nMaster of Business Administration (MBA)\nCorporate, Commercial & Civil Litigation",
                DisplayOrder = 7
            },
            new()
            {
                Key = "founder.bio1",
                Page = "Founder",
                Section = "Biography",
                Label = "Bio Paragraph 1",
                Value = "Chad De Rose founded De Rose Attorneys Inc. to offer businesses and individuals direct, senior-level legal representation without the friction and layered handoffs of traditional large firms.",
                DisplayOrder = 8
            },
            new()
            {
                Key = "founder.bio2",
                Page = "Founder",
                Section = "Biography",
                Label = "Bio Paragraph 2",
                Value = "Combining rigorous legal training with an MBA-informed understanding of commercial strategy, Chad advises directors, founders, and private clients on corporate structuring, commercial contracts, dispute resolution, debt recovery, labour, property, insolvency, and civil litigation.",
                DisplayOrder = 9
            },
            new()
            {
                Key = "founder.bio3",
                Page = "Founder",
                Section = "Biography",
                Label = "Bio Paragraph 3",
                Value = "Whether acting on a high-stakes commercial transaction or urgent High Court litigation, Chad works directly with clients across South Africa and abroad to deliver clear, practical, outcome-focused counsel.",
                DisplayOrder = 10
            },
            new()
            {
                Key = "founder.philosophy",
                Page = "Founder",
                Section = "Biography",
                Label = "Practice Philosophy Quote",
                Value = "Effective legal counsel should protect your downside without slowing your business down. Clarity, preparation, and commercial judgment guide every instruction.",
                DisplayOrder = 11
            },
            new()
            {
                Key = "founder.cta.eyebrow",
                Page = "Founder",
                Section = "Call to Action",
                Label = "CTA Eyebrow",
                Value = "Direct Instruction",
                DisplayOrder = 12
            },
            new()
            {
                Key = "founder.cta.headline",
                Page = "Founder",
                Section = "Call to Action",
                Label = "CTA Headline",
                Value = "Speak directly with Chad De Rose.",
                DisplayOrder = 13
            },
            new()
            {
                Key = "founder.cta.body",
                Page = "Founder",
                Section = "Call to Action",
                Label = "CTA Body",
                Value = "Have a commercial, corporate, or civil legal matter? Send an enquiry or call our office directly for a candid initial discussion.",
                DisplayOrder = 14
            },
            // Practice Areas page
            new()
            {
                Key = "practice.hero.eyebrow",
                Page = "Practice Areas",
                Section = "Hero",
                Label = "Page Eyebrow",
                Value = "Practice Areas",
                DisplayOrder = 1
            },
            new()
            {
                Key = "practice.hero.headline",
                Page = "Practice Areas",
                Section = "Hero",
                Label = "Page Headline",
                Value = "Corporate, commercial & civil legal services.",
                DisplayOrder = 2
            },
            new()
            {
                Key = "practice.hero.lead",
                Page = "Practice Areas",
                Section = "Hero",
                Label = "Page Lead",
                Value = "De Rose Attorneys Inc. advises throughout South Africa as well as on international matters. Whatever the brief, you deal directly with an attorney who understands both the law and your commercial objectives.",
                DisplayOrder = 3
            },
            // Resources page
            new()
            {
                Key = "resources.hero.eyebrow",
                Page = "Resources",
                Section = "Hero",
                Label = "Page Eyebrow",
                Value = "Resources & Insights",
                DisplayOrder = 1
            },
            new()
            {
                Key = "resources.hero.headline",
                Page = "Resources",
                Section = "Hero",
                Label = "Page Headline",
                Value = "Commercial law insights for South African business.",
                DisplayOrder = 2
            },
            new()
            {
                Key = "resources.hero.lead",
                Page = "Resources",
                Section = "Hero",
                Label = "Page Lead",
                Value = "Practical articles and commentary on corporate and commercial law, contract drafting, commercial litigation and debt recovery — written to help directors, founders and finance teams make better-informed decisions.",
                DisplayOrder = 3
            },
            // Contact page
            new()
            {
                Key = "contact.hero.eyebrow",
                Page = "Contact",
                Section = "Hero",
                Label = "Page Eyebrow",
                Value = "Connect",
                DisplayOrder = 1
            },
            new()
            {
                Key = "contact.hero.headline",
                Page = "Contact",
                Section = "Hero",
                Label = "Page Headline",
                Value = "Contact Us",
                DisplayOrder = 2
            },
            new()
            {
                Key = "contact.hero.lead",
                Page = "Contact",
                Section = "Hero",
                Label = "Page Lead",
                Value = "Whether you have a quick commercial question or an urgent High Court matter, we’re here to advise.",
                DisplayOrder = 3
            },
            new()
            {
                Key = "contact.counsel.eyebrow",
                Page = "Contact",
                Section = "Direct Counsel",
                Label = "Section Eyebrow",
                Value = "Direct Counsel",
                DisplayOrder = 4
            },
            new()
            {
                Key = "contact.counsel.headline",
                Page = "Contact",
                Section = "Direct Counsel",
                Label = "Section Headline",
                Value = "Let’s discuss your matter.",
                DisplayOrder = 5
            },
            new()
            {
                Key = "contact.counsel.lead",
                Page = "Contact",
                Section = "Direct Counsel",
                Label = "Section Intro",
                Value = "De Rose Attorneys Inc. advises local and international clients on South African legal matters. Use the contact form to tell us how to reach you.",
                DisplayOrder = 6
            },
            new()
            {
                Key = "contact.phone",
                Page = "Contact",
                Section = "Direct Line",
                Label = "Direct Phone Number",
                Value = "081 327 7331",
                DisplayOrder = 7
            },
            new()
            {
                Key = "contact.hours",
                Page = "Contact",
                Section = "Office Hours",
                Label = "Office Hours (one per line)",
                Value = "Monday – Friday, 08:30 – 17:00\nEvenings & weekends by appointment",
                DisplayOrder = 8
            },
            // Footer (note: "Managed by Groundwork Web Company" is intentionally hardcoded and non-editable)
            new()
            {
                Key = "footer.brandMark",
                Page = "Footer",
                Section = "Brand",
                Label = "Brand Name",
                Value = "DE ROSE",
                DisplayOrder = 1
            },
            new()
            {
                Key = "footer.brandSub",
                Page = "Footer",
                Section = "Brand",
                Label = "Brand Subtitle",
                Value = "Attorneys Inc.",
                DisplayOrder = 2
            },
            new()
            {
                Key = "footer.description",
                Page = "Footer",
                Section = "Brand",
                Label = "Footer Description",
                Value = "Advising local and international clients on South African legal matters. Precise, commercially aware and responsive.",
                DisplayOrder = 3
            },
            new()
            {
                Key = "footer.email",
                Page = "Footer",
                Section = "Office",
                Label = "Office Email Address",
                Value = "info@deroseattorneys.co.za",
                DisplayOrder = 4
            },
            new()
            {
                Key = "footer.jurisdictionNote",
                Page = "Footer",
                Section = "Office",
                Label = "Office Scope Note",
                Value = "South Africa & International Matters",
                DisplayOrder = 5
            },
            new()
            {
                Key = "contact.locations",
                Page = "Footer",
                Section = "Bottom Bar",
                Label = "Footer Location Line",
                Value = "Johannesburg, South Africa | Serving clients locally and abroad",
                DisplayOrder = 6
            },
            new()
            {
                Key = "footer.copyright",
                Page = "Footer",
                Section = "Bottom Bar",
                Label = "Copyright Notice (after year)",
                Value = "De Rose Attorneys Inc. All rights reserved.",
                DisplayOrder = 7
            }
        };

        foreach (var item in items)
        {
            var existing = await db.SiteContents.FirstOrDefaultAsync(c => c.Key == item.Key);
            if (existing is null)
            {
                db.SiteContents.Add(item);
            }
            else if (item.Key == "contact.locations" && existing.Page != "Footer")
            {
                existing.Page = "Footer";
                existing.Section = item.Section;
                existing.Label = item.Label;
                existing.DisplayOrder = item.DisplayOrder;
            }
        }

        await db.SaveChangesAsync();
    }
}
