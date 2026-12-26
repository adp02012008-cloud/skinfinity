# Skinfinity Dependency & Runtime Security Audit (Phase 17)

Date: 2026-12-26
Command: `pnpm audit --prod`
Budget constraint: ₹0

## 1. Runtime Environment

| Component | Current Local | CI / Target | Status |
|---|---|---|---|
| Node.js | `v20.18.0` (`C:\Users\adp02\nodejs\node.exe`) | Node.js `24` LTS (`.node-version`, `.nvmrc`, `ci.yml`) | Local manual upgrade recommended |
| pnpm | `12.31.0` | `12.31.0` (pinned in `ci.yml`) | Aligned |
| MongoDB driver | `mongodb@7.9.x` (via `mongoose@9.13.6`) | `>=7.9.0` | **REMEDIATED** |
| Sharp | `sharp@0.35.6` | `>=0.35.5` | **REMEDIATED** |
| Zod | `zod@3.25.76` | `>=4.6.6` | **OPEN (1 high)** — major v3→v4 migration required |

## 2. Remediation Summary (`pnpm audit --prod`: **7 → 1**)

| Severity | Package | Advisory | Previous | Current | Status |
|---|---|---|---|---|---|
| Critical | `mongodb` | `GHSA-qmhq-mh7j-xr7c` (SRV validation redirect) | `6.20.0` | `7.9.x` (via `mongoose@9.13.6`) | **RESOLVED** |
| High | `mongodb` | `GHSA-77w5-j825-v4qm` (timeout reply exposure) | `6.20.0` | `7.9.x` (via `mongoose@9.13.6`) | **RESOLVED** |
| Moderate | `mongodb` | `GHSA-c5cf-gf4q-92vj` (OIDC `ALLOWED_HOSTS`) | `6.20.0` | `7.9.x` (via `mongoose@9.13.6`) | **RESOLVED** |
| High | `sharp` | `GHSA-f88m-g3jw-g9cj` (libvips CVEs) | `0.33.5` | `0.35.6` | **RESOLVED** |
| High | `sharp` | `GHSA-rgj7-g3m4-5g8c` (libheif CVEs) | `0.33.5` | `0.35.6` | **RESOLVED** |
| High | `sharp` | `GHSA-wq5f-xc86-pv6w` (librsvg CVE) | `0.33.5` | `0.35.6` | **RESOLVED** |
| High | `zod` | `GHSA-mrhx-c7xc-m3w5` (oversized constrained collections) | `3.25.76` | `3.25.76` | **OPEN** — mitigated by `MAX_REQUEST_BODY_MB=1` & DTO bounds; plan dedicated v3→v4 migration |

## 3. Additional Bug Caught & Fixed During Upgrade
- Mongoose 9 strict typing revealed `AuditLog` schema (`audit-log.schema.ts`) only defined `changeSummary`, causing `auditModel.create({ ..., metadata })` calls across commerce/finance/returns/shipping to silently drop `metadata`. Added optional `metadata` (`Mixed`) to `AuditLog` schema.
- Updated `SellerListingSchema.pre('validate')` to throw instead of calling removed `next()` callback.
- Updated `GridFsProvider` to store `contentType` inside `metadata` for `mongodb@7` compatibility.
