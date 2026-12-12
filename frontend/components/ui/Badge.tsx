"use client";

import React from "react";

export interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "accent" | "warning" | "success" | "outline";
  size?: "sm" | "md";
  className?: string;
}

export function Badge({
  children,
  variant = "default",
  size = "sm",
  className = "",
}: BadgeProps) {
  const sizeStyles = {
    sm: "text-[10px] px-2 py-0.5",
    md: "text-[11px] px-2.5 py-1",
  };

  const variantStyles = {
    default: "bg-[#0c0c0f] text-neutral-300 border border-[#1c1c1f]",
    accent: "bg-[#9F1239]/15 text-[#E11D48] border border-[#9F1239]/40",
    warning: "bg-amber-950/40 text-amber-300 border border-amber-700/40",
    success: "bg-emerald-950/40 text-emerald-300 border border-emerald-700/40",
    outline: "bg-transparent text-neutral-400 border border-[#1c1c1f]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.1em] rounded-[2px] ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
