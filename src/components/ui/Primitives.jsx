import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Card({ children, className = '', onClick }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-outline-variant bg-surface-container text-on-surface transition-colors duration-150 ${
        onClick ? 'cursor-pointer hover:border-primary' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

const BADGE_VARIANTS = {
  indigo: 'bg-primary-container text-on-primary-container border-transparent',
  primary: 'bg-primary-container text-on-primary-container border-transparent',
  emerald: 'bg-success-container text-on-success-container border-transparent',
  success: 'bg-success-container text-on-success-container border-transparent',
  sky: 'bg-primary-container/70 text-on-primary-container border-primary/20',
  amber: 'bg-warning-container text-on-warning-container border-transparent',
  warning: 'bg-warning-container text-on-warning-container border-transparent',
  rose: 'bg-error-container text-on-error-container border-transparent',
  error: 'bg-error-container text-on-error-container border-transparent',
  slate: 'bg-surface-container-low text-on-surface-variant border-outline-variant',
};

export function Badge({ children, variant = 'slate', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-bold ${
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.slate
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function ProgressBar({ value = 0, colorClass = 'bg-primary', className = '' }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-surface-container-low ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-500 ease-out ${colorClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className={`relative z-10 w-full ${maxWidth} rounded-xl border border-outline-variant bg-surface-container text-on-surface p-6 shadow-2xl max-h-[90vh] overflow-y-auto`}
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-outline-variant pb-3">
          <div>
            <h3 className="font-headline text-xl font-semibold text-on-surface">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-on-surface-variant">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SlideOverDrawer({ open, onClose, title, subtitle, children }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-outline-variant bg-surface-container text-on-surface shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div>
            <h3 className="font-headline text-xl font-semibold text-on-surface">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-on-surface-variant">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
