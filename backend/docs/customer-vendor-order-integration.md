# Customer Checkout to Vendor Orders: Integration Contract Draft

**Status:** D1 implementation is in progress, but its versioned contract is
not present in this workspace. This document records the current vendor-side
contract and the information D1 must confirm before end-to-end integration.
It does not define or implement a customer checkout endpoint.

## Contract ownership and trust boundaries

- D1 owns customer checkout, customer authentication, and order creation.
- Vendor Order Management owns vendor-scoped order reads, summaries, and
  status transitions.
- Customer identity must come from D1's authenticated customer context. It
  must never be accepted from a request-body `customerId`.
- Vendor identity and authoritative item prices must be derived from database
  product records. They must never be accepted from checkout request fields.
- The current backend has vendor authentication only. It has no customer
  model/authentication or checkout route. Do not mount checkout on the vendor
  router or add a competing checkout/payment API.

## Confirmed persisted order shape

The current Mongoose schema is in `backend/src/models/order.js`.

| Field | Current backend contract | Integration notes |
|---|---|---|
| `vendorId` | Required ObjectId referencing `Vendor` | Set from each product's database `vendorId`. |
| `customerId` | Required ObjectId referencing `Customer` | Store the authenticated D1 customer identity. It is removed from vendor API JSON. No Customer model is currently present in this workspace. |
| `orderNumber` | Required string, max 40; unique index | Generate uniquely for each vendor order. Generation/format is not implemented here. |
| `checkoutId` | Required string, max 80; non-unique index | Can identify a checkout shared by multiple vendor orders, but that behavior and its format must be confirmed by D1. |
| `customerSnapshot` | Required `name`, `phone`; optional `email` | Snapshot the customer information permitted for vendor fulfillment. |
| `deliveryAddressSnapshot` | Required recipient name, phone, address line, city, state, postal code; country defaults to India; optional landmark | Preserve the address used for this order, independent of later profile changes. |
| `items[]` | Required product ObjectId, product-name snapshot, positive integer quantity, safe-integer `unitPricePaise` and `lineTotalPaise`; optional image URL; `inventoryState` enum | Copy values from database records. `inventoryState` is `none`, `reserved`, `restocked`, or `consumed`. |
| `currency` | Required enum `INR`, default `INR` | Monetary values are integer paise. |
| `subtotalPaise`, `deliveryFeePaise`, `taxPaise`, `totalPaise` | Required safe integers; delivery fee and tax default to zero | D1 must define rounding and reconciliation, including whether discounts/adjustments are represented in line prices or need a schema extension. |
| `status` | Required enum; defaults to `pending` | Exact status strings are listed below. |
| `statusHistory[]` | `fromStatus`, `toStatus`, `actorType`, optional `actorId` and reason, `changedAt` | `actorType` is `customer`, `vendor`, or `system`. Initial-event semantics are not yet specified. |
| `version` | Non-negative integer, defaults to `0` | Vendor PATCH requests must send the currently observed version. |
| `idempotencyKey`, `requestHash` | Optional internal fields; excluded from normal selection and vendor JSON | Unique partial compound index is `{ customerId, idempotencyKey, vendorId }`. D1 must confirm its retry/replay policy. |
| timestamps | Mongoose `createdAt`, `updatedAt` | Serialized as ISO date strings. |

`orderNumber` is globally unique. `checkoutId` is not unique, which permits
multiple order documents to share it. The schema alone does not implement
multi-vendor grouping, checkout idempotency, stock reservation, or atomic
checkout.

## Multi-vendor checkout alignment

The schema is compatible with **one vendor-scoped order document per vendor**
and a shared `checkoutId`, but no checkout service currently creates these
documents. D1 must confirm before implementation:

1. Whether one checkout containing products from multiple vendors creates one
   order per vendor, with the same customer and `checkoutId`, and a distinct
   `orderNumber` per vendor.
2. Whether stock reservation and creation of all vendor orders are one
   all-or-nothing MongoDB transaction.
3. Whether duplicate product lines are aggregated before totals and stock are
   calculated.
4. Whether retries with the same idempotency key return the original checkout,
   and how partial unique-key conflicts are handled across vendor groups.
5. Whether delivery fee and tax are calculated per vendor order or across the
   checkout, and how any discount is represented.

These are integration decisions, not verified D1 behavior.

## Status contract

The Dart enum in `lib/features/dashboard/data/models/dashboard_metrics_model.dart`
matches the backend strings exactly:

- `pending` → `accepted`, `rejected`, or `cancelled`
- `accepted` → `inProduction` or `cancelled`
- `inProduction` → `readyForDelivery`
- `readyForDelivery` → `completed`
- `completed`, `rejected`, and `cancelled` are terminal

The vendor API appends status history with `actorType: "vendor"` and increments
`version` in the same transaction. Pending/accepted rejection or cancellation
restores only lines marked `reserved`. D1 must define the initial order-history
entry and how customer-originated cancellation, if any, is represented; no
customer status API exists here.

## Existing Vendor API contract

Every route requires a vendor access token:

```http
Authorization: Bearer <vendor-access-token>
```

### List

```http
GET /api/orders?page=1&limit=20&status=pending&search=table
```

`status` and `search` are optional; `limit` is capped at 100.

```json
{
  "data": {
    "orders": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 0,
      "totalPages": 0
    }
  }
}
```

### Summary

```http
GET /api/orders/summary
```

Returns `data.counts` for every status, `pendingCount`, `activeCount`, and up
to five `recentOrders`.

### Detail

```http
GET /api/orders/:id
```

Returns `{ "data": { "order": { ... } } }`. An order owned by another vendor
returns `404 ORDER_NOT_FOUND`.

### Status update

```http
PATCH /api/orders/:id/status
Content-Type: application/json

{ "status": "accepted", "expectedVersion": 0 }
```

An optional `reason` is supported. Success returns the updated order envelope.
Stale versions return `409 VERSION_CONFLICT`; invalid transitions return
`409 INVALID_STATUS_TRANSITION`.

There is **no customer checkout or order-creation route** in the current
backend. `checkoutRequestSchema` is strict and unmounted; it permits only
product IDs, positive integer quantities, and a delivery address. It rejects
client-supplied customer/vendor IDs, prices, and totals.

## Flutter/backend comparison

The current Flutter parser is
`lib/features/orders/data/models/order_model.dart`; requests are in
`lib/features/orders/data/order_repository.dart`.

| Contract item | Comparison |
|---|---|
| Identity | Backend requires `vendorId` and `customerId`; Flutter intentionally does not parse `customerId` and does not send either identity. Vendor scoping remains server-side. |
| `orderNumber`, `checkoutId` | Both are required by the Flutter parser and backend schema. |
| Customer/address snapshots | Flutter requires customer name/phone and the delivery-address snapshot; optional email and landmark are supported. Address fields are rendered as a joined string. |
| Items and amounts | Product ID/name, quantity and paise fields match. Flutter derives rupees by dividing paise by 100. |
| Currency | Backend only accepts `INR`; Flutter currently stores any string and formats values with the rupee symbol. Keep backend values at `INR`; consider strict client validation if additional currencies are introduced. |
| Status and history | Status names and casing match. Flutter accepts optional/missing `statusHistory` as empty; backend defaults it to an empty array. |
| Version and dates | Flutter requires integer `version`, `createdAt`, and `updatedAt`; backend supplies version defaults and Mongoose timestamps. |
| Delivery/custom fields | Flutter tolerates optional `deliveryDate` and `isCustomOrder`; these are not currently in the backend schema and should not be expected from API orders. |

The vendor controller removes `customerId`, `idempotencyKey`, and `requestHash`
from vendor responses. The customer contact/address snapshots are returned for
the owning vendor and require an agreed fulfillment/privacy policy.

## D1 field-by-field mapping checklist

Complete this with D1 against its published request, response, and persistence
contract. “Producer mapping” means how D1 creates values for the existing
Order schema; it is not a request for the customer to submit authoritative
order fields.

| D1 field / decision | Current backend field(s) | Current Flutter handling | D1 confirmation checklist |
|---|---|---|---|
| Authenticated customer identity | `customerId` (required ObjectId, `Customer` ref) | Not parsed or sent by the vendor app; removed from vendor JSON | [ ] Identify the trusted auth-context claim and its type. [ ] Confirm it maps to the backend ObjectId/Customer identity or identify the required compatibility change. Never trust a body `customerId`. |
| Vendor assignment | `vendorId` (required ObjectId, `Vendor` ref) | Not sent; vendor app relies on server-side scope | [ ] Confirm each item's vendor is resolved from the database product, not the cart/request. [ ] Confirm one resulting order is scoped to exactly one vendor. |
| Per-vendor order number | `orderNumber` (unique string, max 40) | Required string; shown as the display ID | [ ] Define generator, uniqueness scope, and customer/vendor visibility. [ ] Confirm a unique value per vendor order. |
| Checkout grouping | `checkoutId` (required string, max 80; non-unique index) | Required string; otherwise not used by current vendor screens | [ ] Define format, lifetime, whether all vendor orders share it, and lookup/replay behavior. |
| Customer snapshot | `customerSnapshot.name`, `.phone`, optional `.email` | Name and phone required; email optional | [ ] Map only approved contact fields from the authenticated customer profile. [ ] Confirm whether vendor-visible email/phone are permitted. |
| Delivery address | `deliveryAddressSnapshot.recipientName`, `phone`, `addressLine`, `city`, `state`, `postalCode`, `country`, optional `landmark` | Required snapshot; formatted into a display string; no structured address object retained | [ ] Define source (saved address or checkout input), field names, normalization, and snapshot point-in-time semantics. [ ] Confirm country/landmark optionality and whether Flutter needs structured fields for any customer-facing screen. |
| Product reference and snapshot | `items[].productId`, `productName`, optional `imageUrl` | Parsed as product ID/name and nullable image URL | [ ] Confirm product ID type and snapshot names. [ ] Resolve image URL from the product record; do not rely on a client-supplied snapshot. |
| Quantity and duplicate lines | `items[].quantity` (positive integer) | Parsed as integer | [ ] Define quantity bounds and whether repeated product IDs are aggregated before stock and totals. |
| Inventory movement | `items[].inventoryState` (`none`, `reserved`, `restocked`, `consumed`) | Parsed as a string, defaulting to `none` when absent | [ ] Define when stock is reserved/decremented and which state is written. [ ] Ensure transaction/rollback and exactly-once restock semantics align with the vendor lifecycle. |
| Unit and line amount | `unitPricePaise`, `lineTotalPaise` (safe non-negative integers) | Parsed as integers; converted to rupees for display | [ ] Confirm authoritative price source, integer-paise representation, quantity multiplication, rounding, and any line-level discount treatment. Never accept these as authoritative request values. |
| Currency and totals | `currency` (`INR` only), `subtotalPaise`, `deliveryFeePaise`, `taxPaise`, `totalPaise` | Currency string parsed; amounts parsed as integers and displayed with ₹ | [ ] Confirm INR-only scope. [ ] Define per-vendor vs checkout-wide fee/tax allocation and total reconciliation. [ ] State how discounts/adjustments are represented; no discount field currently exists. |
| Initial status | `status` enum, default `pending` | Exact status enum parsed | [ ] Confirm every created vendor order starts `pending`, or provide the required mapping before any enum/schema change. |
| Initial history | `statusHistory[]` with `fromStatus`, `toStatus`, `actorType`, optional `actorId`/`reason`, `changedAt` | Parsed if supplied; absent history becomes empty | [ ] Define whether creation adds a `null` → `pending` event, its actor type/ID, and timestamp source. |
| Concurrency version | `version` (integer, default `0`) | Required integer; sent as `expectedVersion` on vendor update | [ ] Confirm initial value and that subsequent vendor changes increment it atomically. |
| Idempotency | `idempotencyKey`, `requestHash`; unique partial index on customer/key/vendor | Not exposed or parsed | [ ] Define key source, scope, retention, same-key/same-payload replay, same-key/different-payload behavior, and multi-vendor replay response. Keep internal values out of vendor JSON. |
| Timestamps | Mongoose `createdAt`, `updatedAt` | Both required and parsed as dates | [ ] Confirm D1 does not substitute client timestamps and agrees on UTC ISO serialization. |
| Response envelope and errors | Vendor API uses `data.order`, `data.orders`, `data.pagination`, or summary keys | Repository expects these vendor envelopes | [ ] Publish D1 checkout response envelope, status codes, and stable error codes separately. Do not assume it matches the vendor API. |

## Conditional model/service changes (not approved to implement)

Do not change working modules until D1 provides the mapping above and the
teams agree on ownership. Likely change areas depend on the answers:

### Backend

- If D1's customer identity is not a MongoDB ObjectId in the same customer
  identity domain, agree on a shared identity mapping or revise the `customerId`
  representation/ref before persisting orders. Do not silently cast unrelated
  IDs.
- If D1's product, address, snapshot, currency, totals, or status names differ,
  add an explicit validated adapter or a reviewed schema migration. Do not
  widen enums or accept alternate fields speculatively.
- If discounts or other adjustments are first-class values, determine whether
  the order schema and amount reconciliation need new fields.
- Order creation, stock reservation, idempotency, and multi-vendor atomicity
  need an agreed service boundary. The current `order-service.js` handles
  vendor reads/status changes and restocking; it does not create orders.
- The vendor service restores lines marked `reserved` on eligible early
  rejection/cancellation, but does not currently change `inventoryState` to
  `consumed` when production starts or an order completes. D1 and the backend
  team must agree whether/when to add that transition.
- A customer order-read/cancel API would require a separately agreed customer
  auth boundary and vendor/customer ownership rules. None is present today.

### Flutter

- The existing `OrderModel` and repository are vendor-order integrations, not a
  customer checkout model. If the customer dashboard needs different fields or
  visibility, prefer a separately scoped customer model/repository rather than
  weakening vendor parsing or auth.
- Enforce `currency == 'INR'` in the vendor parser if the agreed contract
  remains INR-only; currently the parser accepts any string but formats with
  the rupee symbol.
- Add structured address fields only if an agreed screen needs them; the
  vendor model currently flattens the snapshot for display.
- Add `deliveryDate`, `isCustomOrder`, or other metadata only if D1 and the
  backend schema make them part of the persisted/API contract. They are
  currently optional client fields and are not present in the backend schema.
- Update status/history parsing only for a confirmed, compatible status
  contract; the current vendor statuses already match the backend exactly.

## Multi-vendor checkout scenario matrix

Use mocked service tests first; run integration cases only against a confirmed
isolated staging database and D1's actual published operation.

| Scenario | Setup and action | Expected assertion / decision |
|---|---|---|
| Single vendor baseline | Checkout contains multiple products owned by one vendor | One vendor-scoped order; authoritative product snapshots and paise totals; verify D1-defined checkout/order identifiers. |
| Split across vendors | Cart contains products from two vendors | Verify agreed order count/grouping, same customer and shared `checkoutId` if that is D1's contract, distinct vendor IDs and order numbers, and correct per-vendor items/totals. |
| Duplicate product lines | Same product appears more than once in submitted cart | Confirm aggregation or explicitly agreed non-aggregation; stock is charged once for the resulting aggregate and line totals reconcile. |
| Spoofed authority fields | Add body `customerId`, `vendorId`, unit prices, line totals, or checkout totals | Customer identity comes from auth; vendor and prices come from database records; unrecognized authority fields are rejected or ignored as the published D1 contract specifies. |
| One vendor has insufficient stock | Multi-vendor cart has available stock for one vendor and insufficient stock for another | Verify the agreed all-or-nothing or partial-success policy. If all-or-nothing is chosen, no order or stock change remains for any vendor after failure. |
| Product unavailable/stale cart | Product is deleted, unavailable, or changes price/stock between cart display and checkout | Checkout revalidates current product state; no stale client price is persisted; expected failure is documented. |
| Idempotent retry | Repeat same authenticated checkout/key/payload after a simulated lost response | No duplicate orders or stock decrement; response/replay behavior matches D1 contract. |
| Idempotency conflict | Reuse a key with a different payload | Deterministic conflict/error; no extra order or stock movement. Confirm how the per-vendor unique index behaves for a multi-vendor replay. |
| Competing checkouts | Concurrent requests compete for the last available units | At most one checkout succeeds for the available stock; no negative inventory or partial order state. |
| Fee/tax/rounding | Products from multiple vendors with non-zero fee/tax and amounts requiring rounding | Per-vendor and checkout totals reconcile under D1's documented allocation and rounding rules; integer paise only. |
| Vendor isolation | Read each resulting order using each vendor's token | Each vendor sees only its own order; cross-vendor detail is 404; customer ID and internal idempotency metadata are absent. |

## Customer-to-vendor lifecycle scenario matrix

This matrix covers the boundary between checkout-created data and the existing
vendor lifecycle. It does not imply customer tracking or cancellation APIs
exist.

1. **Checkout to pending:** After a successful D1 checkout, verify the
   vendor-scoped record has the agreed customer/address/product snapshots,
   INR paise values, initial `pending` status, version, inventory state, and
   initial history semantics.
2. **Vendor visibility:** The owning vendor can list and fetch the order and
   sees summary counts updated. Other vendors cannot see it. Confirm the
   approved snapshot PII is the only customer information exposed.
3. **Accepted flow:** `pending → accepted` succeeds, increments version, adds
   one vendor history entry, persists through re-fetch/app restart, and updates
   dashboard counts.
4. **Production flow:** `accepted → inProduction → readyForDelivery →
   completed` succeeds in order. Invalid skips and transitions from terminal
   states fail without changing version, history, or inventory.
5. **Early rejection/cancellation:** From `pending` or `accepted`, verify
   rejection/cancellation restores only reserved inventory exactly once and
   appends one history entry. Repeating the same terminal update must not
   double-restock.
6. **Inventory state after production:** Confirm whether and when reserved
   lines become `consumed`. The current vendor service does not make this
   transition; align it with the checkout stock decrement and any cancellation
   policy before asserting the final state.
7. **After production begins:** A cancellation/rejection attempt is rejected
   under the current vendor transition table; no automatic restock occurs.
   Any customer-requested exception requires an explicit D1/product decision.
8. **Concurrent vendor updates:** Two requests use the same `expectedVersion`;
   only one conflicting transition commits. The other receives the documented
   conflict and the client refreshes before retrying.
9. **Repeated same status:** The current service returns the existing order
   unchanged when asked to set its current status, before checking the
   supplied version. Confirm whether D1/client expectations should preserve
   this idempotent behavior.
10. **Customer-side visibility/actions:** Do not test a customer order list,
   tracking, or cancellation API until D1 publishes its route, auth boundary,
   and ownership contract.

## D1 contract required before end-to-end integration

D1 should provide a versioned contract or OpenAPI excerpt covering:

- The existing customer-authenticated checkout operation's method/path and
  success/error envelopes (do not create a duplicate operation).
- How the authenticated customer ID is obtained and represented, without
  trusting body identity fields.
- The shared checkout ID and per-vendor order-number generation rules.
- Multi-vendor grouping, idempotency/replay, transaction, and insufficient-stock
  behavior.
- Whether payment is part of checkout, the point at which orders/stock are
  committed relative to payment, and any payment-state fields required. The
  current Order schema has no payment fields.
- Exact customer/address snapshot source and allowed fields.
- Item price source, paise arithmetic, tax/delivery/discount allocation, and
  rounding.
- Initial status/status-history semantics and any customer cancellation flow.
- Whether D1 creates these Order documents directly through a shared service
  or uses another existing internal boundary.

Do not implement or test a guessed checkout URL or request payload.

## Manual QA checklist

Run only against a confirmed isolated staging database with designated test
customers, vendors, and products. Do not use the unverified Atlas target or
production data.

1. Verify the D1 contract and customer-auth boundary before making a checkout.
2. Create a single-vendor test checkout through D1's existing operation;
   verify the stored customer/vendor identities, order number, checkout ID,
   snapshots, item quantities, paise totals, pending status, version, and
   status history.
3. Use a multi-vendor cart and verify the agreed grouping, shared checkout ID,
   distinct vendor scoping/order numbers, transaction rollback behavior, and
   idempotent retry behavior.
4. Attempt body-supplied customer ID, vendor ID, product prices, and totals;
   verify these are rejected or ignored according to D1's published contract.
5. Authenticate as each vendor. Verify list, summary, and detail show only
   that vendor's orders; another vendor's order returns 404; response JSON
   excludes `customerId` and internal idempotency fields.
6. Exercise each allowed and denied vendor status transition, stale
   `expectedVersion`, and eligible pre-production restock behavior.
7. Verify Flutter parses order responses and dashboard counts from the
   staging API, including empty/error/retry states.
8. Re-fetch after status changes and restart the app to verify server
   persistence. Retain sanitized logs and test IDs only.

No live checkout, production database, or cross-team D1 contract verification
has been performed as part of this document.
