import { useRef, useState } from 'react';
import { cn } from '@marketplace/utilities';

export interface FileUploaderProps {
  label: string;
  accept: string;
  maxSizeBytes: number;
  multiple?: boolean;
  maxFiles?: number;
  onFilesSelected: (files: File[]) => void;
  disabled?: boolean;
}

export function FileUploader({
  label,
  accept,
  maxSizeBytes,
  multiple = false,
  maxFiles = 5,
  onFilesSelected,
  disabled = false,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    const list = event.target.files;
    if (!list || list.length === 0) return;

    const files = Array.from(list);
    if (files.length > maxFiles) {
      setValidationError(`Select at most ${maxFiles} files.`);
      event.target.value = '';
      return;
    }

    const oversized = files.find((file) => file.size > maxSizeBytes);
    if (oversized) {
      setValidationError(
        `${oversized.name} exceeds the ${(maxSizeBytes / (1024 * 1024)).toFixed(1)} MB limit.`,
      );
      event.target.value = '';
      return;
    }

    onFilesSelected(files);
    event.target.value = '';
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700">{label}</label>
      <div
        className={cn(
          'flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors',
          !disabled && 'hover:border-indigo-400',
          disabled && 'opacity-60',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={handleChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:pointer-events-none"
        >
          Choose {multiple ? 'files' : 'file'}
        </button>
        <p className="mt-2 text-xs text-slate-500">
          Max {(maxSizeBytes / (1024 * 1024)).toFixed(1)} MB {multiple ? `• Up to ${maxFiles} files` : ''}
        </p>
      </div>
      {validationError ? (
        <p role="alert" className="text-xs text-rose-600">
          {validationError}
        </p>
      ) : null}
    </div>
  );
}

export interface StorageUsageIndicatorProps {
  label: string;
  usagePercent: number;
  level: 'OK' | 'INFO' | 'HIGH' | 'CRITICAL';
}

const barColors: Record<StorageUsageIndicatorProps['level'], string> = {
  OK: 'bg-emerald-500',
  INFO: 'bg-indigo-500',
  HIGH: 'bg-amber-500',
  CRITICAL: 'bg-rose-600',
};

export function StorageUsageIndicator({ label, usagePercent, level }: StorageUsageIndicatorProps) {
  const clamped = Math.min(Math.max(usagePercent, 0), 100);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-medium text-slate-700">
        <span>{label}</span>
        <span>
          {clamped.toFixed(1)}% ({level})
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={cn('h-full rounded-full transition-all', barColors[level])}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
