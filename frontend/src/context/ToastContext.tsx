import React, { createContext, useContext, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType>({
  showToast: () => {},
});

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev.filter(toast => toast.message !== message || toast.type !== type).slice(-1), { id, message, type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed inset-x-3 top-3 z-50 flex flex-col gap-2 pointer-events-none sm:inset-x-auto sm:right-5 sm:top-5 sm:w-96">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-card border bg-surface p-3 text-sm text-fg shadow-lg ${
                toast.type === 'success'
                  ? 'border-success/30'
                  : toast.type === 'error'
                  ? 'border-danger/30'
                  : toast.type === 'warning'
                  ? 'border-warning/30'
                  : 'border-info/30'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-success" />}
                {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-danger" />}
                {toast.type === 'warning' && <AlertCircle className="w-4 h-4 text-warning" />}
                {toast.type === 'info' && <Info className="w-4 h-4 text-info" />}
              </div>
              <div role={toast.type === 'error' ? 'alert' : 'status'} className="min-w-0 flex-1 break-words font-medium leading-relaxed">
                {toast.message}
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                type="button"
                aria-label="Đóng thông báo"
                className="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
