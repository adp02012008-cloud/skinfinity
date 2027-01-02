import { useState } from 'react';

export interface CopyableReferenceProps {
  /** Human-readable business reference code (e.g. PRD-000001, SEL-000001, ELE-WH-00001). */
  value?: string | null;
  /** Optional short label shown before the code (e.g. "Ref", "SKU"). */
  label?: string;
  className?: string;
}

/**
 * Displays a read-only business reference with an accessible one-click Copy button.
 * Returns null for missing, empty, or literal "null"/"undefined" legacy values.
 */
export function CopyableReference({ value, label, className = '' }: CopyableReferenceProps) {
  const [copied, setCopied] = useState(false);
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean || clean.toLowerCase() === 'null' || clean.toLowerCase() === 'undefined') {
    return null;
  }

  const handleCopy = () => {
    try {
      void navigator.clipboard?.writeText(clean);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be restricted in non-HTTPS contexts; fail silently.
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs ${className}`}
    >
      {label ? <span className="font-medium text-slate-500">{label}:</span> : null}
      <code className="font-mono font-semibold text-slate-800">{clean}</code>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy ${label ?? 'reference'} ${clean}`}
        className="rounded px-1 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </span>
  );
}
