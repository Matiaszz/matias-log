"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { GoogleIcon } from "@/components/ui/Icons";

interface GoogleLoginButtonProps {
  onClick: () => void;
  isLoading?: boolean;
  disabled?: boolean;
  text?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function GoogleLoginButton({
  onClick,
  isLoading = false,
  disabled = false,
  text = "Entrar com Google",
  size = "md",
  className = "",
}: GoogleLoginButtonProps) {
  const sizeClasses =
    size === "lg"
      ? "py-3 px-5 text-xs"
      : size === "sm"
      ? "py-2 px-3.5 text-[11px]"
      : "py-2.5 px-4 text-[11px]";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isLoading}
      aria-label={text}
      className={`inline-flex items-center justify-center gap-2.5 rounded-[2px] border border-white/[0.14] bg-[#0a0a0c] text-neutral-100 hover:text-white hover:border-white/40 hover:bg-[#101014] font-mono uppercase tracking-[0.12em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9F1239] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none ${sizeClasses} ${className}`}
    >
      {isLoading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
      ) : (
        <GoogleIcon className="w-4 h-4 shrink-0" />
      )}
      <span>{isLoading ? "Entrando..." : text}</span>
    </button>
  );
}
