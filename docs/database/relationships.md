# Database Relationships

```mermaid
erDiagram
  USER ||--o{ ADDRESS : has
  USER ||--o{ SESSION : has
  USER ||--o| CART : owns
  USER ||--o{ ORDER : places
  USER ||--o{ SELLER_MEMBERSHIP : joins
  SELLER ||--o{ SELLER_MEMBERSHIP : has
  SELLER ||--o{ SELLER_DOCUMENT : submits
  SELLER ||--o{ SELLER_SERVICEABILITY : defines
  SELLER ||--o{ SELLER_LISTING : offers
  CATEGORY ||--o{ PRODUCT : classifies
  BRAND ||--o{ PRODUCT : brands
  PRODUCT ||--o{ PRODUCT_VARIANT : has
  PRODUCT ||--o{ SELLER_LISTING : listed_as
  SELLER_LISTING ||--|| INVENTORY : tracks
  INVENTORY ||--o{ INVENTORY_MOVEMENT : records
  ORDER ||--|{ SELLER_ORDER : splits_into
  ORDER ||--o{ PAYMENT : paid_by
  SELLER_ORDER ||--o{ SHIPMENT : fulfilled_by
  SELLER_ORDER ||--o{ RETURN_REQUEST : may_have
  SELLER_ORDER ||--o| SETTLEMENT_ITEM : settled_via
  LEDGER_TRANSACTION ||--|{ LEDGER_ENTRY : contains
```

- **Immutable snapshots:** `orders` and `seller_orders` snapshot contact, addresses, items, and commission at purchase time so later catalog edits never alter historical orders.
- **No unbounded arrays:** Child records (`order_status_history`, `shipment_events`, `inventory_movements`, `support_messages`) live in separate collections.
