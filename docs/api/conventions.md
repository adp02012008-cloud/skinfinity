# API Conventions & Error Contract

## Success Responses
- Single resource: `{ "success": true, "data": { ... } }`
- Paginated list: `{ "success": true, "data": [...], "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 } }`
- Health liveness (`GET /api/v1/health`): `{ "status": "ok", "service": "skinfinity-api" }` (preserved for frontend compatibility).

## Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Cannot GET /api/v1/example"
  },
  "requestId": "uuid",
  "timestamp": "2026-12-26T00:00:00.000Z"
}
```

## Error Codes
`VALIDATION_ERROR`, `INVALID_REQUEST`, `INVALID_IDENTIFIER`, `UNAUTHENTICATED`, `FORBIDDEN`, `RESOURCE_NOT_FOUND`, `DUPLICATE_RESOURCE`, `CONFLICT`, `RATE_LIMIT_EXCEEDED`, `DATABASE_UNAVAILABLE`, `INVALID_STATE_TRANSITION`, `INSUFFICIENT_STOCK`, `PAYMENT_VERIFICATION_FAILED`, `INTERNAL_SERVER_ERROR`.
