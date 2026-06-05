# LifeNest UI Screen Bible

Date: 2026-05-26
Owner: UI Docs worker
Status: SANITIZED 80-SCREEN BIBLE - DISPATCHER ALIGNMENT NOTED
Last verification command: `node scripts\check-canon.mjs` - passed
Unresolved blockers: full router ownership plus product/legal/clinical/safeguarding approvals remain blockers. The mobile manifest exists, and the lightweight 80-route dispatcher is active for preview/QA.

## Canon Guardrails

- Women's wellness district name: Vively.
- Payment providers: Korapay and Paystack only.
- Monetization wording: Tips/Tipping only.
- Stores, products, facilities, and directories are not Tipping recipients.
- NextGen screens must avoid collecting unnecessary youth-sensitive data until policy is approved.
- Effective route status is separate from this product bible: 22 routes are scaffolded, 40 open planned route previews, and 18 remain review-gated placeholders.

## Screen Bible

| ID | Wave | Screen | Purpose | Required backend/policy surface |
| --- | --- | --- | --- | --- |
| S001 | Wave 1 | Splash / Launch | Confirm app readiness, maintenance, and auth bootstrap. | App config, version gate, offline state. |
| S002 | Wave 1 | Auth Welcome | Present sign-in and account creation entry points. | Auth availability, terms links, deep-link resume. |
| S003 | Wave 1 | Sign In | Authenticate returning users. | Auth errors, lockout copy, session refresh. |
| S004 | Wave 1 | Create Account | Register a new account with safe defaults. | Account creation, policy acceptance, rate limits. |
| S005 | Wave 1 | Verify Contact | Confirm email or phone before protected areas. | Verification delivery, retry window, expiry. |
| S006 | Wave 1 | Password Recovery | Recover account access without exposing identity details. | Recovery token flow, retry limits, expiry. |
| S007 | Wave 1 | Profile Setup | Capture display name, avatar, districts, and basic preferences. | Profile write API, upload limits, consent copy. |
| S008 | Wave 1 | District Picker | Let users choose starting districts. | District registry, NextGen entitlement, saved preference. |
| S009 | Wave 1 | App Shell / Home Tabs | Provide primary navigation and unread badges. | Route map, notification counts, auth expiry. |
| S010 | Wave 1 | Global Search | Search creators, content, directories, rooms, and storefronts. | Search ranking, filters, empty/error states. |
| S011 | Wave 1 | Notifications Inbox | Show routed notifications with read/delivery state. | Notification routing, deep links, delivery receipts. |
| S012 | Wave 1 | Deep Link Fallback | Resolve expired, unauthorized, or missing destinations. | Deep-link policy, auth fallback, safe error copy. |
| S013 | Wave 2 | Home Feed | Personalized mixed feed entry. | FYP ranking, content eligibility, moderation filters. |
| S014 | Wave 2 | For You Feed | Rank posts, rooms, creators, replays, and health content. | FYP ranking signals, explanation tags, suppression rules. |
| S015 | Wave 2 | Following Feed | Show content from followed creators and districts. | Follow graph, pagination, blocked-user filtering. |
| S016 | Wave 2 | Trending | Surface trending rooms, content, and replays. | Trending ranking, safety filters, stale-data state. |
| S017 | Wave 2 | Vively Home | Women's wellness district landing screen. | District feed, events, creators, content policy. |
| S018 | Wave 2 | ThriveMen Home | Men's wellness district landing screen. | District feed, creators, events, content policy. |
| S019 | Wave 2 | NextGen Home | Teen wellness district landing screen with guarded entry. | Parent/guardian policy, parental consent, safety routing. |
| S020 | Wave 2 | MedSphere Home | Healthcare professional district landing screen. | Directory summaries, health content review status. |
| S021 | Wave 2 | HerbalNest Home | Herbal wellness district landing screen. | Regulatory wording, product claim controls. |
| S022 | Wave 2 | FitCircle Home | Fitness and movement district landing screen. | District feed, events, creator eligibility. |
| S023 | Wave 2 | District Detail | Inspect district topics, rooms, creators, and storefronts. | District metadata, deep link target. |
| S024 | Wave 2 | Topic Detail | Follow a topic and view related content. | Topic taxonomy, content ranking, moderation filters. |
| S025 | Wave 2 | Creator Profile Preview | View creator identity, trust signals, and entry points. | Creator profile, verification state, Tips eligibility. |
| S026 | Wave 2 | Content Detail | Read or watch a content item with safe actions. | Content metadata, health content review, report action. |
| S027 | Wave 3 | Live Lobby | Browse live and scheduled rooms. | Live room index, reminders, entitlement checks. |
| S028 | Wave 3 | Live Room Viewer | Watch live video, chat, react, and send Tips where eligible. | Socket events, video metadata, Tips contract, moderation. |
| S029 | Wave 3 | Live Room Host | Host live rooms with controls and status. | Host entitlement, broadcast state, upload/network limits. |
| S030 | Wave 3 | Request To Speak | Ask to join the live stage. | Request queue, role claims, host decision events. |
| S031 | Wave 3 | Live Tipping Sheet | Send Tips to eligible recipients from a live room. | Korapay/Paystack payment intent, wallet ledger, receipt. |
| S032 | Wave 3 | Live Reconnect | Recover from socket, video, or auth expiry disruption. | Token refresh, reconnect events, entitlement recheck. |
| S033 | Wave 3 | Support Group Directory | Browse support groups with privacy-forward labels. | Group index, anonymity policy, crisis route. |
| S034 | Wave 3 | Support Group Detail | Review rules, schedule, moderators, and join state. | Group membership, role claims, privacy copy. |
| S035 | Wave 3 | Anonymous Support Thread | Participate in a thread with identity protection. | Participant hiding, moderator visibility, report events. |
| S036 | Wave 3 | Support Group Live Session | Attend group live support safely. | Live support events, crisis escalation, moderation. |
| S037 | Wave 3 | Support Moderator Queue | Review reports and participant safety signals. | Admin/moderator claims, routing, audit log. |
| S038 | Wave 3 | Replay Library | Browse saved live sessions and creator replays. | Replay index, entitlement, processing state. |
| S039 | Wave 3 | Replay Detail | Watch replay, transcript, metadata, and eligible Tips action. | Video metadata, transcript status, Tips eligibility. |
| S040 | Wave 3 | Replay Processing | Explain processing, failed, locked, and retry states. | Media processing queue, notifications, failure reason. |
| S041 | Wave 3 | Replay Locked | Show subscription, entitlement, or safety lock state. | Entitlement, moderation hold, deep-link fallback. |
| S042 | Wave 3 | Creator Studio Home | Show creator tasks, earnings summary, and next actions. | Creator eligibility, wallet summary, content metrics. |
| S043 | Wave 3 | Creator Content Manager | Manage posts, replays, uploads, and review states. | Upload limits, media metadata, health review status. |
| S044 | Wave 3 | Creator Scheduling | Schedule rooms, events, reminders, and replay settings. | Calendar, notification routing, video metadata defaults. |
| S045 | Wave 4 | Wallet Overview | Show balance, pending funds, and recent activity. | Ledger, reconciliation, auth expiry. |
| S046 | Wave 4 | Add Money / Payment Method | Start a secure payment using supported providers. | Korapay/Paystack availability, payment intent. |
| S047 | Wave 4 | Payment Provider Choice | Choose Korapay or Paystack when product policy exposes choice. | Provider status, fallback rules, neutral copy. |
| S048 | Wave 4 | Payment Status | Confirm pending, failed, successful, or under-review payments. | Webhook receipt, idempotency, reconciliation. |
| S049 | Wave 4 | Transaction Detail | Inspect ledger item, provider reference, and support route. | Ledger line, receipt, dispute route. |
| S050 | Wave 4 | Tips History | Review sent and received Tips. | Tips ledger, eligible recipients, settlement state. |
| S051 | Wave 4 | Payouts Overview | Track creator payouts and required actions. | Payout ledger, review state, limits. |
| S052 | Wave 4 | Payout Request | Submit payout request to eligible destination. | Payout eligibility, KYC status, review queue. |
| S053 | Wave 4 | Payout Review Status | Show review, approval, rejection, and resubmission steps. | Payout review, appeal path, notification routing. |
| S054 | Wave 4 | Storefront Directory | Browse stores without Tipping controls. | Store index, verification state, no-store-Tips enforcement. |
| S055 | Wave 4 | Storefront Catalog | Browse products and services for a storefront. | Catalog API, stock state, regulatory wording. |
| S056 | Wave 4 | Product Detail | Inspect product information and allowed claims. | Product metadata, herbal regulatory wording, report action. |
| S057 | Wave 4 | Cart | Review items, totals, and availability. | Cart state, inventory, pricing. |
| S058 | Wave 4 | Checkout | Complete purchase through supported payment flow. | Korapay/Paystack payment, order creation, receipts. |
| S059 | Wave 4 | Order Status | Track order, cancellation, and support state. | Order lifecycle, notifications, refund route. |
| S060 | Wave 4 | Consultation Directory | Browse available professionals and services. | Healthcare directory, verification, availability. |
| S061 | Wave 4 | Professional Profile | Review professional credentials and service options. | Verification state, directory metadata, booking policy. |
| S062 | Wave 4 | Book Consultation | Select time, reason, upload documents, and confirm. | Availability, upload limits, health content boundary. |
| S063 | Wave 5 | Consultation Detail | Track upcoming, active, completed, or cancelled consultation. | Booking lifecycle, messages, notifications. |
| S064 | Wave 5 | Video Consultation Lobby | Prepare for a video appointment. | Video session metadata, consent, device checks. |
| S065 | Wave 5 | Video Consultation Session | Join secure video consultation. | Video session token, clinical safety copy, retry. |
| S066 | Wave 5 | Prescription Detail | View prescription status without implying fulfillment. | Prescription lifecycle, clinician signature, cancellation. |
| S067 | Wave 5 | Healthcare Facility Directory | Browse hospitals, labs, and clinics. | Healthcare directories, verification, search ranking. |
| S068 | Wave 5 | Healthcare Facility Profile | Inspect services, location, verification, and contact paths. | Directory metadata, map/deep-link policy. |
| S069 | Wave 5 | Verification Submission | Submit professional, facility, or creator verification. | Upload limits, review queue, required documents. |
| S070 | Wave 5 | Verification Appeal | Appeal rejected or suspended verification. | Appeals contract, evidence uploads, reviewer SLA. |
| S071 | Wave 5 | Crisis Support | Route users to approved crisis assistance. | Crisis destination, escalation event, availability copy. |
| S072 | Wave 5 | Report Content | Report content, DMs, rooms, products, or profiles. | Moderation events, evidence uploads, notification. |
| S073 | Wave 5 | Moderation Case Detail | Review moderation state and user-facing outcome. | Case state, audit log, appeal eligibility. |
| S074 | Wave 5 | Admin Dashboard | Summarize queues for safety, payouts, verification, and content. | Admin dashboard scopes, audit events, export limits. |
| S075 | Wave 5 | Analytics Overview | Show platform and district health metrics. | Analytics aggregates, ranking inputs, privacy thresholds. |
| S076 | Wave 5 | Creator Metrics | Show creator growth, replay, room, and Tips metrics. | Creator analytics, payout correlation, ranking inputs. |
| S077 | Wave 6 | Settings | Manage account, security, privacy, and app preferences. | Profile settings, notification preferences, auth expiry. |
| S078 | Wave 6 | Privacy And Consent | Manage privacy, consent, blocked users, and data controls. | Consent records, DMs privacy, policy versioning. |
| S079 | Wave 6 | Parent/Guardian Consent | Request, confirm, revoke, or review consent for guarded flows. | Parent/guardian policy, parental consent audit. |
| S080 | Wave 6 | Direct Messages | Message safely with blocking, reporting, and routing states. | DMs contract, notification routing, abuse controls. |

## Cross-Screen Requirements

- Every screen must define empty, loading, error, offline, permission, auth expiry, and deep-link fallback states before release.
- Health content screens must distinguish education, discovery, consultation, and prescription surfaces.
- Financial screens must show pending/review states before showing final success.
- NextGen, parent/guardian consent, crisis, prescriptions, and herbal regulatory wording require policy review before final copy.
