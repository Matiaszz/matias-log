"use client";

import React, { ButtonHTMLAttributes, forwardRef } from "react";
import { Loader2 } from "lucide-react";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className = "",
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      type = "button",
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-mono uppercase tracking-[0.1em] rounded-[2px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9F1239] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer select-none";

    const sizeStyles = {
      sm: "text-[11px] px-3 py-2 gap-1.5",
      md: "text-xs px-4 py-2.5 gap-2",
      lg: "text-xs px-6 py-3.5 gap-2",
    };

    const variantStyles = {
      primary: "bg-[#9F1239] text-white hover:bg-[#BE123C] font-semibold",
      secondary:
        "bg-[#0c0c0f] text-neutral-100 hover:bg-[#141418] border border-white/[0.12] hover:border-white/30",
      outline:
        "bg-transparent text-neutral-200 hover:text-white border border-white/[0.14] hover:border-white/40",
      danger:
        "bg-transparent text-[#E11D48] hover:bg-[#9F1239]/15 border border-[#9F1239]/50 hover:border-[#E11D48]",
      ghost:
        "bg-transparent text-neutral-400 hover:text-white hover:bg-white/[0.04]",
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
        ) : (
          leftIcon
        )}
        {children}
        {!isLoading && rightIcon}
      </button>
    );
  }
);

Button.displayName = "Button";
