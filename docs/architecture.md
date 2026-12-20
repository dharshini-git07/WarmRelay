# WarmRelay System Architecture

Solid paths show implemented frontend/API flows. The supplied API endpoint is centralized in the frontend service configuration. End-to-end reachability and deployed CORS could not be verified from this environment.

```mermaid
flowchart TB
    subgraph Users[Users]
        Coordinator[Coordinator]
        Volunteer[Volunteer]
        Shelter[Shelter]
    end

    Login[Role-based demo login<br/>not real authentication]
    Session[Tab-scoped demo role]
    Guard{Role route guard}
    Coordinator --> Login
    Volunteer --> Login
    Shelter --> Login
    Login --> Session --> Guard

    subgraph Frontend[React frontend]
        Coord[Coordinator dashboard]
        Vol[Volunteer dashboard]
        Shel[Shelter dashboard]
        Client[Central API service<br/>VITE_WARMRELAY_API_BASE_URL]
        Engine[Deterministic reallocation demo]
        Approval{Human approval<br/>or rejection}
        LocalState[(Local reallocation demo state)]
    end

    Guard -->|coordinator| Coord
    Guard -->|volunteer| Vol
    Guard -->|shelter| Shel
    Coord -->|GET inventory, requests, matches<br/>POST inventory, requests| Client
    Vol -->|GET matches<br/>POST claims, cancel, delivery confirm| Client
    Shel -->|GET inventory, requests, matches<br/>POST requests| Client
    Coord --> Engine --> Approval
    Approval -->|approve or reject| LocalState

    subgraph AWS[Configured AWS API and backend]
        HTTP[API Gateway HTTP API<br/>supplied endpoint]
        Lambda[AWS Lambda<br/>Node.js]
        Inventory[(WarmRelayInventory<br/>existing table)]
        Requests[(WarmRelayRequests<br/>existing table)]
        Claims[(WarmRelayClaims)]
        HTTP --> Lambda
        Lambda --> Inventory
        Lambda --> Requests
        Lambda --> Claims
    end
    Client -->|HTTPS API calls| HTTP

    subgraph Planned[Planned; not integrated]
        Bedrock[Amazon Bedrock reasoner]
        Auth[Real authentication and server-side role authorization]
    end
    Engine -. future reasoner adapter .-> Bedrock
    Login -. future identity provider .-> Auth

    classDef frontend fill:#eaf4eb,stroke:#247a50,color:#174b35,stroke-width:1.5px;
    classDef data fill:#f4f6f1,stroke:#708774,color:#26372e,stroke-width:1.5px;
    classDef decision fill:#fff2e4,stroke:#d89555,color:#52371f,stroke-width:1.5px;
    classDef planned fill:#fbfbfb,stroke:#8b9690,color:#68736c,stroke-dasharray:5 5;

    class Login,Guard,Coord,Vol,Shel,Client,Engine,HTTP,Lambda frontend;
    class Session,LocalState,Inventory,Requests,Claims data;
    class Approval decision;
    class Bedrock,Auth planned;
```

## Notes

- Live API workflows read and update the API records when the endpoint and CORS configuration are available.
- The local reallocation demo uses separate browser state and does not write to AWS.
- The API has no claims-list endpoint. Coordinator claim and delivery monitoring uses request counters.
- Demo role selection is a UI convenience, not an authentication or authorization boundary for API requests.
- Amazon Bedrock and real authentication remain future integrations.
