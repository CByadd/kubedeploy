import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'sm', loading = false, icon, children, className = '', disabled, ...props }, ref) => {
    const base = 'inline-flex items-center justify-center font-medium rounded-md transition-all duration-150 ease-out select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]';

    const sizes = {
      xs: 'h-7 px-2.5 text-xs gap-1.5',
      sm: 'h-8 px-3 text-xs gap-1.5',
      md: 'h-9 px-3.5 text-sm gap-2',
      lg: 'h-10 px-4 text-sm gap-2',
    };

    const variants = {
      primary: 'bg-white text-black hover:bg-neutral-200 border border-white font-medium shadow-sm',
      secondary: 'bg-[#121212] text-[#ededed] border border-[#262626] hover:bg-[#1c1c1c] hover:border-[#333333]',
      ghost: 'bg-transparent text-[#888888] hover:text-[#ededed] hover:bg-[#181818]',
      danger: 'bg-rose-950/30 text-rose-400 border border-rose-900/50 hover:bg-rose-950/60 hover:border-rose-700/60',
      outline: 'bg-transparent text-[#ededed] border border-[#2e2e2e] hover:bg-[#161616] hover:border-[#404040]',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
        {...props}
      >
        {loading ? <Loader2 size={size === 'xs' ? 12 : 14} className="animate-spin" /> : icon ? <span className="shrink-0">{icon}</span> : null}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
