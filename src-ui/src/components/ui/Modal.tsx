import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  title: string;
  description?: string;
  isOpen?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'screen';
}

export function Modal({
  title,
  description,
  isOpen = true,
  onClose,
  children,
  maxWidth = 'md',
}: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!isOpen) return null;

  const widths = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    screen: 'max-w-[min(1600px,96vw)]', // log viewers and other wide content
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={e => e.stopPropagation()}
        className={`w-full ${widths[maxWidth]} rounded-xl border border-[#262626] bg-[#0c0c0c] text-[#ededed] shadow-2xl animate-in zoom-in-95 duration-150 overflow-hidden`}
      >
        <div className="flex items-start justify-between border-b border-[#1f1f1f] px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold tracking-tight text-[#ededed]">{title}</h3>
            {description && <p className="mt-1 text-xs text-[#888888]">{description}</p>}
          </div>
          <button
            onClick={onClose}
            className="text-[#666666] hover:text-[#ededed] p-1 rounded transition-colors"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
