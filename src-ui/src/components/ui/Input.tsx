import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  icon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className = '', error, icon, ...props }, ref) => {
    return (
      <div className="relative w-full">
        {icon && (
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#666666] pointer-events-none">
            {icon}
          </div>
        )}
        <input
          ref={ref}
          className={`w-full rounded-md border bg-[#0a0a0a] text-xs text-[#ededed] placeholder:text-[#555555] transition-colors duration-150 focus:outline-none focus:border-[#555555] focus:ring-1 focus:ring-[#555555] disabled:cursor-not-allowed disabled:opacity-50 ${
            icon ? 'pl-8 pr-3' : 'px-3'
          } py-2 ${
            error ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500' : 'border-[#262626]'
          } ${className}`}
          {...props}
        />
        {error && <p className="mt-1 text-[11px] text-rose-400">{error}</p>}
      </div>
    );
  }
);
Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className = '', error, children, ...props }, ref) => {
    return (
      <div className="relative w-full">
        <select
          ref={ref}
          className={`w-full appearance-none rounded-md border bg-[#0a0a0a] px-3 py-2 text-xs text-[#ededed] transition-colors duration-150 focus:outline-none focus:border-[#555555] focus:ring-1 focus:ring-[#555555] disabled:opacity-50 ${
            error ? 'border-rose-500/80' : 'border-[#262626]'
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#666666] text-xs">
          ▼
        </div>
        {error && <p className="mt-1 text-[11px] text-rose-400">{error}</p>}
      </div>
    );
  }
);
Select.displayName = 'Select';

export function Label({
  children,
  className = '',
  required = false,
}: {
  children: React.ReactNode;
  className?: string;
  required?: boolean;
}) {
  return (
    <label className={`block text-xs font-medium text-[#a1a1a1] mb-1.5 ${className}`}>
      {children}
      {required && <span className="ml-1 text-rose-400">*</span>}
    </label>
  );
}

export function ErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-md border border-rose-900/40 bg-rose-950/20 px-3 py-2 text-xs text-rose-300 animate-in fade-in">
      {message}
    </div>
  );
}
