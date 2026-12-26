# Storage Architecture (MongoDB GridFS)

- **Active Provider:** MongoDB GridFS (`skinfinity_files.files` + `skinfinity_files.chunks`) on the existing Mongoose connection.
- **Metadata Collection:** `file_assets` stores stable application-level `_id`, `storageProvider`, `storageKey`, `gridfsFileId`, `ownerUserId`, `sellerId`, `category`, `accessLevel`, `originalSize`, `storedSize`, `width`, `height`, `checksum`, `status`.
- **Upload Lifecycle:** `UPLOADING` → validate magic bytes → Sharp resize/compress/WebP/EXIF-strip → GridFS stream → `READY` (with compensating delete on failure).
- **Access Control:**
  - `GET /api/v1/files/public/:fileId`: only serves `status === 'READY' && accessLevel === 'PUBLIC'`, `Cache-Control: public, max-age=3600`, `X-Content-Type-Options: nosniff`.
  - `GET /api/v1/files/:fileId`: authenticated owner, matching seller, or authorized admin only; `Cache-Control: private, no-store`, `Content-Disposition: attachment`.
- **Known Limitations:**
  - Magic-byte signature checks + Sharp re-encoding do **not** guarantee full antivirus/malware scanning on PDFs.
  - Application-level KYC file encryption is deferred prior to real KYC collection.
  - Live GridFS integration tests await `MONGODB_URI` in `apps/api/.env`.
- **Future Migration Path:** Implement `S3StorageProvider` behind `StorageProvider`, copy files preserving `file_assets._id`, enable mixed-provider reads, verify integrity, then retire GridFS chunks.
