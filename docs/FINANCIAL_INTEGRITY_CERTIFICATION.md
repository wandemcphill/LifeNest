# Financial Integrity Certification

Thread: AC - Financial Integrity Certification  
Certification date: 2026-06-05  
Scope: end-to-end audit of LifeNest money movement paths across payments, wallet ledger, protected transactions/escrow, creator appreciation, earnings, refunds, chargebacks, disputes, payouts, and worker retry behavior.

## Certification Verdict

**Conditional certification: WARNING / NOT FULL PRODUCTION FINANCIAL CERTIFIED.**

LifeNest has strong local and durable protections for many forward money movements:

- Payment webhook receipts are durable and duplicate-suppressed by provider/event id.
- Payment status transitions are monotonic and compare-updated in Prisma where available.
- Wallet ledger entries use business-key idempotency and hash-chain integrity.
- Protected escrow release uses release attempts, idempotency keys, release-pending recovery, and wallet settlement references.
- Creator appreciation uses a Prisma transaction and durable idempotency records.
- Payout preparation debits wallet balances and records payout/reversal lineage.

However, full production certification is blocked by reversal gaps:

- Refund and chargeback webhooks update payment status but do not automatically reverse wallet top-ups, direct wallet settlements, creator earnings, or released escrow settlements.
- Protected escrow refund/dispute resolution can mark escrow `refunded`, but no buyer refund ledger/provider refund orchestration was found.
- Payout preparation exists, but no real payout provider execution was found.
- Manual wallet credits and withdrawals do not require caller idempotency keys at the controller boundary.

## Production Readiness Score

**70 / 100**

Score rationale:

- + Strong webhook inbox, monotonic payment state, escrow release idempotency, wallet ledger hash/integrity checks, appreciation idempotency, and direct-test coverage.
- - Major deduction for refund/chargeback ledger reversal gaps.
- - Deduction for protected checkout using the synchronous payment initializer rather than the provider-backed live initializer.
- - Deduction for missing real payout execution.
- - Deduction for manual wallet credit/withdrawal duplicate risks without explicit idempotency requirements.

## Critical Defect Remediated During Certification

**Finding:** `PaymentService.initializePaymentProviderBacked()` checked only the in-memory transaction map before calling the provider. After a restart or on a second API pod, an existing persisted payment reference could be initialized again before the provider call was suppressed.

**Remediation applied:** the provider-backed initializer now checks persisted `PaymentTransaction.reference` before calling Paystack/Korapay and returns the durable transaction when the request matches the original intent.

**Residual risk:** first-time concurrent requests with the same new reference from two API pods can still race before either row is persisted. Full DB-first idempotency claiming before provider calls remains recommended.

## Money Flow Matrix

| Flow | Endpoint | Service | Queue/Worker | Source of Funds | Destination of Funds | Ledger Entries | State Transitions | Integrity Classification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Wallet top-up initialization | `POST /payments/intents` with `purpose=wallet_topup` | `PaymentService.initializePaymentProviderBacked` | None | External payment provider checkout | Pending LifeNest customer wallet credit | None at initialization | `PaymentTransaction: initialized` | PASS after persisted-reference hardening; WARNING for first-time cross-pod race |
| Wallet top-up paid webhook | `POST /payments/webhooks/:provider` | `PaymentService.processWebhook` -> `settlePaidTransaction` -> `WalletService.recordCredit` | Webhook inbox only | Provider-confirmed payment | Customer wallet | One customer credit, reason `manual_credit`, reference payment reference | `initialized -> paid`; webhook `processing -> applied` | PASS for duplicate/replay credit suppression |
| Wallet top-up refund/chargeback | `POST /payments/webhooks/:provider` refund/reversal/chargeback event | `PaymentService.processWebhook` | Webhook inbox only | Provider reversal | Should reverse customer wallet credit | No automatic reversal ledger found | `paid -> refunded` or `paid -> reversed` | FAIL |
| Manual wallet credit | `POST /wallets/:accountId/credits` | `WalletService.credit` -> `recordCredit` | None | Admin/manual operation | Customer wallet | One customer credit with generated reference | No external state | WARNING: no controller-level idempotency key; repeated calls can credit twice |
| Wallet debit/withdrawal | `POST /wallets/:accountId/withdrawals` | `WalletService.withdraw` -> `requestPayout` -> `transitionPayout(processing)` | None | Customer wallet balance | Pending payout lane | Debit withdrawal ledger | Payout `requested -> processing` | WARNING: balance cannot go negative, but repeated withdrawal calls use generated references |
| Payout preparation | `POST /wallets/payouts` | `WalletService.requestPayout` | None | Wallet balance | Payout record | Debit withdrawal ledger | Payout `requested` | PASS when caller supplies stable reference; WARNING otherwise |
| Payout failure/cancel reversal | `POST /wallets/payouts/:payoutId/transitions` | `WalletService.transitionPayout` | None | Failed payout hold | Wallet balance restored | Credit reversal ledger, reason `refund`, reference `payoutReference:reversal` | `processing -> failed/cancelled` | PASS for single reversal entry |
| Payout paid transition | `POST /wallets/payouts/:payoutId/transitions` | `WalletService.transitionPayout` | None | Prepared payout | External bank/provider, implied | No external transfer ledger beyond payout debit | `processing -> paid` | WARNING: no real payout provider execution found |
| Direct consultation payment | `POST /payments/intents` with `purpose=consultation` | `PaymentService.initializePaymentProviderBacked`; webhook settlement via `WalletService.settlePayment` | Webhook inbox only | Provider-confirmed payment | Platform and professional wallet split | Platform credit 40%, recipient credit 60% | `initialized -> paid` | PASS for direct provider-backed path; refund/chargeback reversal FAIL |
| Protected consultation/escrow checkout | `POST /protected-transactions/checkout` | `ProtectedTransactionsService.checkout` | None | Provider checkout expected | Escrow hold | No wallet ledger at checkout | Escrow `awaiting_payment`; payment `initialized` | WARNING: service uses synchronous payment initializer, not provider-backed live initializer |
| Escrow funding webhook | `POST /payments/webhooks/:provider` | `PaymentService.processWebhook` -> registered protected settlement handler -> `ProtectedTransactionsService.handlePaidPayment` | Webhook inbox only | Provider-confirmed payment | Escrow held state | No wallet settlement yet | Escrow `awaiting_payment -> funded_held` | PASS for duplicate webhook suppression and retryable funding |
| Escrow release | `POST /protected-transactions/:id/release` | `ProtectedTransactionsService.release` -> `releaseUnlocked` -> `WalletService.settlePayment` and `recordEscrowProtectionFee` | Timeout/recovery sweep can resume | Escrow held principal | Provider/creator/store/professional plus platform escrow fee | Platform settlement credit, recipient settlement credit, escrow fee platform credit | `funded_held -> release_pending -> released` | PASS for idempotency and replay; guarded by release attempts |
| Escrow auto-release | `POST /protected-transactions/timeouts/run` or scheduler domain queue | `ProtectedTransactionsService.runTimeoutSweep` -> `release(auto_release)` | `protected-transaction-timeouts` scheduler/worker | Escrow held principal | Recipient plus platform fee | Same as escrow release | `funded_held -> release_pending -> released` | PASS for idempotent references and release-pending recovery |
| Escrow release recovery | Internal recovery after stale `release_pending` | `ProtectedTransactionsService.recoverReleasePendingEscrow` | Timeout sweep | Existing release-pending escrow | Recipient plus platform fee | Same references replayed through wallet idempotency | `release_pending -> released` | PASS |
| Escrow dispute open | `POST /protected-transactions/:id/disputes` | `ProtectedTransactionsService.openDispute` | None | No new funds | Escrow remains held | None | `funded_held -> disputed` | PASS; blocks release |
| Escrow resolved release | `POST /protected-transactions/disputes/:disputeId/transitions` with `resolved_released` | `ProtectedTransactionsService.transitionDispute` -> `release(admin_override)` | None | Escrow held principal | Recipient plus platform fee | Same as release | `disputed -> funded_held -> released` | PASS |
| Escrow resolved refund/split | `POST /protected-transactions/disputes/:disputeId/transitions` with `resolved_refunded`/`resolved_split` | `ProtectedTransactionsService.transitionDispute` | None | Escrow held principal | Should return to buyer or split | No buyer refund ledger/provider refund found | `disputed -> refunded` | FAIL |
| Provider refund API methods | No controller endpoint found | `PaystackProvider.createRefund`, `KorapayProvider.createRefund` | None | Provider transaction | Provider refund object | No LifeNest ledger write | Provider API call only if invoked | WARNING: adapters exist but orchestration absent |
| Chargeback/reversal webhook | `POST /payments/webhooks/:provider` | `PaymentService.processWebhook` | Webhook inbox only | Provider reversal | Should claw back credited funds | No automatic reversal ledger found | `paid -> reversed` | FAIL |
| NestReel appreciation | `POST /tipping/appreciations` | `TippingService.sendAppreciation` | None | Sender customer wallet | Platform fee and creator earnings hold | Sender debit, platform fee credit, creator earnings entry | Appreciation accepted and idempotency row stored | PASS for duplicate/replay; WARNING for payout of held earnings not audited here |
| Creator earnings | Created by appreciation | `TippingService.sendAppreciation` | None | Appreciation gross amount | Creator earnings hold | `CreatorEarningsEntry`, no immediate creator wallet credit | Earnings status `pending` with hold | WARNING: earning realization/payout path not found in this audit |
| Provider earnings | Direct/escrow consultation settlement | `WalletService.settlePayment` via payment/escrow release | Timeout sweep for escrow recovery | Provider-confirmed direct payment or escrow hold | Professional wallet | Recipient 60% credit, platform 40% credit | Settlement recorded/replayed by reference | PASS for duplicate settlement; refund reversal FAIL |
| Legacy NestPulse tip/boost coins | `POST /nestpulse/reels/:reelId/actions` | `NestPulseService.recordAction` | None | NestPulse coin balance | Creator/platform coin balances | Coin ledger only, not wallet money ledger | Action accepted/blocked | WARNING: virtual coin accounting, not certified as cash movement |
| Wallet transfer | No runtime endpoint found | None found | None | N/A | N/A | None | N/A | FAIL if product requires wallet-to-wallet transfers; otherwise out of scope/not implemented |

## Required Questions

| Question | Answer | Classification | Evidence |
| --- | --- | --- | --- |
| Can one webhook credit twice? | For wallet top-up and protected funding, duplicate provider event ids are suppressed and different success event ids reuse wallet ledger references. | PASS | `PaymentWebhookReceipt` unique provider/event id; `WalletService.recordCredit` and `settlePayment` idempotent by reference/business key |
| Can one payment initialize twice? | Same-process and persisted-reference retries are now suppressed before provider calls. Fresh concurrent same-reference first-time requests across pods can still race before persistence. | WARNING | Critical hardening added to check persisted `PaymentTransaction.reference`; no DB-first claim before provider call yet |
| Can one escrow release twice? | A completed release returns the existing released transaction/accepted attempt; concurrent release-pending blocks duplicate settlement; wallet references replay safely. | PASS | `EscrowReleaseAttempt.idempotencyKey` unique; release-pending recovery; `WalletService.settlePayment` reference idempotency |
| Can one appreciation create duplicate earnings? | Same idempotency key returns prior response; conflicting reuse fails; durable transaction writes idempotency row, tip, earnings, and ledgers together. | PASS | `AppreciationIdempotencyRecord.key` unique; Prisma transaction in `TippingService.sendAppreciation` |
| Can one refund produce negative balances? | No automatic refund ledger was found, so it does not create negative balances directly. The real issue is the opposite: refunded/reversed payments do not unwind prior credits. | FAIL | Refund webhook maps payment status to `refunded`; no wallet reversal logic found |
| Can one chargeback bypass ledger protection? | Yes. Chargeback/dispute events can mark payment `reversed` without reversing wallet top-up, direct settlement, creator earnings, or released escrow ledger effects. | FAIL | Payment state machine handles `reversed`; no clawback ledger path found |
| Can one worker retry create duplicate money? | Escrow release recovery and webhook retry paths use idempotency references and durable receipts, so retry duplication is controlled for forward settlements. | PASS with caveat | Protected release recovery and wallet settlement replay tests exist; reversal flows remain incomplete |

## Flow-by-Flow Integrity Notes

### Payment Initialization

Status: **WARNING**

- `POST /payments/intents` uses provider-backed initialization.
- Same-process duplicate references are checked before provider calls.
- Certification patch added persisted-reference lookup before provider calls.
- Residual issue: no DB-first idempotency claim is inserted before the external provider call, so simultaneous first-time duplicate references can still race across API pods.
- Protected checkout still calls `PaymentService.initializePayment()` synchronously, which uses the local initializer rather than `initializePaymentProviderBacked()`.

### Webhooks

Status: **PASS for duplicate/replay; FAIL for reversal settlement**

- Duplicate webhook event ids are suppressed by durable receipt key.
- Retryable webhooks can resume after interrupted processing.
- Payment state is monotonic: late failures cannot regress paid/refunded/reversed states.
- Refund/chargeback/dispute events map to `refunded`/`reversed`.
- Missing: reversal ledger orchestration after prior money was credited or released.

### Wallet Ledger

Status: **PASS for ledger integrity; WARNING for manual operations**

- Wallet entries enforce positive amounts.
- Debits cannot create negative available balances.
- Ledger entries include previous hash and entry hash.
- Business-key dedupe prevents duplicate durable ledger rows after state loss.
- Manual credit and withdrawal endpoints do not require idempotency keys, so repeated admin/user requests can create repeated money movements.

### Protected Escrow

Status: **PASS for release; FAIL for refund/chargeback completion**

- Funding holds escrow without wallet settlement.
- Release gates include challenge/PIN/QR/admin/auto-release policy.
- Open disputes freeze release.
- Release writes settlement and escrow fee with stable references.
- Release-pending recovery resumes interrupted settlement safely.
- Refund resolution marks escrow `refunded` but does not show buyer refund ledger/provider refund execution.
- Chargebacks after escrow release are not clawed back in wallet ledger.

### Appreciation and Creator Earnings

Status: **PASS for creation; WARNING for earnings payout lifecycle**

- Appreciation rejects unsafe recipients/content and insufficient funds before wallet mutation.
- Sender debit, platform fee credit, tip receipt, creator earnings, audit, outbox, and idempotency row are wrapped in a Prisma transaction.
- Same idempotency key with same request returns original result.
- Same idempotency key with different request fails closed.
- Creator earnings are created as held earnings; this audit did not find a complete earnings release/payout path.

### Payouts

Status: **WARNING**

- Payout request debits wallet and creates payout.
- Failure/cancel creates one reversal credit.
- Repeated references replay safely.
- No real bank/payment provider payout execution was found.
- Payout `paid` state can be transitioned by API/admin flow, but provider-backed disbursement evidence is not present.

## Critical Findings

| Severity | Classification | Finding | Production Impact | Required Remediation |
| --- | --- | --- | --- | --- |
| Critical | FAIL | Refund/chargeback webhooks do not reverse wallet or escrow ledger effects. | Users/providers can retain credited funds after provider reversal. | Add reversal ledger orchestration for wallet top-ups, direct settlements, appreciation earnings, escrow releases, and provider payouts. |
| Critical | FAIL | Escrow `resolved_refunded`/`resolved_split` marks escrow refunded without buyer refund ledger/provider refund execution. | Escrow can appear refunded operationally while money is not returned. | Add escrow refund accounting and provider refund execution with idempotency. |
| High | WARNING | Provider-backed initialization still lacks DB-first claim before external provider call. | Fresh concurrent duplicate references can race across pods. | Insert durable idempotency claim before provider calls or use a transaction-bound initialization row/lease. |
| High | WARNING | Protected checkout uses synchronous/local payment initializer, not provider-backed live initialization. | Protected checkout may not exercise real provider initialization path. | Convert protected checkout payment intent creation to the provider-backed path with DB-first idempotency. |
| High | WARNING | Payout execution is preparation-only; no real payout provider integration found. | Payout `paid` state can lack provider disbursement proof. | Add provider payout adapter, idempotent payout execution, and provider receipts. |
| Medium | WARNING | Manual wallet credits and withdrawals can be repeated without caller idempotency. | Operator/user retries can duplicate money movement. | Require idempotency key/reference at controller boundary for credit/withdrawal. |
| Medium | WARNING | Creator earnings hold is created, but earnings release/payout lifecycle was not found. | Appreciation recipient earnings may be operationally incomplete. | Add/verify earnings maturity, release, and payout ledger path. |
| Medium | PASS | Webhook duplicate suppression and retry recovery are materially strong. | Reduces replay storms and interrupted worker risk. | Keep tests and extend to reversal workflows. |
| Medium | PASS | Escrow release duplicate settlement protection is materially strong. | Reduces double-release risk. | Keep release-pending recovery and idempotent references. |

## Certification Summary By Path

| Path | Certification |
| --- | --- |
| Wallet top-up forward credit | PASS |
| Wallet top-up refund/chargeback | FAIL |
| Wallet manual credit | WARNING |
| Wallet withdrawal/payout preparation | WARNING |
| Direct consultation payment settlement | PASS forward, FAIL reversal |
| Escrow creation/funding | PASS |
| Escrow release | PASS |
| Escrow refund | FAIL |
| Escrow dispute release | PASS |
| Escrow dispute refund/split | FAIL |
| NestReel appreciation | PASS creation |
| Creator earnings payout lifecycle | WARNING |
| Provider earnings settlement | PASS forward, FAIL reversal |
| Refund webhooks | FAIL for ledger effects |
| Chargebacks/reversals | FAIL for ledger effects |
| Wallet transfers | FAIL/not implemented |
| Payout provider execution | WARNING/not found |
| Ledger writes/hash/idempotency | PASS |

## Launch Boundary

Safe to launch only if all of the following are true:

- Refunds, chargebacks, and escrow refunds are operationally disabled or manually reconciled outside the app.
- Payouts are treated as prepared/internal review records, not real provider disbursements.
- Manual wallet credit/withdrawal access is tightly restricted.
- Operators monitor reconciliation reports and wallet ledger integrity after every provider reversal.

Unsafe to claim:

- Full financial integrity under provider refunds.
- Full chargeback safety.
- Fully automated escrow refunding.
- Fully provider-backed protected checkout.
- Real payout completion.
- Wallet transfer support.

## Recommended Remediation Before Full Certification

1. Add `FinancialReversal` or equivalent durable reversal orchestration keyed by provider event id and payment reference.
2. On refund/chargeback, reverse wallet top-up credits with a refund ledger entry.
3. On refund/chargeback after direct settlement, reverse platform and recipient settlement entries or open a clawback liability ledger.
4. On escrow refund, execute provider refund and buyer refund ledger state, then transition escrow.
5. On escrow chargeback after release, create platform/provider liability or clawback entries.
6. Add DB-first idempotency claim for provider initialization before external provider calls.
7. Convert protected checkout to provider-backed initialization.
8. Require idempotency keys on wallet credit, withdrawal, and payout controller paths.
9. Add real payout provider execution and receipt ingestion.
10. Add tests for refund-after-wallet-top-up, chargeback-after-escrow-release, duplicate refund webhook, and payout retry/provider replay.
