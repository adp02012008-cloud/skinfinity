# GridFS File Storage Design

- **Bucket:** `skinfinity_files` (creates `skinfinity_files.files` and `skinfinity_files.chunks` automatically).
- **Metadata collection:** `file_assets` stores a stable application-level `_id`, `storageProvider` (`GRIDFS` or `EXTERNAL_OBJECT_STORAGE`), `storageFileId`, `mimeType`, `sizeBytes`, `accessClassification` (`PUBLIC` / `PRIVATE`), and ownership.
- **Migration path:** Because products, sellers, returns, and invoices reference `file_assets._id`, GridFS can later be swapped to Amazon S3 via `StorageProvider` without changing business schemas.
- **Security:** KYC documents and sensitive attachments are marked `PRIVATE` and will require authenticated RBAC checks in Phase 6.
