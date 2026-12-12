"use client";

import React, { useState } from "react";
import { User } from "lucide-react";
import { DEFAULT_PROFILE_PICTURE } from "@/types/user.types";

interface UserAvatarProps {
  photoUrl?: string | null;
  firstName?: string;
  lastName?: string;
  isCreator?: boolean;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  onClick?: () => void;
}

const sizeConfig = {
  xs: { container: "w-6 h-6 text-[10px]", icon: "w-3 h-3" },
  sm: { container: "w-8 h-8 text-xs", icon: "w-4 h-4" },
  md: { container: "w-10 h-10 text-sm", icon: "w-5 h-5" },
  lg: { container: "w-14 h-14 text-base", icon: "w-6 h-6" },
  xl: { container: "w-20 h-20 text-xl", icon: "w-9 h-9" },
};

export function UserAvatar({
  photoUrl,
  firstName = "",
  lastName = "",
  isCreator = false,
  size = "md",
  className = "",
  onClick,
}: UserAvatarProps) {
  // Track which specific URL failed so switching to a new photoUrl renders immediately
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const cfg = sizeConfig[size];

  const hasRealPhoto =
    Boolean(photoUrl) &&
    photoUrl !== DEFAULT_PROFILE_PICTURE &&
    (photoUrl?.startsWith("http://") ||
      photoUrl?.startsWith("https://") ||
      photoUrl?.startsWith("data:image")) &&
    failedUrl !== photoUrl;

  const initials =
    `${firstName ? firstName.charAt(0).toUpperCase() : ""}${
      lastName ? lastName.charAt(0).toUpperCase() : ""
    }` || "M";

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${
        onClick ? "cursor-pointer" : ""
      } ${className}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      title={`${firstName} ${lastName}`.trim() || "Perfil"}
    >
      <div
        className={`${cfg.container} rounded-[2px] overflow-hidden flex items-center justify-center bg-[#0c0c0f] text-neutral-200 select-none border ${
          isCreator ? "border-[#9F1239]" : "border-white/[0.14]"
        }`}
      >
        {hasRealPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={photoUrl!}
            src={photoUrl!}
            alt={`${firstName} ${lastName}`.trim() || "Foto de perfil"}
            onError={() => setFailedUrl(photoUrl!)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center font-mono font-medium text-neutral-300">
            {firstName ? (
              <span>{initials}</span>
            ) : (
              <User className={`${cfg.icon} text-neutral-400`} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
