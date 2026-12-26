# Skinfinity — MongoDB Background Jobs, Outbox & Notifications (Phase 14)

## Overview

Phase 14 implements reliable at-least-once asynchronous processing using **MongoDB only** (**₹0 budget**; no Redis, BullMQ, RabbitMQ, Kafka, or SQS).

## Key Guarantees

1. **Allowlisted job types:** `enqueueJob` rejects any job type not in `ALLOWED_JOB_TYPES` (never runs arbitrary code or shell commands).
2. **Atomic claiming & lease fencing:** `claimNextJob` atomically assigns `lockOwner`, `leaseToken`, and `leaseExpiresAt`. `renewLease`, `completeJob`, and `failJob` all require the matching `leaseToken`, rejecting stale workers after lease expiry.
3. **Exponential backoff & dead-letter queue:** Failed retryable jobs use bounded-jitter exponential backoff (`calculateRetryDelayMs`); exhausted or non-retryable jobs move to `DEAD_LETTER` for controlled admin review/retry.
4. **Transactional outbox:** `processNextOutboxEvent` atomically claims pending events, enqueues deduplicated jobs (`outbox:<eventId>:<jobType>`), and marks events `PROCESSED`.
5. **Cumulative partial refund rounding:** Fixed `calculatePartialRefundPaise` so returning `1+1+1` of a `₹100` 3-unit item yields `3333 + 3333 + 3334 = 10000` paise (zero lost paise).
6. **Notifications:** In-app only (`IN_APP`), strictly scoped to `recipientUserId`. Email, SMS, and push remain disabled until a provider is approved.

## Operational Note

Free sleeping hosting tiers cannot guarantee uninterrupted background workers. Before commercial launch, run a non-sleeping worker process and configure monitoring alerts.
