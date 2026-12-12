"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl";
}

const maxWidthMap = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-xl",
  xl: "max-w-2xl",
};

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = "md",
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      document.body.style.overflow = "hidden";
    } else if (dialog.open) {
      dialog.close();
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      aria-labelledby={titleId}
      className={`editorial-dialog ${maxWidthMap[maxWidth]}`}
    >
      <div className="rounded-[2px] border border-white/[0.10] bg-[#0a0a0c] shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-2.5rem)] w-full">
        {/* Sticky Editorial Header */}
        <header className="px-6 py-5 border-b border-white/[0.08] bg-[#0a0a0c] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-xl font-semibold tracking-tight text-white"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-sm text-neutral-400">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] border border-white/[0.12] text-neutral-300 hover:text-white hover:border-white/35 transition-colors cursor-pointer shrink-0 font-mono text-[11px] tracking-[0.12em] uppercase"
          >
            <span className="hidden sm:inline">ESC</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto overscroll-contain bg-[#060608] space-y-5">
          {children}
        </div>
      </div>
    </dialog>
  );
}
