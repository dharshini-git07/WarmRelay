# WarmRelay ❄️

WarmRelay is a winter-relief coordination platform concept that helps collection points, shelters, and volunteers organize essential supply deliveries.

**Live demo:** [warmrelay-coral.vercel.app](https://warmrelay-coral.vercel.app/)

> The current dashboards and workflows use local demo data in the browser. They do not connect to an AWS backend, Amazon Bedrock, or a real authentication service.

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

The React application contains separate role dashboards and a local demo session helper. The coordinator page uses a standalone deterministic matching and reallocation engine. The engine creates structured proposals, checks inventory and request quantities, and applies changes only after coordinator approval.

The project also contains a separate `backend/` directory with AWS SAM and Lambda files. The frontend does not currently connect to that backend. No AWS calls, Bedrock reasoning, or real authentication are part of the live demo.

## Demo workflow

1. Open the [live demo](https://warmrelay-coral.vercel.app/) and choose Coordinator, Volunteer, or Shelter on the demo login page.
2. In the coordinator dashboard, choose the backup-stock scenario and simulate a volunteer becoming unavailable.
3. Review the proposed replacement and approve or reject it. Or choose the insufficient-stock scenario to see why no replacement is offered.
4. In the volunteer dashboard, accept or decline a pickup, then update pickup and delivery status.
5. In the shelter dashboard, submit a request and view its local demo status.

Actions are held in browser state for the current demo session. They are not saved to production records.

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
