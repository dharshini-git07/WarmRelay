# WarmRelay backend

AWS SAM backend for the WarmRelay winter-relief coordination platform. The React app remains in the sibling `warmrelay/` directory; this backend does not modify it.

## Resources and safety

- Region: deploy with `--region ap-south-1`.
- Creates one DynamoDB table named `WarmRelayClaims`, with string partition key `claimId` and `PAY_PER_REQUEST` billing.
- Uses the existing `WarmRelayInventory` and `WarmRelayRequests` tables by name. They are parameters, not CloudFormation resources, and are never created, renamed, or modified by the template.
- Creates one Node.js 22 Lambda and API Gateway HTTP API.
- The Lambda IAM policy grants Inventory and Requests `GetItem`, `PutItem`, `Scan`, and `TransactWriteItems`; Claims is limited to `GetItem` and `TransactWriteItems`.
- CORS defaults to Vite origins `http://localhost:5173` and `http://127.0.0.1:5173`. Override the comma-separated `CorsAllowOrigins` parameter for the deployed frontend.

## API

| Method and path | Purpose |
| --- | --- |
| GET `/inventory` | List inventory; optional `?itemType=blanket` filter |
| POST `/inventory` | Add available inventory |
| GET `/requests` | List shelter requests |
| POST `/requests` | Create a shelter request |
| GET `/matches` | Rank open item/request matches; optional `?maxDistanceKm=100` |
| POST `/claims` | Atomically reserve inventory and request quantity and create a claim |
| POST `/claims/cancel` | Atomically cancel a claim and return its quantity to inventory |
| POST `/deliveries/confirm` | Atomically mark a claim delivered and advance request fulfillment |

POST routes accept JSON. Locations use `{"latitude": 19.076, "longitude": 72.878, "label": "Mumbai"}` (label optional). Inventory example:

```json
{
  "itemType": "blanket",
  "quantity": 12,
  "donorName": "Community collection point",
  "location": { "latitude": 19.076, "longitude": 72.878 }
}
```

Request example:

```json
{
  "shelterName": "Northside Shelter",
  "itemType": "blanket",
  "requestedQuantity": 8,
  "urgency": "high",
  "location": { "latitude": 19.08, "longitude": 72.88 }
}
```

Claim example:

```json
{
  "itemId": "inventory-id-from-list",
  "requestId": "request-id-from-list",
  "volunteerName": "Volunteer name",
  "quantity": 3
}
```

A successful claim response includes a one-time `claimToken`. Keep it with the claim and send it with `claimId` to either cancellation or delivery confirmation. Only the token hash is stored in DynamoDB. Cancellation and delivery race safely: only the first transaction can change a claim from `CLAIMED`. Requests track `claimedQuantity`, `deliveredQuantity`, and `status` (`OPEN`, `PARTIALLY_FULFILLED`, or `FULFILLED`). Valid urgency values are `low`, `medium`, `high`, and `critical`.

## Existing table data shape

The existing tables use their stated partition keys (`itemId` and `requestId`). Inventory records need `itemType`, numeric `quantity` (and preferably `availableQuantity`), `donorName`, and `location.latitude/longitude`. Request reads, matching, and claims accept legacy rows with numeric `quantity` in place of `requestedQuantity`; omitted `claimedQuantity` and `deliveredQuantity` are treated as zero. Responses include the original attributes plus normalized counters and `requestedQuantity`, while retaining the stored status. A successful claim transaction conditionally checks the original legacy fields, adds the missing counters, and leaves the status and other attributes unchanged. Cancellation restores the pre-claim status if nothing has been delivered; delivery advances the status to partial or fulfilled. Active legacy statuses are `OPEN`, `PARTIALLY_FULFILLED`, `PENDING`, `ACTIVE`, or `REQUESTED` (case-insensitive). New records initialize the current schema. The backend does not migrate or rewrite existing records outside those transactional claim lifecycle updates.

## Matching and scale

Matching normalizes item types, requires enough available inventory and open request quantity for a suggested handoff, calculates straight-line distance with the Haversine formula, and ranks by urgency, proximity, then quantity fit. Inventory and requests are paginated DynamoDB scans because the existing tables' indexes are not specified. This is suitable for an initial low-volume integration; add purpose-built GSIs and query-based matching before these tables grow substantially.

## Local checks and build

From this directory:

```sh
npm install
npm run check
npm run smoke
sam validate --lint --template-file template.yaml
sam build --template-file template.yaml
```

For a local API, run `sam local start-api --template-file .aws-sam/build/template.yaml` after building. No resources have been deployed by creating these files or running the local checks.

## Security note

There is no user authentication/authorization in this initial API. A claim token protects cancellation and delivery confirmation from callers who do not possess that claim's token, but it is not an identity system. Inventory and request writes are not identity-restricted. Add an authorizer and role-based access before exposing a deployed API to the public internet.
