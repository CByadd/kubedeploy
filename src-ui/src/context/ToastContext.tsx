import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
  duration?: number;
}

interface ToastContextType {
  toast: {
    success: (title: string, description?: string) => void;
    error: (title: string, description?: string) => void;
    warning: (title: string, description?: string) => void;
    info: (title: string, description?: string) => void;
  };
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const addToast = useCallback((type: ToastItem['type'], title: string, description?: string, duration = 4000) => {
    const id = Math.random().toString(36).substring(2, 9);
    const item: ToastItem = { id, type, title, description, duration };
    setToasts(prev => [...prev.slice(-4), item]);

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
  }, [removeToast]);

  const toast = {
    success: (title: string, desc?: string) => addToast('success', title, desc),
    error: (title: string, desc?: string) => addToast('error', title, desc, 6000),
    warning: (title: string, desc?: string) => addToast('warning', title, desc, 5000),
    info: (title: string, desc?: string) => addToast('info', title, desc),
  };

  return (
    <ToastContext.Provider value={{ toast, removeToast }}>
      {children}
      {/* Toast viewport */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map(t => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border border-[#262626] bg-[#0c0c0c] text-white shadow-2xl transition-all duration-200 animate-in fade-in slide-in-from-bottom-2"
            role="status"
          >
            <div className="shrink-0 mt-0.5">
              {t.type === 'success' && <CheckCircle2 size={16} className="text-emerald-400" />}
              {t.type === 'error' && <AlertCircle size={16} className="text-rose-400" />}
              {t.type === 'warning' && <AlertTriangle size={16} className="text-amber-400" />}
              {t.type === 'info' && <Info size={16} className="text-sky-400" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[#ededed] leading-tight">{t.title}</p>
              {t.description && <p className="text-[11px] text-[#888888] mt-1 leading-normal break-words">{t.description}</p>}
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="shrink-0 text-[#666666] hover:text-[#ededed] transition-colors p-0.5"
              aria-label="Dismiss toast"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx.toast;
};
