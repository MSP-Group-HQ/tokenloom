'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleDashed,
  Copy,
  CreditCard,
  HardDrive,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { ConnectionStatus, PlanTier } from '@/lib/types';

export function PlanBadge({ tier }: { tier: PlanTier }) {
  if (tier === 'free') {
    return (
      <span className="tl-badge tl-badge-free" title="Configured as Free developer tier (rate limits apply)">
        <Sparkles size={12} aria-hidden="true" />
        <span>Free</span>
      </span>
    );
  }
  if (tier === 'local') {
    return (
      <span className="tl-badge tl-badge-local" title="Runs on your local machine">
        <HardDrive size={12} aria-hidden="true" />
        <span>Local</span>
      </span>
    );
  }
  return (
    <span className="tl-badge tl-badge-paid" title="Configured as Paid API tier">
      <CreditCard size={12} aria-hidden="true" />
      <span>Paid</span>
    </span>
  );
}

export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  switch (status) {
    case 'connected':
      return (
        <span className="tl-badge tl-badge-success">
          <CheckCircle2 size={12} aria-hidden="true" />
          <span>Connected</span>
        </span>
      );
    case 'partial':
      return (
        <span className="tl-badge tl-badge-warning">
          <AlertTriangle size={12} aria-hidden="true" />
          <span>Connected · model discovery unavailable</span>
        </span>
      );
    case 'testing':
      return (
        <span className="tl-badge tl-badge-neutral">
          <Loader2 size={12} aria-hidden="true" />
          <span>Testing connection…</span>
        </span>
      );
    case 'failed':
      return (
        <span className="tl-badge tl-badge-danger">
          <AlertCircle size={12} aria-hidden="true" />
          <span>Connection failed</span>
        </span>
      );
    default:
      return (
        <span className="tl-badge tl-badge-neutral">
          <CircleDashed size={12} aria-hidden="true" />
          <span>Not connected</span>
        </span>
      );
  }
}

export function CopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  className = 'tl-btn tl-btn-secondary tl-btn-sm',
  onCopied,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <button
      type="button"
      className={className}
      onClick={handleCopy}
      aria-label={`${label}: ${value}`}
    >
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

export function CredentialNotice() {
  return (
    <div className="tl-banner tl-banner-info" role="note" aria-label="Provider credential requirement">
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <AlertTriangle size={16} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <div style={{ fontSize: 13, lineHeight: '19px' }}>
          <strong>API credentials required:</strong> ChatGPT Plus, Claude Pro, Gemini Advanced, and similar consumer chat subscriptions do not automatically provide API access. TokenLoom needs API credentials from each provider, and provider API usage may be billed separately under that provider’s terms.
        </div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmTone = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmTone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => cancelRef.current?.focus());
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onCancel();
      };
      window.addEventListener('keydown', onKey);
      return () => {
        window.removeEventListener('keydown', onKey);
        previousFocusRef.current?.focus?.();
      };
    }
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="tl-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="tl-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="tl-dialog-title"
        aria-describedby="tl-dialog-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 id="tl-dialog-title" className="tl-section-title">
            {title}
          </h2>
          <p id="tl-dialog-desc" className="tl-muted" style={{ marginTop: 8, marginBottom: 0 }}>
            {description}
          </p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button ref={cancelRef} type="button" className="tl-btn tl-btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={confirmTone === 'danger' ? 'tl-btn tl-btn-danger' : 'tl-btn tl-btn-primary'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
