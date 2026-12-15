import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface Props {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<Props> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] no-print"
    >
      {toasts.map((toast) => {
        const style =
          toast.type === 'success'
            ? 'bg-emerald-900 text-white border-emerald-700'
            : toast.type === 'error'
            ? 'bg-red-900 text-white border-red-700'
            : toast.type === 'warning'
            ? 'bg-amber-900 text-white border-amber-700'
            : 'bg-stone-900 text-white border-stone-700';

        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
            ? AlertCircle
            : toast.type === 'warning'
            ? AlertTriangle
            : Info;

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium ${style}`}
          >
            {toast.iconKind === 'birthday' ? (
              <img
                src="./icons/notif-cake.png"
                alt="أيقونة عيد الميلاد"
                className="w-7 h-7 rounded-full shrink-0 object-contain"
              />
            ) : toast.iconKind === 'visitation' ? (
              <img
                src="./icons/notif-cross.png"
                alt="صليب الافتقاد"
                className="w-7 h-7 rounded-full shrink-0 object-contain"
              />
            ) : (
              <Icon className="w-4 h-4 shrink-0" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="إغلاق الإشعار"
              className="p-1 rounded-md opacity-75 hover:opacity-100 transition-opacity"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
