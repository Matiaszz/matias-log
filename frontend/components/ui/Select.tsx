"use client";

import React, { SelectHTMLAttributes, forwardRef, useId } from "react";
import { ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: (SelectOption | string)[];
  error?: string;
  hint?: string;
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      options,
      error,
      hint,
      placeholder,
      className = "",
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const selectId = id || generatedId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="block font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-300"
          >
            {label} {props.required && <span className="text-[#E11D48]">*</span>}
          </label>
        )}
        <div className="relative flex items-center">
          <select
            ref={ref}
            id={selectId}
            className={`w-full appearance-none bg-[#050505] border ${
              error
                ? "border-[#E11D48] focus:border-[#E11D48]"
                : "border-[#1c1c1f] focus:border-white/40"
            } rounded-[2px] px-3.5 py-2.5 pr-10 text-sm text-[#F5F5F5] focus:outline-none transition-colors disabled:opacity-50 disabled:bg-[#0a0a0c] cursor-pointer ${className}`}
            {...props}
          >
            {placeholder && (
              <option value="" disabled className="bg-[#0a0a0c] text-neutral-500">
                {placeholder}
              </option>
            )}
            {options.map((opt) => {
              const value = typeof opt === "string" ? opt : opt.value;
              const text = typeof opt === "string" ? opt : opt.label;
              return (
                <option key={value} value={value} className="bg-[#0a0a0c] text-[#F5F5F5]">
                  {text}
                </option>
              );
            })}
          </select>
          <div className="absolute right-3 flex items-center pointer-events-none text-neutral-400">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>
        {error && <p className="text-xs text-[#E11D48]">{error}</p>}
        {hint && !error && <p className="text-xs text-neutral-500">{hint}</p>}
      </div>
    );
  }
);

Select.displayName = "Select";
