# Terrivant

Terrivant serves an East Bay project map, a trade partner directory, a source monitor and private subscriber workspaces on Vercel. Two public records are identified by agency reference. Only paid accounts and the authenticated owner receive the explorer bundle and full feed.

## Operations

Run `npm ci` and `npm test` with Node 24 or newer. Serve `public/` with Vercel Functions. An encrypted inventory lives outside the static output. The signed review importer accepts newer revisions from the private editorial service. It cannot grant user access. The monitor checks the configured sources twice hourly and retains the last good results on failures. If a check is over 35 minutes old, a visitor to the map or Bid watch starts an additional background check under a shared lease. Review /api/health and /signals for freshness. A board listing by itself never proves subcontractor eligibility. Source links and issuer addenda take priority.

To rebuild an inventory after a member module or catalog change, supply the original approved private client source files in a client subdirectory and feed.json, matches.json and initial.json in a private input folder outside this repo. Generate enrichment.json with `node scripts/extract.mjs /path/to/private/input`. Add the curated bidder-evidence.json array with projectId, name, role, note, source and asOf. A contractor solicitation needs a matching primeDeadline. Add quoteDeadline only for an explicit contractor request with a time zone. Renewal requires a fresh source check within seven days. Keep supporting documents in the private input folder. Include corrections.json as an array of reviewed changes with id, ref, before and fields. A change applies only while the original record and procurement match. Run `node scripts/seal.mjs /path/to/private/input` with TV_CATALOG_V3 set through your secret manager. Never commit raw inventory, signed checkout URLs, customer data or credentials.

## Deployment settings

Use separate environments for production and testing. The production app uses APP_URL, TV_BRIDGE, TV_SESSION, TV_CATALOG_V3, CRON_SECRET and private BLOB_READ_WRITE_TOKEN. The signed-in owner can open /api/start via the private editorial gateway. Sessions expire after 12 hours. No email provider is needed for owner access. A short-lived TV_SANDBOX_CHECKOUT, if supplied, is visible exclusively to that owner and never provisions an entitlement.

Email sign-in and opt-in alerts require RESEND_API_KEY and ALERT_FROM on a verified sender domain. The daily worker processes verified opt-in trial and paid accounts during the 7 a.m. hour Pacific with retries, a provider idempotency key and a signed one-click unsubscribe. Email is optional. Free users can save their filter on their device.

## Payments and Billing

Stripe's hosted Checkout plan uses a USD 99 monthly subscription or an optional USD 990 annual subscription, automatic Stripe Tax, a verified customer binding, flexible billing, and a hosted customer portal. Checkout uses a single account-bound customer and stable idempotency keys. The server checks the subscription's latest paid invoice and period, exact price, customer, ownership and status after webhooks and returns. Only confirmed active subscriptions unlock the workspace. Test credentials cannot enable production checkout.

In a dedicated test environment use a restricted Stripe key, a matching recurring price and webhook secret in STRIPE_SECRET_KEY, STRIPE_PRICE_ID and STRIPE_WEBHOOK_SECRET. Use a separate live configuration only after launch approval. Point Stripe at /api/webhook for checkout.session.completed, customer.subscription events, customer.deleted, invoice.paid, invoice.payment_failed, invoice.payment_action_required, invoice.voided and invoice.marked_uncollectible. Use the default customer portal with payment method changes, invoice history and cancellation at period end. Configure tax registrations for applicable jurisdictions separately. Verify renewal, failed invoices, cancellation, stale events, access expiration and email receipt in a sandbox before activating live checkout.

## Optional Supabase backend

Before switching from private Blob storage, deploy sql/terrivant.sql in a dedicated Supabase project. Store the SHA-256 digest of a new high-entropy server key in terrivant.server_keys through a secure parameterized connection. Keep its raw value exclusively in TV_DB_KEY. Copy current records with their logical keys, preserve user profiles and verify counts and versions before the cutover. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY with TV_DB_KEY on the server together. Revoking the server digest disables access. Never expose privileged keys in browser assets.

## Sandbox verification

TV_SANDBOX_LINK is an optional reusable Stripe test link displayed only to the signed-in owner. TV_SANDBOX_WEBHOOK signs the separate /api/sandbox-events receiver. This receiver only accepts sandbox events, saves the latest event identifier, type and timestamps, and cannot write member entitlements. The production webhook and its signing secret remain separate.

## Terrivant integration review

The Stripe planner recommended hosted Checkout for the web, a flat monthly price without a trial, the customer portal for billing changes and Stripe-managed recovery for failed payments. The two free records are separate from the subscription. The sandbox uses the business website information services category, exclusive pricing and Stripe Tax. A sample address is for sandbox use only. No tax registration is assumed.

The sandbox test link works through the connected Stripe account. For a newly generated Checkout Session, set STRIPE_SANDBOX_KEY as a sensitive server-only environment variable on Terrivant in Vercel and redeploy. Prefer a sandbox restricted key that can read prices and create Checkout Sessions. TV_SANDBOX_PRICE is preconfigured. The owner account screen offers a fresh test checkout when this key is present. It rejects live keys. The public plan stays closed.

Before live release, validate customer sign-in, production tax settings and the sender domain. Configure failed-payment recovery and confirm a renewal, card decline and end-of-period cancellation with the complete signed-in account flow. Verify the customer can only manage their own subscription and that no duplicate attempt creates a second subscription. The test link and test webhook never grant access.


## Find Work

The public API returns the same two approved agency references as the map. A free passkey account syncs preferences, followed companies and saved examples. It can also accept an invitation issued for its own account code. A verified owner or active Professional subscription is required to load the full catalog or create a team. A board has five seats including the creator. A guest receives only the tasks shared on that board. Invitations expire and are explicitly accepted. No invitation emails are sent. Browser passkeys require user verification and are scoped to APP_URL. They do not bind a billing email.

The morning brief ranks up to six projects and upcoming dates. The additive relevance score has a ceiling of 100. A text match weighs more than a trade inferred from a project type. A plan holder, conference attendee or prequalified firm is never counted as a submitted bidder. Review each issuer record. A date for a prime bid is separate from a subcontractor cutoff. New and changed items use a 30-day window and the board history keeps the latest 500 changes. Retained listings from a failed board stay stale unless an official individual notice was rechecked.

Reports run locally in the browser. CSV and calendar downloads use the current filters. Print or save the weekly brief as PDF for a shorter report. Direct links include /find-work?view=early, /find-work?view=changes, /find-work?view=firms, /find-work?view=reports and /team. Sign in through /api/start to access the full owner experience.


## Launch checks

The homepage is at / and the city map is at /map. The old trade query at / still forwards to the map. Public sample files are separate from paid search results. To smoke-test, run npm test, check /api/health, and verify that an anonymous /api/work request returns only the two examples and that /api/invitations rejects anonymous access.

The seven-day trial uses a verified email session and starts only on explicit request. It cannot renew automatically. Trial records use private conditional storage keyed by account ID, separate from Stripe. Free passkey profiles retain preview access. Find Work, the map and opt-in alerts use up to ten fixed catalog projects. New trials can choose a trade and community. The server ranks source matches once and saves the selected identities alongside the two examples. Existing trials retain their selection. A closed or replaced file leaves a vacancy. Map counts and stage totals include the rest of the catalog without disclosing individual files.

The trial endpoint checks prior use by account and recognized mailbox aliases. It sets a signed 30-day browser cookie that survives logout. Existing sessions, sign-in and purchases are separate from trial eligibility. This discourages repeat trials but does not identify individuals across browsers. No blanket IP ban applies. Confirm email delivery on the verified sender before opening registration.

STRIPE_ANNUAL_PRICE_ID optionally enables the annual choice alongside STRIPE_PRICE_ID. Verify the USD amount, billing period, automatic tax, webhook, customer portal and renewal behavior in a dedicated test environment before enabling billing. Retain configured price IDs while subscriptions use them. The owner sandbox does not grant access.

## Contractor invitations and coverage

A verified user can propose a trade invitation at /submit. The reviewer checks the original public notice, trade package, recipient, eligibility, addenda and exact Pacific cutoff before approval. Review again within seven days. Withdrawal, a passed deadline or an expired review removes the listing. Monitor listings take precedence over matching submissions. Pending work and the submitter account ID remain private.

The server opens the encrypted field review with TV_FIELD_REVIEW_3. If the latest authenticated snapshot cannot be read, the server tries the previous snapshots with their corresponding keys. Keep all keys separate from the encrypted files and out of the public bundle. Site positions require the same city and address, and project notes require the same identifier, source, city and project title. When a supplement is tied to a dated board listing, its URL, ID and published day must still match. Withdrawals, conflicting dates and stale notices suppress those entries. Parcel points are approximate. Driving distances use OSRM routes between community reference points with OpenStreetMap data. Saved boundaries stay in the browser.

Daily and priority alerts require separate consent. The scheduler checks sources at minutes 7 and 37, then checks priority events at minutes 13 and 43. Priority receipts and daily delivery records are separate. Only opted-in accounts with active access qualify. Inspect /api/health for the scheduled source count, completed checks, live trade cutoffs, names by role, mapped sites and documented quantities. The cutoff total is the sum of catalogCutoffs and boardCutoffs. Company referrals and planning staff are distinct from assigned project leads.

In Find Work, the Confirm quote times filter lists active solicitations without a published subcontractor time. The openTimeChecks field counts distinct projects and openTimeFirms counts the distinct contractors per project. Neither adds a cutoff to the calendar. The inquiry is formatted on the device and opens the user’s mail application only on request. The Companies with leads filter groups documented contacts by firm and keeps office referrals separate from project assignments.

A restricted subcontract proposal counts only when its reviewed RFP explicitly requires pricing. The verified time must match a fresh listing on its Pacific date. The priceProposal record requires instructions, a primary source and an eligibility warning. Review expires after seven days. A changed date, new addendum flag, failed detail check or disputed listing suppresses the deadline. The restrictedProposals field is a subset of the cutoff total.

The Trade deadlines and Confirm quote times views can download separate CSVs. They recheck source dates and eligibility when the file is created. A single invitation with multiple recipients stays on one row. The contact list leaves time fields empty and does not generate calendar events. Both exports use only the records returned for the current access level. The company office column is a referral for questions. Invitation contacts come from the individual request or its matching, project-specific record.

Company search can match older contact records when the full company name and the role source agree. The contact panel distinguishes company roles from project assignments. Where a notice directs all communication through its portal, set portalOnly and supply the issuer procurement page. The contact panel and reports then point to that page.

The TV_ASSIGNMENTS_2 server key opens private/assignments-2.bin. Version 1 remains available as a fallback. Each edition contains the complete supplement. Use the first authenticated edition only. Apply these additions only to a review with the same date. Preserve existing roles and source restrictions when combining files. An older contact becomes a named assignment only when its published label, role, source and contact details match the reviewed record. Shared office numbers remain labeled as such. A named role alone does not establish purchasing authority. Portal instructions take priority over individual contact routes. Where a district prescribes a specific submission procedure, set portalOnly and noticeOnly together. Link the district instructions and supporting documents without providing an outreach shortcut.

Confirm quote times also includes conflicting trade notices. Leave both candidate times out of the calendar and the timing request CSV. A reviewed contractor plan room contributes a quote deadline only while the listing, owner notice, eligibility and earlier contractor time still match. The roomConfirmations and restrictedProposals figures are included in the cutoff total. Recheck dated evidence after changes and before its review expires.

### Contact routing and pricing evidence

TV_PROJECT_CONTACTS_1 opens the independent project contact supplement at private/project-contacts-1.bin. It is additive after the current assignment edition. Check the project, source and site address before applying a contact. Keep the key in the production environment. Never include the plaintext in the public build. The team referrals filter prepares a question locally. It does not send email. Report contacts and directory referrals cannot qualify as decision-makers. The referralOnly, reportOnly, otherPublishedContacts and noPublishedContact totals partition the active project catalog.

The pricing total includes restricted subcontract proposals. Use verifiedTradeCutoffs for the count that excludes those proposals. The DBE Journal and California SBA SUBNet indexes provide leads with dates only. Keep individual trade pricing out of calendar exports until a separate solicitation establishes the time. Caltrans jobs from Bay Cities require a unique contract and city match on the same Pacific day, with the plan room time preceding the prime schedule.

### Trade quote verification and research updates

The production secret TV_PROJECT_CONTACTS_2 opens private/project-contacts-2.bin. This edition includes the earlier supplement. The loader tries the previous version only if the new edition is unavailable or incompatible. Keep filing contacts, directory name matches and people on site walk sheets separate from confirmed decision-makers.

The homepage, Trade deadlines link, Find Work verified filter and marketQuoteCount all count current trade cutoffs only. All pricing also shows attendance-restricted proposals. Confirm quote times groups missing or conflicting notices by contractor. Its CSV deliberately leaves both time fields empty and includes the supporting links. Check the notice before contacting anyone. No follow-up is sent automatically.

The two contractor tables with published advance-time rules require an identifiable local project, a single unexpired Pacific bid time and the stated submission instructions. Other contractor schedules need independent trade evidence. Brookside requires the county listing, the project detail, the Small Business Exchange index and the contractor’s pricing request. The additional Construction Bid Source link was checked manually on December 21, 2026. Its automated requests were denied. The index publication date never supplies a cutoff. The Rados entry for EBMUD 2182 requires confirmation directly from the estimator. Conflicting years stay out of calendars. The Overaa estimator and optional Brentwood conference require agreement between the contractor list and the linked project page. A site walk is never a pricing deadline.

The production contact supplement TV_PROJECT_CONTACTS_3 opens private/project-contacts-3.bin. This edition includes the earlier supplements. Older filings identify a role at the time of review and require reconfirmation. Property referrals, permit counters and report authors never establish bidding or purchasing authority. Keep plaintext, keys and private invitations out of the repository.

Monitoring editions 17 and 18 add Beals Martin, the Compliance News journal and two Alameda County GSA checks. An active county materials RFQ can enrich an existing listing only when its identity and date match and both county pages agree to the minute. Its agency deadline is separate from subcontractor pricing. Trade journal dates remain unconfirmed until a contractor supplies an actual cutoff.

In Find Work, use the recipient’s action to copy a verified cutoff or record a reply privately in My Bids. Blank and disputed trade times start empty. A copy is a user-reviewed snapshot. Later changes to a public notice do not update a private calendar. Private records do not count toward shared coverage.

## Contractor launch checks

Monitor edition 19 reads legacy municipal tables and the responsive bid status panels used by Dublin and Danville. An unfamiliar status panel fails its check. Time-sensitive bid dates remain separate from contractor quote deadlines.

A new trial ranks current files once, including when no filters are selected. Ineligible examples can be replaced only during that initial selection. If a requested combination has no qualifying project, the customer can change filters without using a trial. Sign-in and welcome links carry the selection. Project saves use IDs across the map and Find Work, including a transition from trial to paid.

While checkout is unavailable, a verified email account can explicitly request one email when Professional opens. This does not enable alerts, start a trial, create a Stripe customer or send a message. A customer can withdraw the request in Account. Only the signed-in owner can see the list in Account under Professional launch requests. Refresh before contacting anyone, use the request only for that single availability notice and remove it after sending. Requests are in private conditional storage under professional/requests. There is no public email directory or automatic campaign.

Production uses the existing private storage configuration. If enabling the optional Supabase adapter, use the updated sql/terrivant.sql definition, including the priority-only preference filter.
## Page traffic

Run `node scripts/traffic.mjs` locally with VERCEL_ORG_ID, VERCEL_PROJECT_ID and a read-authorized VERCEL_TOKEN in the environment. The report totals successful GET requests for eight production pages during the last 24 hours. You can also pass an exported Vercel Observability query response as the first argument. Repeats and bots count. This does not measure individual visitors, conversions or unique sessions. No client tracking script, new API route, paid add-on or deployment token is needed on the website.

## Trade guides, alert frequency and acquisition reporting

Edit the evergreen checklists in `scripts/trade-guides.mjs`, then run `node scripts/build-trades.mjs`. Commit the generated HTML, home links and sitemap together. `node scripts/build-trades.mjs --check` verifies the checked-in pages. Quote cards use the limited public examples from `/api/preview`. A project can appear in several guides. No guide adds to the project count. A missing or expired example leaves the evergreen checklist and Find Work link available.

The existing daily cron also checks weekly preferences on Mondays in the 07 Pacific hour. An enabled legacy preference remains daily. Priority delivery is independent. The unsubscribe link disables both. No separate task, provider credential or address import is needed.

Link to a public guide using one approved `utm_source` value from `linkedin`, `group`, `partner`, `sample`, `search` or `other`. The tab retains only the source category and timestamp for two hours. Its value is editable before work-email verification. No source is inferred from an untagged visit. First observed verified source is used within the reporting window. The owner-only Account report counts distinct pseudonymous accounts, including first observed availability requests, trials and live positive paid invoices observed after successful reconciliation. Each event is counted once per account, including after a request is withdrawn. Check the current request list before any permitted communication. These totals are directional, include returning accounts and do not establish attribution, delivery, ongoing MRR or current consent. No email, URL or third-party identifier is stored in the report. The private store drops records older than 365 days on subsequent writes and hides them immediately from queries. Writes are best effort and capped at 5,000 records. The account, trial, payment and permission flows remain independent of reporting.
