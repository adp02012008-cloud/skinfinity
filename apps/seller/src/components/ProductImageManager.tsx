import { ArrowLeft, ArrowRight, ImagePlus, RefreshCw, Star, Trash2, UploadCloud } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge, Button, ErrorMessage } from '@marketplace/ui';
import { appConfig, authorizedFetch } from '../lib/api';

export const MAX_PRODUCT_IMAGES = 5;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export interface ManagedProductImage {
  /** Stable client-side key */
  key: string;
  /** MongoDB FileAsset ID once uploaded or loaded from an existing product */
  assetId?: string;
  /** Display filename */
  filename: string;
  /** File size in bytes when known */
  size?: number;
  /** Fingerprint used for duplicate detection of newly picked files */
  fingerprint?: string;
  /** Preview URL (blob URL for local/authenticated private images) */
  previewUrl?: string;
  /** Whether previewUrl was created via URL.createObjectURL and must be revoked */
  isObjectUrl?: boolean;
  /** Original File object retained so failed uploads can be retried */
  file?: File;
  /** Current state */
  status: 'uploading' | 'ready' | 'failed';
  /** Per-image error message */
  error?: string;
}

interface PendingExcessBatch {
  existingCount: number;
  selectedFiles: Array<{ id: string; file: File; previewUrl: string; keep: boolean }>;
  totalCount: number;
  mustRemove: number;
}

export interface ProductImageManagerProps {
  accessToken: string | null;
  value: ManagedProductImage[];
  onChange: (next: ManagedProductImage[]) => void;
  disabled?: boolean;
  maxImages?: number;
}

function fileExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] ?? '' : '';
}

function fileFingerprint(file: File): string {
  return `${file.name.toLowerCase()}::${file.size}::${file.lastModified}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateImageFile(file: File): string | null {
  if (file.size <= 0) {
    return `"${file.name}" is empty and cannot be uploaded.`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `"${file.name}" (${formatBytes(file.size)}) exceeds the 2 MB maximum size.`;
  }
  const ext = fileExtension(file.name);
  const mimeOk = ALLOWED_MIME_TYPES.has(file.type.toLowerCase());
  const extOk = ALLOWED_EXTENSIONS.has(ext);
  if (!mimeOk && !extOk) {
    return `"${file.name}" is not a supported image format. Use JPEG, PNG, or WebP.`;
  }
  return null;
}

export function ProductImageManager({
  accessToken,
  value,
  onChange,
  disabled = false,
  maxImages = MAX_PRODUCT_IMAGES,
}: ProductImageManagerProps) {
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetKeyRef = useRef<string | null>(null);
  const imagesRef = useRef<ManagedProductImage[]>(value);
  const loadingIdsRef = useRef<Set<string>>(new Set());

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [pendingExcess, setPendingExcess] = useState<PendingExcessBatch | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    imagesRef.current = value;
  }, [value]);

  // Revoke any object URLs created inside this manager only on unmount
  useEffect(() => {
    return () => {
      for (const item of imagesRef.current) {
        if (item.isObjectUrl && item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
    };
  }, []);

  // Load authenticated blob previews for pre-existing saved product images (Edit mode)
  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;

    for (const item of value) {
      if (
        item.status === 'ready' &&
        item.assetId &&
        !item.previewUrl &&
        !loadingIdsRef.current.has(item.assetId)
      ) {
        loadingIdsRef.current.add(item.assetId);
        void (async () => {
          try {
            const res = await authorizedFetch(`${appConfig.apiBaseUrl}/files/${item.assetId}`, {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (!res.ok) return;
            const blob = await res.blob();
            if (cancelled) return;
            const objectUrl = URL.createObjectURL(blob);
            const current = imagesRef.current;
            const idx = current.findIndex((x) => x.key === item.key);
            if (idx === -1) {
              URL.revokeObjectURL(objectUrl);
              return;
            }
            const next = [...current];
            next[idx] = { ...next[idx]!, previewUrl: objectUrl, isObjectUrl: true };
            onChange(next);
          } catch {
            // Keep graceful placeholder if preview fails
          } finally {
            loadingIdsRef.current.delete(item.assetId!);
          }
        })();
      }
    }

    return () => {
      cancelled = true;
    };
  }, [accessToken, value, onChange]);

  const updateItemByKey = (key: string, patch: Partial<ManagedProductImage>) => {
    const current = imagesRef.current;
    const next = current.map((item) => (item.key === key ? { ...item, ...patch } : item));
    imagesRef.current = next;
    onChange(next);
  };

  const uploadSingleFile = async (key: string, file: File) => {
    if (!accessToken) {
      updateItemByKey(key, { status: 'failed', error: 'Please sign in before uploading images.' });
      return;
    }
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'PRODUCT_IMAGE');
      const res = await authorizedFetch(`${appConfig.apiBaseUrl}/files/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: fd,
      });
      const json = (await res.json().catch(() => null)) as
        | { data?: { id?: string; size?: number }; error?: { message?: string }; message?: string }
        | null;

      if (!res.ok || !json?.data?.id) {
        const msg =
          json?.error?.message ||
          json?.message ||
          'Upload failed. Please use a valid JPEG, PNG, or WebP image (max 2 MB).';
        updateItemByKey(key, { status: 'failed', error: msg });
        return;
      }

      const uploadedId = json.data.id;
      const alreadyExists = imagesRef.current.some(
        (img) => img.key !== key && img.assetId === uploadedId,
      );
      if (alreadyExists) {
        updateItemByKey(key, {
          status: 'failed',
          error: 'This image is already added to the product.',
        });
        return;
      }

      updateItemByKey(key, {
        assetId: uploadedId,
        size: json.data.size ?? file.size,
        status: 'ready',
        error: undefined,
      });
    } catch (err) {
      updateItemByKey(key, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Network error while uploading image.',
      });
    }
  };

  const enqueueFiles = (files: File[]) => {
    const errors: string[] = [];
    const existingFingerprints = new Set(
      imagesRef.current.map((img) => img.fingerprint).filter(Boolean) as string[],
    );
    const additions: ManagedProductImage[] = [];

    for (const file of files) {
      const err = validateImageFile(file);
      if (err) {
        errors.push(err);
        continue;
      }
      const fp = fileFingerprint(file);
      if (existingFingerprints.has(fp)) {
        errors.push(`"${file.name}" appears to be a duplicate and was skipped.`);
        continue;
      }
      existingFingerprints.add(fp);
      const previewUrl = URL.createObjectURL(file);
      const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      additions.push({
        key,
        filename: file.name,
        size: file.size,
        fingerprint: fp,
        previewUrl,
        isObjectUrl: true,
        file,
        status: 'uploading',
      });
    }

    if (errors.length > 0) {
      setBannerError(errors.join(' '));
    }

    if (additions.length === 0) return;

    const next = [...imagesRef.current, ...additions];
    imagesRef.current = next;
    onChange(next);
    setBannerNotice(`Uploading ${additions.length} image${additions.length === 1 ? '' : 's'}...`);

    void Promise.all(additions.map((item) => uploadSingleFile(item.key, item.file!))).then(() => {
      setBannerNotice(null);
    });
  };

  const handleAddFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    setBannerError(null);
    setBannerNotice(null);
    setConfirmClearAll(false);

    const list = event.target.files;
    if (!list || list.length === 0) return;
    const rawFiles = Array.from(list);
    event.target.value = '';

    // Filter out clearly invalid files first so excess count is accurate
    const invalidMessages: string[] = [];
    const existingFingerprints = new Set(
      imagesRef.current.map((img) => img.fingerprint).filter(Boolean) as string[],
    );
    const validCandidates: File[] = [];
    const batchFingerprints = new Set<string>();

    for (const file of rawFiles) {
      const err = validateImageFile(file);
      if (err) {
        invalidMessages.push(err);
        continue;
      }
      const fp = fileFingerprint(file);
      if (existingFingerprints.has(fp) || batchFingerprints.has(fp)) {
        invalidMessages.push(`"${file.name}" is already selected (duplicate skipped).`);
        continue;
      }
      batchFingerprints.add(fp);
      validCandidates.push(file);
    }

    if (invalidMessages.length > 0) {
      setBannerError(invalidMessages.join(' '));
    }

    if (validCandidates.length === 0) return;

    const availableSlots = maxImages - imagesRef.current.length;
    if (validCandidates.length > availableSlots) {
      const totalCount = imagesRef.current.length + validCandidates.length;
      const mustRemove = totalCount - maxImages;
      setPendingExcess({
        existingCount: imagesRef.current.length,
        totalCount,
        mustRemove,
        selectedFiles: validCandidates.map((file, idx) => ({
          id: `${idx}-${file.name}-${file.size}`,
          file,
          previewUrl: URL.createObjectURL(file),
          keep: idx < Math.max(0, availableSlots),
        })),
      });
      return;
    }

    enqueueFiles(validCandidates);
  };

  const cleanupPendingExcess = (batch: PendingExcessBatch | null) => {
    if (!batch) return;
    for (const f of batch.selectedFiles) {
      URL.revokeObjectURL(f.previewUrl);
    }
  };

  const confirmExcessSelection = () => {
    if (!pendingExcess) return;
    const chosen = pendingExcess.selectedFiles.filter((f) => f.keep).map((f) => f.file);
    const availableSlots = maxImages - imagesRef.current.length;
    if (chosen.length > availableSlots) {
      setBannerError(
        `Please select at most ${availableSlots} new image${availableSlots === 1 ? '' : 's'} (you selected ${chosen.length}).`,
      );
      return;
    }
    const batch = pendingExcess;
    setPendingExcess(null);
    cleanupPendingExcess(batch);
    if (chosen.length > 0) {
      enqueueFiles(chosen);
    }
  };

  const cancelExcessSelection = () => {
    cleanupPendingExcess(pendingExcess);
    setPendingExcess(null);
  };

  const handleReplaceClick = (key: string) => {
    replaceTargetKeyRef.current = key;
    replaceInputRef.current?.click();
  };

  const handleReplaceFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const targetKey = replaceTargetKeyRef.current;
    replaceTargetKeyRef.current = null;
    if (!file || !targetKey) return;

    setBannerError(null);
    const err = validateImageFile(file);
    if (err) {
      setBannerError(err);
      return;
    }
    const fp = fileFingerprint(file);
    const duplicate = imagesRef.current.some((img) => img.key !== targetKey && img.fingerprint === fp);
    if (duplicate) {
      setBannerError(`"${file.name}" is already added to this product.`);
      return;
    }

    const current = imagesRef.current;
    const idx = current.findIndex((img) => img.key === targetKey);
    if (idx === -1) return;

    const old = current[idx]!;
    if (old.isObjectUrl && old.previewUrl) {
      URL.revokeObjectURL(old.previewUrl);
    }

    const previewUrl = URL.createObjectURL(file);
    const next = [...current];
    next[idx] = {
      ...old,
      assetId: undefined,
      filename: file.name,
      size: file.size,
      fingerprint: fp,
      previewUrl,
      isObjectUrl: true,
      file,
      status: 'uploading',
      error: undefined,
    };
    imagesRef.current = next;
    onChange(next);
    void uploadSingleFile(targetKey, file);
  };

  const handleRemove = (key: string) => {
    const target = imagesRef.current.find((img) => img.key === key);
    if (target?.isObjectUrl && target.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
    }
    const next = imagesRef.current.filter((img) => img.key !== key);
    imagesRef.current = next;
    onChange(next);
    setBannerError(null);
  };

  const handleClearAll = () => {
    for (const img of imagesRef.current) {
      if (img.isObjectUrl && img.previewUrl) {
        URL.revokeObjectURL(img.previewUrl);
      }
    }
    imagesRef.current = [];
    onChange([]);
    setConfirmClearAll(false);
    setBannerError(null);
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    const current = imagesRef.current;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= current.length ||
      toIndex >= current.length
    ) {
      return;
    }
    const next = [...current];
    const [moved] = next.splice(fromIndex, 1);
    if (!moved) return;
    next.splice(toIndex, 0, moved);
    imagesRef.current = next;
    onChange(next);
  };

  const setAsPrimary = (index: number) => {
    moveItem(index, 0);
  };

  const count = value.length;
  const remainingSlots = Math.max(0, maxImages - count);
  const keptExcessCount = pendingExcess?.selectedFiles.filter((f) => f.keep).length ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-sm font-medium text-slate-800">
            Product Images
          </label>
          <p className="text-xs text-slate-500">
            JPEG, PNG, or WebP • Max 2 MB each • First image is used as the primary storefront photo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={count >= maxImages ? 'warning' : 'info'}>
            {count} of {maxImages} images
          </Badge>
          {count > 0 && !disabled ? (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5">
                <Button type="button" size="sm" variant="danger" onClick={handleClearAll}>
                  Confirm Clear
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmClearAll(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => setConfirmClearAll(true)}>
                Clear All
              </Button>
            )
          ) : null}
        </div>
      </div>

      {bannerError ? <ErrorMessage message={bannerError} /> : null}
      {bannerNotice ? (
        <p className="text-xs font-medium text-indigo-700" role="status">
          {bannerNotice}
        </p>
      ) : null}

      {/* Hidden inputs for adding & replacing */}
      <input
        ref={addInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={disabled || remainingSlots === 0}
        onChange={handleAddFiles}
        className="hidden"
        aria-label="Add product images"
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        onChange={handleReplaceFile}
        className="hidden"
        aria-label="Replace product image"
      />

      {/* Excess selection chooser (never silently discards user selections) */}
      {pendingExcess ? (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-amber-900">
              You selected {pendingExcess.selectedFiles.length} image
              {pendingExcess.selectedFiles.length === 1 ? '' : 's'}
              {pendingExcess.existingCount > 0 ? ` (${pendingExcess.totalCount} total)` : ''}.
              A product can contain a maximum of {maxImages} images.
            </p>
            <p className="text-xs text-amber-800">
              Please uncheck at least {pendingExcess.mustRemove} image
              {pendingExcess.mustRemove === 1 ? '' : 's'} before continuing (available slots: {remainingSlots}).
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {pendingExcess.selectedFiles.map((entry, idx) => (
              <label
                key={entry.id}
                className={`cursor-pointer overflow-hidden rounded-lg border-2 bg-white transition ${
                  entry.keep ? 'border-indigo-600' : 'border-slate-200 opacity-60'
                }`}
              >
                <div className="relative aspect-square bg-slate-100">
                  <img src={entry.previewUrl} alt={entry.file.name} className="h-full w-full object-cover" />
                  <input
                    type="checkbox"
                    checked={entry.keep}
                    onChange={() => {
                      setPendingExcess((prev) => {
                        if (!prev) return prev;
                        return {
                          ...prev,
                          selectedFiles: prev.selectedFiles.map((item, i) =>
                            i === idx ? { ...item, keep: !item.keep } : item,
                          ),
                        };
                      });
                    }}
                    className="absolute left-2 top-2 h-4 w-4 accent-indigo-600"
                  />
                </div>
                <p className="truncate px-2 py-1 text-[11px] font-medium text-slate-700">
                  {entry.file.name}
                </p>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-amber-900">
              Selected to add: <strong>{keptExcessCount}</strong> of {remainingSlots} available slots
            </span>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={cancelExcessSelection}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={keptExcessCount > remainingSlots}
                onClick={confirmExcessSelection}
              >
                Upload Selected ({keptExcessCount})
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main thumbnail grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {value.map((img, index) => {
          const isPrimary = index === 0;
          return (
            <div
              key={img.key}
              draggable={!disabled}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => {
                if (!disabled) e.preventDefault();
              }}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== index) {
                  moveItem(dragIndex, index);
                }
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={`group flex flex-col overflow-hidden rounded-xl border bg-white shadow-sm transition ${
                isPrimary ? 'border-indigo-500 ring-1 ring-indigo-200' : 'border-slate-200'
              } ${dragIndex === index ? 'opacity-50' : ''}`}
            >
              <div className="relative aspect-square bg-slate-100">
                {img.previewUrl ? (
                  <img
                    src={img.previewUrl}
                    alt={img.filename}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-slate-400">
                    <UploadCloud className="h-6 w-6" />
                    <span className="text-[10px]">Loading preview...</span>
                  </div>
                )}

                {isPrimary ? (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                    <Star className="h-2.5 w-2.5 fill-current" /> Primary
                  </span>
                ) : null}

                {img.status === 'uploading' ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50 text-xs font-medium text-white">
                    Uploading...
                  </div>
                ) : null}

                {img.status === 'failed' ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-rose-900/75 p-2 text-center text-[11px] font-medium text-white">
                    <span>Upload Failed</span>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2 p-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-slate-800" title={img.filename}>
                    {img.filename}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {img.status === 'ready'
                      ? formatBytes(img.size) || 'Uploaded'
                      : img.status === 'uploading'
                        ? 'Uploading...'
                        : 'Needs attention'}
                  </p>
                  {img.error ? (
                    <p className="mt-0.5 text-[10px] leading-tight text-rose-600">{img.error}</p>
                  ) : null}
                </div>

                {!disabled ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveItem(index, index - 1)}
                          disabled={index === 0}
                          aria-label={`Move ${img.filename} left`}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(index, index + 1)}
                          disabled={index === value.length - 1}
                          aria-label={`Move ${img.filename} right`}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemove(img.key)}
                        aria-label={`Remove ${img.filename}`}
                        className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {!isPrimary ? (
                        <button
                          type="button"
                          onClick={() => setAsPrimary(index)}
                          className="flex-1 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-100"
                        >
                          Set Primary
                        </button>
                      ) : null}
                      {img.status === 'failed' && img.file ? (
                        <button
                          type="button"
                          onClick={() => {
                            updateItemByKey(img.key, { status: 'uploading', error: undefined });
                            void uploadSingleFile(img.key, img.file!);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 hover:bg-amber-100"
                        >
                          <RefreshCw className="h-2.5 w-2.5" /> Retry
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleReplaceClick(img.key)}
                          className="flex-1 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Replace
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}

        {/* Add Image slot when below limit */}
        {remainingSlots > 0 && !disabled ? (
          <button
            type="button"
            onClick={() => addInputRef.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-3 text-center text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/50 hover:text-indigo-700"
          >
            <ImagePlus className="h-7 w-7" />
            <span className="text-xs font-semibold">Add Image</span>
            <span className="text-[10px] text-slate-500">
              {remainingSlots} slot{remainingSlots === 1 ? '' : 's'} left
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
