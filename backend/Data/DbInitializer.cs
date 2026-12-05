using CdrAttorneys.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace CdrAttorneys.Api.Data;

public static class DbInitializer
{
    public static async Task SeedAsync(AppDbContext db)
    {
        if (!await db.PracticeAreas.AnyAsync())
        {
            db.PracticeAreas.AddRange(
                new PracticeArea
                {
                    Slug = "corporate-commercial-law",
                    Title = "Corporate & Commercial Law",
                    Summary = "Company formation, shareholder and partnership agreements, mergers and acquisitions, and day-to-day commercial advisory for businesses in Johannesburg.",
                    Description = "From company formation and shareholder agreements to mergers and acquisitions, we deliver corporate and commercial law services that give Johannesburg businesses a clear commercial footing.",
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
                new PracticeArea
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
                new PracticeArea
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
                new PracticeArea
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
                }
            );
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
    }
}
