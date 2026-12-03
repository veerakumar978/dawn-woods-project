# Furniture Vendor Backend

Node.js / Express API housed inside the existing Flutter app at
`D:\Mobileapp_projects\vendor_app\backend`. The app root remains the Flutter
project; this subdirectory is an independent npm project.

## Requirements and setup

- Node.js 20+
- npm
- MongoDB locally, or a managed database confirmed as isolated staging.
  Never use production or unverified Atlas for QA.

From PowerShell:

```powershell
cd D:\Mobileapp_projects\vendor_app\backend
npm install
if (-not (Test-Path '.env')) { Copy-Item '.env.example' '.env' }
```

Set `MONGODB_URI`, `CORS_ORIGINS`, and independent JWT secrets in `.env`.
Set the Cloudinary variables listed below in local/deployment secret storage;
the API refuses to start without Cloudinary credentials.
The existing `.env.example` uses a loopback-only MongoDB URI example and has
blank JWT/Cloudinary secret fields. It is not a staging configuration. The
conditional copy above preserves an existing `.env`.
`.env` and secret files are ignored by both the root Flutter `.gitignore` and
the backend `.gitignore`. Never commit credentials or tokens.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Node environment |
| `PORT` | `3000` | HTTP port |
| `MONGODB_URI` | — | Required MongoDB connection URI |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated exact browser origins |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limit window |
| `RATE_LIMIT_MAX` | `100` | Requests per IP per window |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | `5000` | Mongoose server selection timeout |
| `JWT_ACCESS_SECRET` | — | Required, at least 32 characters |
| `JWT_REFRESH_SECRET` | — | Required, different from access secret |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access-token expiry (`s`, `m`, `h`, or `d`) |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh-token expiry (`s`, `m`, `h`, or `d`) |
| `CLOUDINARY_CLOUD_NAME` | — | Required Cloudinary account name |
| `CLOUDINARY_API_KEY` | — | Required Cloudinary API key |
| `CLOUDINARY_API_SECRET` | — | Required Cloudinary API secret; backend only |
| `CLOUDINARY_PRODUCT_IMAGES_FOLDER` | `furniture-vendor/products` | Cloudinary destination folder |
| `PRODUCT_IMAGE_MAX_BYTES` | `5242880` | Maximum uploaded image size; capped at 10 MiB |

Generate independent cryptographically random JWT secrets and store them only
in local/deployment secret configuration. Never use the same secret for both
token types.

## Run

```powershell
cd D:\Mobileapp_projects\vendor_app\backend
npm start
```

Development watch mode: `npm run dev`.

The HTTP server starts independently of MongoDB so `/api/health` remains a
liveness check if MongoDB is unavailable. The endpoint reports database status
as `connected` or `disconnected`; connection success and failure are logged
without exposing the URI or credentials. No localhost fallback is used.
`SIGINT` and `SIGTERM` close the HTTP server and MongoDB connection.

## API

All responses use JSON except `POST /api/auth/logout`, which returns `204 No
Content`. Error responses use this envelope:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route GET /api/example was not found."
  }
}
```

Validation errors also include `details`; malformed JSON returns `INVALID_JSON`.

### `GET /api/health`

```json
{
  "data": {
    "status": "ok",
    "database": "connected",
    "timestamp": "2026-11-10T00:00:00.000Z"
  }
}
```

The endpoint is a liveness check; inspect `data.database` to distinguish a
healthy HTTP process from a connected database.

### `POST /api/auth/register`

Request:

```json
{
  "ownerName": "Vendor Owner",
  "businessName": "Example Furniture",
  "email": "owner@example.com",
  "mobileNumber": "9876543210",
  "password": "replace-with-a-strong-password",
  "businessType": "Furniture Retailer",
  "address": {
    "addressLine": "10 Main Road",
    "city": "Hyderabad",
    "state": "Telangana",
    "pinCode": "500001",
    "landmark": "Near Central Market"
  }
}
```

Email is trimmed/lowercased; mobile punctuation and spacing are removed.
`accountStatus` is `active` and `role` is assigned as `vendor`. Duplicate email
or mobile returns `409 DUPLICATE_VENDOR`.

### `POST /api/auth/login`

Request accepts the Flutter login screen's identifier and password fields:

```json
{ "identifier": "9876543210", "password": "replace-with-a-strong-password" }
```

`identifier` may be a registered email or mobile number. Unknown account and
wrong password return the same `401 INVALID_CREDENTIALS` response.

Registration and login return `201` and `200`, respectively, with:

```json
{
  "data": {
    "vendor": {
      "_id": "vendor-id",
      "ownerName": "Vendor Owner",
      "businessName": "Example Furniture",
      "email": "owner@example.com",
      "mobileNumber": "9876543210",
      "businessType": "Furniture Retailer",
      "address": {},
      "accountStatus": "active",
      "role": "vendor"
    },
    "tokens": {
      "accessToken": "<JWT>",
      "accessTokenExpiresIn": "15m",
      "refreshToken": "<JWT>",
      "refreshTokenExpiresIn": "7d",
      "tokenType": "Bearer"
    }
  }
}
```

The token values above are placeholders. Password and refresh-token hashes are
never included in vendor objects.

### `POST /api/auth/refresh`

Request: `{ "refreshToken": "<current-refresh-JWT>" }`. Returns a new token
pair and vendor. Each successful refresh atomically rotates the stored token
hash and invalidates the submitted refresh token.

### `POST /api/auth/logout`

Request: `{ "refreshToken": "<current-refresh-JWT>" }`. Revokes the refresh
token. Clients should also remove stored tokens. An already-issued access
token remains valid until its short expiry.

### `GET /api/auth/me`

Requires `Authorization: Bearer <access-token>`. Returns
`{ "data": { "vendor": { ... } } }` with public vendor fields only.

Invalid or expired authentication returns `401`:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication is required or the token is invalid."
  }
}
```

Registration/login validation errors return `400 VALIDATION_ERROR` with a
`details` array. Existing email/mobile returns `409 DUPLICATE_VENDOR`.

### Product image upload and removal

Product routes require `Authorization: Bearer <access-token>`. Image ownership
is checked before the upload parser accepts bytes. Upload exactly one multipart
file in the `image` field; JPEG, PNG, and WebP signatures are accepted, with a
maximum size controlled by `PRODUCT_IMAGE_MAX_BYTES`.

- `POST /api/products/:id/image` uploads the new image before replacing the
  product metadata. The response is `{ "data": { "product": { ... } } }` and
  includes `imageUrl`; Cloudinary public IDs are not returned.
- `DELETE /api/products/:id/image` clears the image metadata and returns the
  updated product. Cloudinary cleanup is persisted in an outbox and retried.
- `DELETE /api/products/:id` also queues any associated Cloudinary image for
  cleanup before returning `204`.

Product metadata and cleanup jobs are committed together using MongoDB
transactions. MongoDB deployments must support transactions (as MongoDB Atlas
does). Cleanup retries run in the API process after the database connects.

### Vendor order management

The vendor API supports listing and updating orders that have already been
created by an authorized customer checkout system. Every route requires
`Authorization: Bearer <vendor-access-token>`, and every order query is scoped
to that authenticated vendor. An order belonging to another vendor is reported
as `404 ORDER_NOT_FOUND`.

- `GET /api/orders?page=1&limit=20&status=pending&search=table` returns
  `{ "data": { "orders": [], "pagination": {} } }`. `status` and `search` are
  optional; page size is limited to 100.
- `GET /api/orders/:id` returns `{ "data": { "order": {} } }`.
- `GET /api/orders/summary` returns counts by status, active/pending counts,
  and up to five recent vendor orders.
- `PATCH /api/orders/:id/status` accepts a target status, the current integer
  `expectedVersion`, and an optional reason:

  ```json
  { "status": "accepted", "expectedVersion": 0 }
  ```

The allowed transitions are `pending` to `accepted`, `rejected`, or
`cancelled`; `accepted` to `inProduction` or `cancelled`; `inProduction` to
`readyForDelivery`; and `readyForDelivery` to `completed`. `completed`,
`rejected`, and `cancelled` are terminal. Stale versions return
`409 VERSION_CONFLICT`; invalid transitions return
`409 INVALID_STATUS_TRANSITION`.

Orders store INR totals as integer paise, customer/address snapshots, product
price/name/image snapshots, status history, and version/idempotency metadata.
Customer IDs and idempotency metadata are not included in vendor API responses.
On an eligible rejection or cancellation before production, items explicitly
marked `inventoryState: "reserved"` are restored to product stock in the same
MongoDB transaction as the status change. The item state and order version make
repeated transitions non-duplicating. Orders without reserved items do not
change stock.

**Customer checkout is not implemented.** The workspace currently provides
vendor-only authentication and has no customer model, customer authentication,
cart, checkout, or delivery-address API. This backend does not mount
`POST /api/customer/orders` or any vendor-authenticated order-creation route.
An authorized customer checkout boundary must create vendor-scoped orders,
derive vendor IDs and prices from database products, reserve stock and persist
orders transactionally, and use an idempotency key before customer order
creation is enabled.

## Flutter integration preparation

The existing Flutter `AuthApiClient` maps the login screen's `identifier` and
`password` to the login request and parses `data.vendor`. It handles register,
login, `/api/auth/me`, refresh rotation, and logout. `AuthTokenStorage` uses
`flutter_secure_storage` for access and refresh tokens; the authenticated Dio
client adds the bearer token and refreshes once on eligible 401 responses.
Flutter source also includes product CRUD/image and vendor order
list/detail/summary/status integration. Demo mode remains a separate local
preview path. These integrations have mocked test coverage but have not been
verified against a live or staging backend.

## Tests

```powershell
cd D:\Mobileapp_projects\vendor_app\backend
npm test
npm run test:coverage
npm audit
```

Tests use Node's built-in runner and Supertest with isolated fake model
dependencies; they do not call production Atlas data.

## Run Flutter and Node together

Open two terminals:

```powershell
# Terminal 1: API
cd D:\Mobileapp_projects\vendor_app\backend
npm start
```

```powershell
# Terminal 2: Flutter
cd D:\Mobileapp_projects\vendor_app
flutter run
```

The API defaults to `http://localhost:3000`. Android emulator networking
typically reaches the host through `http://10.0.2.2:3000`; a physical device
needs the computer's reachable LAN address and firewall access.

## Status

Implemented: Express foundation, MongoDB/Mongoose connection lifecycle,
environment configuration, CORS, Helmet, rate limiting, validation,
centralized errors, 404, health endpoint, graceful shutdown, vendor model,
registration/login, access-token authentication, refresh rotation, logout,
and isolated automated tests.

Not implemented: customer authentication or checkout, Flutter-to-backend KYC
document upload, earnings/notification APIs, or customer-facing order APIs.
Vendor order and image API tests use mocks/in-memory models; tests do not
connect to Atlas or live Cloudinary.
