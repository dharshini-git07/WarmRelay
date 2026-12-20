# WarmRelay ❄️

WarmRelay is a winter-relief coordination platform concept that helps collection points, shelters, and volunteers organize essential supply deliveries.

**Live demo:** [warmrelay-coral.vercel.app](https://warmrelay-coral.vercel.app/)

> Dashboard role selection is a demo session, not real authentication. Live inventory, requests, matching, claims, and delivery actions use the configured API when it is reachable. The coordinator's reallocation exercise remains local demo data. No Amazon Bedrock integration is present.

## Problem

Winter relief depends on many people coordinating across different locations. Shelters may not know what supplies are available, volunteers may become unavailable, and delivery plans can change after an allocation is made.

## Our solution

WarmRelay brings inventory, shelter requests, and volunteer pickups into one clear workflow. Its demo operations center can respond to a simulated disruption with a replacement proposal for a coordinator to review.

## Key features

- **Coordinator dashboard:** Review requests, inventory, allocations, and volunteer availability. Add local demo inventory and shelter requests.
- **Volunteer dashboard:** View assigned pickups, accept or decline them, and update pickup and delivery status.
- **Shelter dashboard:** Submit local demo requests and review request status and allocation details.
- **Smart resource matching:** Apply deterministic rules to item type, available quantity, urgency, and location.
- **Emergency reallocation:** Explore a simulated volunteer disruption and review a replacement plan, including a scenario with insufficient backup stock.
- **Human approval workflow:** Coordinators can approve or reject proposed changes before the local demo state updates.

## Technology stack

- React 19 and React Router 7
- Vite 8
- Lucide React icons
- Plain CSS
- Node.js built-in test runner for agent workflow tests

## System architecture

The React application contains separate role dashboards, a tab-scoped demo role selector, and one centralized API service (`src/services/warmrelayApi.js`). It calls the configured API for inventory, requests, matches, claims, claim cancellation, and delivery confirmation. Set `VITE_WARMRELAY_API_BASE_URL` to configure the API base URL; see `warmrelay/.env.example`.

The coordinator also retains a separate local reallocation exercise. It uses a deterministic matching engine and updates only its local demo state. The browser role selector is not an authentication boundary. The project contains AWS SAM and Lambda source in `backend/`; its deployed reachability and CORS configuration must allow the frontend origin for live API calls to work.

The API currently has no claims-list endpoint. The coordinator reads claimed and delivered totals from shelter request counters rather than listing individual claims.

## Demo workflow

1. Open the [live demo](https://warmrelay-coral.vercel.app/) and choose Coordinator, Volunteer, or Shelter.
2. Use live inventory, request, matching, claim, and delivery actions when the configured API is available.
3. In the coordinator dashboard, use **Local Reallocation Demo** to review the backup-stock and insufficient-stock scenarios. These proposals do not modify API records.
4. The volunteer dashboard can claim a live match, cancel a claim, or confirm delivery with its one-time claim token.
5. The shelter dashboard submits live requests and shows matching inventory and request counters.

The demo role is held in tab-scoped browser storage. API actions affect API records; the separate reallocation exercise is held in browser memory only.

## Local setup

Requirements: Node.js and npm.

```bash
cd warmrelay
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

Available checks:

```bash
npm run build
npm run lint
npm run test:agent
```

## Future improvements

- Connect role workflows to a production API and persistent data store.
- Add real authentication and role permissions.
- Connect volunteer and shelter updates across dashboards.
- Add live change detection and coordinator notifications.
- Evaluate an Amazon Bedrock reasoner behind the existing human-approval workflow.
- Add audit history, deployment monitoring, and accessibility testing.
