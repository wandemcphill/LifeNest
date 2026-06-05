# Discovery Core Marketplace

`GET /api/discovery/marketplace` is the trust-first marketplace discovery surface owned by `DiscoveryCoreController` and `DiscoveryCoreService`. It extends the existing search stack by using `MedicalSearchService.searchApprovedDocuments()`, which indexes approved medical entities into `SearchService`, then blends those results with verified storefronts, approved products, and recommendation rails.

This endpoint does not replace healthcare, escrow, moderation, verification, payment, or protected-transaction systems. It consumes their public signals and presents discovery cards. Healthcare cards are discovery-only. Escrow is advertised only when a real hold/release lifecycle is available. Moderation safety is a required visibility signal, not a new moderation workflow.

## Route

- Method: `GET`
- Path: `/api/discovery/marketplace`
- Controller route before global prefix: `/discovery/marketplace`
- Auth: requires the normal JWT global auth guard unless the route is explicitly made public later.
- Shared route constant: `API_ROUTE_GROUPS.discovery.marketplace`
- Mobile mirror: `LifeNestApiEndpoints.discoveryMarketplace`
- Ranking version: `discovery-core-v1`

## Query Params

All query params are optional. The service returns an empty `query` when no search text is supplied and defaults `limit` to `30`.

| Param | Aliases | Type | Semantics |
| --- | --- | --- | --- |
| `q` | `query` | string | Search text, trimmed and capped at 160 characters. Used for text matching and semantic keyword ranking. |
| `district` | | string | Filters matching district where the source card exposes district metadata. Also scopes recommendation candidates. |
| `type` | | string | Filters card kind or compatible aliases. Supported card kinds are `provider`, `pharmacy`, `storefront`, `healthcare_worker`, `wellness_provider`, `healthcare_service`, `product`, `room`, and `replay`. Accepted aliases include `professional`, `hospital`, `laboratory`, `lab`, and `service`. |
| `providerCategory` | `category` | string | Filters by provider category, card category, or tags. |
| `lat` | `latitude` | number | Latitude for geo ranking. Used with `lng` or `longitude`. |
| `lng` | `longitude` | number | Longitude for geo ranking. Used with `lat` or `latitude`. |
| `radiusKm` | `radius` | number | Positive geo radius, capped at 100 km. Applied when distance is known. |
| `minPrice` | | number | Minimum product/service price. Non-negative values only. |
| `maxPrice` | | number | Maximum product/service price. Non-negative values only. |
| `escrowAvailable` | | boolean | Requires cards whose trust envelope says escrow is available from protected-transaction policies or card-level protected-transaction signals. |
| `protectedCheckout` | | boolean | Requires cards with secure checkout through storefront/payment rails. This is not the same as escrow. |
| `verifiedOnly` | | boolean | Requires `trust.verified === true`. Also emits the trust-filter analytics event. |
| `emergencyProviders` | `emergency` | boolean | Requires emergency availability inferred from tags such as `emergency`, `urgent`, `tonight`, or `24/7`. |
| `homeVisits` | | boolean | Requires home-visit availability inferred from tags. |
| `remoteConsultations` | | boolean | Requires remote consultation availability inferred from tags. |
| `specializations` | `specialization` | comma string or repeated list | Requires a match against healthcare specializations or tags. |
| `languages` | `language` | comma string or repeated list | Requires a match against healthcare languages or tags. |
| `qualifications` | `qualification` | comma string or repeated list | Requires a match against healthcare qualifications or tags. |
| `availability` | | string | Filters availability aliases such as `now`, `available_now`, `same_day`, `today`, `tonight`, `night`, `day`, `24_7`, `emergency`, `home_visit`, and `remote`. |
| `dayNightAvailability` | `dayNight` | `day` or `night` | Requires matching day/night availability unless the card is `day_night`. |
| `soloTeamPreference` | `soloTeam` | `solo` or `team` | Requires matching team preference only when the card exposes one. |
| `limit` | | integer | Result cap from 1 to 30. Invalid values default to 30. |
| `offset` | | integer | Zero-based result offset for pagination. Negative or invalid values normalize to `0`; values above `1000` are capped. |

Boolean params accept booleans or strings like `true`, `1`, `yes`, `y`, `false`, `0`, `no`, and `n`.

## API Examples

These examples use the public API shape only. They do not imply that a matching card exists in every environment; results depend on approved, verified, moderation-safe indexed records and live protected-transaction policy state.

```http
# Thyroid medication pharmacy in Lagos with secure checkout.
GET /api/discovery/marketplace?q=thyroid%20medication%20pharmacy%20in%20Lagos&type=pharmacy&verifiedOnly=true&protectedCheckout=true&maxPrice=4000&limit=20

# Escrow-enabled pharmacy. This can honestly return an empty result set
# until ProtectedTransactionsService exposes escrow signals or policies.
GET /api/discovery/marketplace?q=escrow-enabled%20pharmacy&type=pharmacy&verifiedOnly=true&escrowAvailable=true&limit=10

# Visiting nurse nearby, using geo ranking plus home-visit and language filters.
GET /api/discovery/marketplace?q=visiting%20nurse%20nearby&type=provider&verifiedOnly=true&homeVisits=true&specializations=nurse&languages=yoruba&lat=6.5244&lng=3.3792&radiusKm=12&limit=10

# Dementia caregiver tonight, filtered for night or round-the-clock availability.
GET /api/discovery/marketplace?q=dementia%20caregiver%20tonight&type=provider&verifiedOnly=true&homeVisits=true&emergencyProviders=true&specializations=dementia,caregiver&dayNightAvailability=night&limit=10

# Verified physiotherapist nearby with a qualification hint.
GET /api/discovery/marketplace?q=verified%20physiotherapist%20nearby&type=provider&verifiedOnly=true&specializations=physiotherapist&qualifications=licensed&lat=6.6018&lng=3.3515&radiusKm=15&limit=10
```

## Advanced Filter Notes

- Active filters are combined at card level. A card must pass every active filter family, while comma-separated values inside `specializations`, `languages`, and `qualifications` are matched as alternatives inside that family.
- `q` participates in search ranking and final card matching. The final match accepts a card when at least one normalized query term appears in public display text, tags, specializations, languages, or qualifications.
- `lat` and `lng` must both be present for geo ranking. `radiusKm` is capped at 100 km.
- Unknown-distance cards are not removed by radius filters. When `distanceKm` is absent, the card gets no geo boost and no distance rank reason, but it can still rank through trust, availability, commerce, text, and semantic signals.
- `availability=tonight` accepts cards with emergency/night availability signals; `availability=remote` and `availability=home_visit` map to remote consultation and home-visit cards.
- `dayNightAvailability=night` accepts cards tagged as `night` or `day_night`. `soloTeamPreference` is enforced only when the card exposes a team preference.

## Trust And Escrow Semantics

Each card carries a `trust` envelope:

- `approved`: source entity is approved for discovery or sale.
- `verified`: source entity passed the relevant verification baseline.
- `verifiedProvider`: true for verified provider-like healthcare cards.
- `verifiedPharmacy`: true for verified pharmacy cards.
- `moderationSafe`: source is safe for discovery according to moderation inputs.
- `protectedCheckoutAvailable`: checkout can use LifeNest storefront/payment rails.
- `escrowAvailable`: true only when `ProtectedTransactionsService.signalsFor()` or active protected-transaction policies confirm escrow support for the card.
- `trustScore`: bounded score derived from approval, verification, moderation safety, rating, checkout, and escrow. Cards only receive the escrow score component when escrow support is backed by protected-transaction state.
- `safetyHistory`: `clear` when moderation-safe, `restricted` otherwise.
- `badges`: public labels only, such as `approved`, `verified`, `verified_provider`, `verified_pharmacy`, `moderation_safe`, and `secure_checkout`.

Escrow must stay honest:

- `verifiedOnly=true` filters on `trust.verified`; it does not require checkout or escrow.
- `protectedCheckout=true` filters on `trust.protectedCheckoutAvailable`; it can include cards without escrow.
- `escrowAvailable=true` filters on `trust.escrowAvailable`; it must be backed by protected-transaction state and may return no results when no eligible policy or signal exists.
- `protectedCheckoutAvailable` means a checkout path exists. It does not mean funds are held in escrow.
- `escrowAvailable` must remain false unless protected-transaction state exposes a real escrow hold, release, dispute, and settlement lifecycle for that card.
- The endpoint may emit `discovery_escrow_filter_used` when the user asks for escrow, even if no cards qualify.
- Do not infer escrow from storefront verification, payment provider availability, or the `secure_checkout` badge.

Healthcare and verification evidence must stay bounded:

- Pharmacy discovery cards may show public verification badges, but must not leak premises licenses, superintendent pharmacist licenses, or raw NAFDAC evidence.
- Healthcare cards do not diagnose, prescribe, triage urgency, or bypass professional review.
- Moderation-safe labels reflect upstream moderation state. Discovery does not open, close, or adjudicate moderation cases.

## Response Shape

```ts
interface MarketplaceDiscoveryResponse {
  query: string;
  filters: MarketplaceDiscoveryFilters;
  rankingVersion: 'discovery-core-v1';
  generatedAt: string;
  results: MarketplaceDiscoveryCard[];
  rails: MarketplaceDiscoveryRail[];
  pagination: {
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
    nextOffset?: number;
  };
  analytics: {
    accepted: number;
    events: Array<{ id: string; eventName: string }>;
  };
  safetyCopy: string;
}
```

`filters` is the normalized query object returned to clients. It uses canonical names such as `query`, `latitude`, `longitude`, `radiusKm`, `specializations`, `languages`, `qualifications`, `limit`, and `offset`.

Each `MarketplaceDiscoveryCard` includes:

- Identity and display fields: `id`, `kind`, `title`, optional `subtitle`, `category`, `providerCategory`, `district`, `distanceKm`, `rating`, and `routeTarget`.
- Ranking fields: `score` and `rankReasons`.
- `trust`: the trust envelope described above.
- `availability`: `availableNow`, `emergencyAvailable`, `homeVisits`, `remoteConsultations`, `dayNight`, optional `teamPreference`, `responseSpeed`, and `freshness`.
- `commerce`: optional `price` and `currency`, `escrowAvailable`, `protectedCheckoutAvailable`, optional `checkoutCopy`, and `stockStatus`.
- `healthcare`: `specializations`, `languages`, `qualifications`, optional `yearsExperience`, `completedVisits`, and `serviceRadiusKm`.
- `tags`: public tags used for filtering and display hints.
- `source`: one of `search`, `storefronts`, or `recommendations`.

Rails are derived from the already ranked result set and contain up to six cloned cards each. Current rail ids are `trusted_providers`, `verified_pharmacies`, `emergency_ready`, `nearby_healthcare`, `storefronts`, `products`, `recommended_rooms`, and `recommended_replays`.

## Ranking And Analytics

Discovery ranking has two layers:

1. `SearchService` ranks approved medical search documents using text, semantic keywords, geo, rating, and verification signals. Discovery passes weights of `text: 0.38`, `semantic: 0.22`, `geo: 0.18`, `rating: 0.14`, and `verified: 0.08`.
2. `DiscoveryCoreService` converts sources into marketplace cards, filters them, and adds a marketplace score boost from trust score, availability, secure checkout, escrow, stock availability, geo distance, and active filter matches.

Results sort by descending score, then by title. The service slices to the normalized `offset` and `limit` after scoring.

Analytics events are safe summaries. The response exposes only accepted event ids and names, while `AnalyticsService` stores metadata with:

- `filterNames`
- `hasGeo`
- `queryLength`
- `queryIntent`: `healthcare` or `marketplace`
- `resultCount`
- `resultKinds`

The raw query string is intentionally not stored in discovery analytics metadata.

Events:

- `discovery_marketplace_searched`: always emitted.
- `discovery_escrow_filter_used`: emitted when `escrowAvailable` is requested.
- `discovery_trust_filter_used`: emitted when `verifiedOnly` is requested.
- `discovery_healthcare_behavior`: emitted when the query or filters indicate healthcare intent.

## Mobile Integration Notes

Mobile should use `MarketplaceDiscoveryRepository.search()` with `MarketplaceDiscoveryQuery`. The Dart repository serializes:

- `query` as `q`
- `latitude` and `longitude` as `lat` and `lng`
- list filters as comma-separated strings
- booleans as query params only when explicitly set

Recommended mobile presets should stay aligned with real query params:

- Default trust-first search: `query: 'verified healthcare nearby'`, `verifiedOnly: true`, `protectedCheckout: true`, `radiusKm: 12`, `limit: 12`.
- Verified physiotherapist nearby: `type: 'provider'`, `verifiedOnly: true`, `specializations: ['physiotherapist']`, optional `radiusKm` or `district`.
- Escrow-enabled pharmacy: `type: 'pharmacy'`, `verifiedOnly: true`, `escrowAvailable: true`.
- Dementia caregiver tonight: `type: 'provider'`, `homeVisits: true`, `emergencyProviders: true`, `availability: 'tonight'`, and dementia/caregiver specialization terms.

Mobile screens should:

- Render `safetyCopy` near healthcare marketplace results.
- Treat `rankingVersion` as a compatibility marker for typed parsing and future ranking changes.
- Prefer `trust.badges`, `trust.trustScore`, `availability`, and `commerce` for compact card affordances.
- Keep `escrowAvailable` visually distinct from `protectedCheckoutAvailable`.
- Show an honest empty state when `escrowAvailable=true` returns no results.
- Drive load-more pagination from `response.pagination`: preserve active filters, reuse `limit`, request `offset: nextOffset` only when `hasMore` is true, and append returned cards without duplicating rails.
- Use `routeTarget` only as a navigation hint. Validate route support in the mobile route registry before deep-linking.
- Avoid exposing raw tags as clinical or verification evidence.
- Preserve retryable error and loading states around the repository call.

## Integration Requirements

- Keep `packages/contracts/src/routes.ts`, `packages/contracts/src/dto.ts`, and `apps/mobile/lib/core/network/lifenest_api_contracts.dart` aligned with the endpoint path and DTO shape.
- Keep `DiscoveryCoreService` additive to `SearchService`; do not fork search ranking or index policy when new marketplace sources are added.
- Index only approved, verified, moderation-safe medical records through `MedicalSearchService`.
- Keep escrow visibility backed by `ProtectedTransactionsModule` policies or signals before setting `escrowAvailable` or adding an `escrow_available` badge.
- Pull real moderation state from moderation services; do not let discovery create its own safety adjudication.
- Pull real healthcare verification and provider metadata from healthcare/verification services; discovery should not become the source of truth for clinical credentials.
- Keep client integrations pointed at `/api/discovery/marketplace`; clients should not join against pharmacy verification, professional verification, payment, or protected-transaction internals to decorate discovery cards.
- Keep analytics metadata privacy-preserving. Do not add raw query text, PHI, licenses, or private verification evidence.
- Add or update API, contract, and mobile repository tests when query params, card fields, ranking version, or analytics event names change.
