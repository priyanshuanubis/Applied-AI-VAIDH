import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({ open, onClose, title, subtitle, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-[#0F172A]/20 backdrop-blur-[1.5px] transition-opacity"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-[540px] flex-col border-l border-[#E6EAF0] bg-[#FFFFFF] shadow-elevated">
        <div className="flex items-start justify-between gap-4 border-b border-[#E6EAF0] px-6 py-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold leading-snug text-[#0F172A]">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs leading-normal text-[#64748B]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="shrink-0 rounded-lg border border-transparent p-1.5 text-[#64748B] transition hover:border-[#E6EAF0] hover:bg-[#F6F8FB] hover:text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </aside>
    </div>
  );
};
