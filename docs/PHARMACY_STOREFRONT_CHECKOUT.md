# Pharmacy storefront checkout contract

This document describes the technical checks applied by the storefront API. It is not a statement of regulatory or clinical compliance.

## Link a pharmacy verification record

A pharmacy owner submits `POST /medical/pharmacies/verifications` with `pharmacyId` set to the ID of their own storefront, whose storefront type is `pharmacy`. The API checks ownership before accepting the submission.

The record must be approved, current, discovery-eligible, and associated with the same storefront owner before pharmacy storefront orders can be created. The latest verification record is authoritative: a newer pending, rejected, suspended, revoked, or expired record blocks sales even if an older record was approved.

## Product fields

When creating a medicine product, include:

- `requiresNafdacVerification: true` when the product requires NAFDAC registration matching.
- `nafdacRegistrationNumber` with the product's registration number.
- `requiresPrescription: true` when a valid prescription is required.

The product flags are stored in product metadata and returned by catalog/cart APIs. Every product added to a pharmacy storefront requires a NAFDAC registration number; medicine upload also defaults to requiring NAFDAC verification.

## Checkout

Both `POST /storefronts/:id/orders` and `POST /storefronts/:id/cart/checkout` accept an optional `prescriptionId`.

For products requiring a prescription, checkout verifies that the prescription:

- exists and is issued, not cancelled or already dispensed;
- belongs to the signed-in customer;
- is issued for the same pharmacy storefront;
- contains each required medicine and authorizes the requested quantity;
- has not passed an expiry date supplied in its refill policy.

The prescription reservation, stock reservation, and order creation happen in one database transaction. A partial unique database index prevents concurrent orders from reserving the same prescription.

## Fulfilment

Cancelling an order releases its prescription reservation. Fulfilling an order requires an authenticated user whose database role is `pharmacist` or `admin`; the API rechecks current pharmacy verification, marks the reservation and prescription as dispensed, updates the consultation service's in-memory view, and writes an audit event.

## Client behavior

The mobile cart displays NAFDAC and prescription requirements. For prescription-required items, checkout asks for the prescription ID shown on the prescription detail screen and sends it to the API. The server remains authoritative and rejects invalid or mismatched prescriptions.

## Outstanding validation

Before production use, run integration tests against a disposable PostgreSQL database for unverified/expired/suspended pharmacies, NAFDAC mismatches, prescription patient/pharmacy/medicine/quantity mismatches, concurrent duplicate reservations, cancellation release, pharmacist-only dispensing, and pharmacy revocation between checkout and fulfilment. Apply migrations only after review and backup planning.
