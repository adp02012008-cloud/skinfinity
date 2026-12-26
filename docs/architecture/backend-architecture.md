# Backend Architecture (NestJS Modular Monolith)

```mermaid
flowchart LR
  Buyer["Sk infinity Buyer (:5173)"] --> API["NestJS API (:3000/api/v1)"]
  Seller["Seller Centre (:5174)"] --> API
  Admin["Admin Portal (:5175)"] --> API
  API --> Middleware["RequestId + Helmet + CORS + Body Limits"]
  Middleware --> Guard["ThrottlerGuard (In-Process)"]
  Guard --> Pipe["ValidationPipe + ParseObjectIdPipe"]
  Pipe --> Ctrl["Controllers → Services → Repositories"]
  Ctrl --> Filter["GlobalExceptionFilter"]
  Ctrl --> DB["MongoDB Atlas (skinfinity_dev)"]
```

- **Prefix:** `/api/v1`
- **Swagger (dev only):** `/api/docs`
- **Liveness:** `GET /api/v1/health` (HTTP 200)
- **Readiness:** `GET /api/v1/health/ready` (HTTP 200 when DB connected, HTTP 503 otherwise)
- **Rate Limiting:** `@nestjs/throttler` (in-process, no Redis; resets on restart and per-instance)
