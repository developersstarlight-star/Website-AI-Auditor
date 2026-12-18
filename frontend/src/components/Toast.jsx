'use client';

import { useState, useEffect } from 'react';
import Icon from '@/lib/icons';

// Global event bus for lightweight, zero-dependency toast dispatch
let toastListeners = [];

export const toast = (optionsOrMessage, type = 'info', duration = 3500) => {
  if (typeof optionsOrMessage === 'object' && optionsOrMessage !== null) {
    const desc = optionsOrMessage.description ? String(optionsOrMessage.description) : '';
    const title = optionsOrMessage.title ? String(optionsOrMessage.title) : '';
    const message = desc ? (title ? `${title}: ${desc}` : desc) : (title || optionsOrMessage.message || '');
    const toastType = optionsOrMessage.type || type || 'info';
    toast.show(message, toastType, optionsOrMessage.duration || duration);
  } else {
    toast.show(String(optionsOrMessage || ''), type, duration);
  }
};

toast.show = (message, type = 'info', duration = 3500) => {
  const id = Date.now() + Math.random().toString(36).slice(2, 7);
  toastListeners.forEach((listener) => listener({ id, message, type, duration }));
};
toast.success = (message, duration) => toast.show(message, 'success', duration);
toast.error = (message, duration) => toast.show(message, 'error', duration);
toast.info = (message, duration) => toast.show(message, 'info', duration);
toast.warning = (message, duration) => toast.show(message, 'warning', duration);

export default function ToastContainer() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const handler = (newToast) => {
      setToasts((prev) => [...prev, newToast]);
      if (newToast.duration) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
        }, newToast.duration);
      }
    };

    toastListeners.push(handler);
    return () => {
      toastListeners = toastListeners.filter((l) => l !== handler);
    };
  }, []);

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-3 pointer-events-none select-none">
      {toasts.map((t) => {
        const typeStyles = {
          success: 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-500/20',
          error: 'bg-rose-600 text-white border-rose-500 shadow-rose-500/20',
          warning: 'bg-amber-600 text-white border-amber-500 shadow-amber-500/20',
          info: 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700 shadow-black/20',
        }[t.type] || 'bg-slate-900 text-white border-slate-700';

        const iconName = {
          success: 'success',
          error: 'error',
          warning: 'warning',
          info: 'info',
        }[t.type] || 'bell';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl border shadow-lg text-xs font-medium backdrop-blur-md transition-all duration-300 transform translate-y-0 opacity-100 animate-slide-in ${typeStyles}`}
          >
            <span className="flex-shrink-0 mt-0.5">
              <Icon name={iconName} size={15} strokeWidth={2} />
            </span>
            <div className="flex-1 leading-relaxed break-words">{t.message}</div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-white/70 hover:text-white transition cursor-pointer flex-shrink-0 ml-1 leading-none"
            >
              <Icon name="close" size={14} strokeWidth={2} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
