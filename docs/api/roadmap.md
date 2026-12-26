# Skinfinity API Roadmap

## Implemented Endpoints (Phase 4)
- `GET /api/v1/health` — Public liveness check (HTTP 200)
- `GET /api/v1/health/ready` — Public readiness check (HTTP 200 when DB connected, HTTP 503 otherwise)

## Planned Endpoints (Not Yet Implemented / Exposed)
- **Phase 5 (Auth):** `/api/v1/auth/{register,login,refresh,logout,logout-all,me,change-password,forgot-password,reset-password}`
- **Phase 6 (Storage):** GridFS upload/retrieval endpoints with auth & RBAC
- **Phase 7 (Seller):** `/api/v1/seller/{register,profile,documents,dashboard,products,listings,inventory,orders,returns,ledger,settlements,reports}`
- **Phase 8 (Admin):** `/api/v1/admin/{dashboard,users,sellers,products,categories,brands,orders,payments,refunds,returns,commission-rules,settlements,reports,audit-logs,settings}`
- **Phase 9–13 (Buyer & Commerce):** `/api/v1/{categories,brands,products,search,sellers,users/me,cart,wishlist,checkout,orders,returns,reviews}`
