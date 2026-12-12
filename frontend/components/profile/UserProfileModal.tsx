"use client";

import React, { useEffect, useState } from "react";
import { Briefcase, Building, Calendar, ExternalLink, Globe } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { GithubIcon, LinkedinIcon } from "@/components/ui/Icons";
import { userService } from "@/lib/services/user.service";
import { UserResponseDto, UserRole } from "@/types/user.types";
import { formatMemberSince } from "@/lib/format";

interface UserProfileModalProps {
  userId: string | null;
  fallbackName?: string;
  onClose: () => void;
}

export function UserProfileModal({
  userId,
  fallbackName,
  onClose,
}: UserProfileModalProps) {
  const [profile, setProfile] = useState<UserResponseDto | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const isOpen = Boolean(userId);
  const loading = isOpen && loadedUserId !== userId;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    async function fetchProfile() {
      const res = await userService.getPublicProfile(userId!);
      if (cancelled) return;
      if (res.success && res.data) {
        setProfile(res.data);
        setNotFound(false);
      } else {
        setProfile(null);
        setNotFound(true);
      }
      setLoadedUserId(userId);
    }

    fetchProfile();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!isOpen) return null;

  const isAuthor = profile?.role === UserRole.CREATOR;
  const memberSince = profile ? formatMemberSince(profile.createdAt) : "";
  const hasLinks = Boolean(
    profile?.linkedinUrl || profile?.githubUrl || profile?.websiteUrl
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        profile
          ? `${profile.firstName} ${profile.lastName}`.trim()
          : fallbackName || "Perfil"
      }
      maxWidth="md"
    >
      {loading ? (
        <div className="space-y-5 py-2">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-[2px] bg-[#121216] animate-pulse shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-44 bg-[#141418] animate-pulse" />
              <div className="h-3.5 w-32 bg-[#101014] animate-pulse" />
            </div>
          </div>
          <div className="h-20 w-full bg-[#0a0a0c] border border-[#1c1c1f] animate-pulse" />
        </div>
      ) : notFound || !profile ? (
        <div className="py-8 text-center space-y-2">
          <p className="text-sm font-medium text-white">Perfil indisponível</p>
          <p className="text-xs text-neutral-400">
            Não foi possível carregar as informações deste membro.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Identity Block — Zero UUID, Zero Technical Jargon */}
          <div className="flex items-start gap-4 p-4 bg-[#0a0a0c] border border-[#1c1c1f] rounded-[2px]">
            <UserAvatar
              photoUrl={profile.photoUrl}
              firstName={profile.firstName}
              lastName={profile.lastName}
              isCreator={isAuthor}
              size="lg"
            />
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-semibold text-white">
                  {profile.firstName} {profile.lastName}
                </h3>
                <Badge variant={isAuthor ? "accent" : "default"}>
                  {isAuthor ? "Autor" : "Membro"}
                </Badge>
              </div>

              {profile.occupation && (
                <div className="flex items-center gap-2 text-sm text-neutral-300">
                  <Briefcase className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  <span className="truncate">{profile.occupation}</span>
                </div>
              )}

              {profile.company && (
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <Building className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  <span className="truncate">{profile.company}</span>
                </div>
              )}
            </div>
          </div>

          {memberSince && (
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-neutral-400">
              <Calendar className="w-3.5 h-3.5 text-accent" />
              <span>No blog desde {memberSince}</span>
            </div>
          )}

          {/* Social Links */}
          <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400">
              Links
            </p>

            {hasLinks ? (
              <div className="grid grid-cols-1 gap-2">
                {profile.linkedinUrl && (
                  <a
                    href={profile.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] hover:border-white/35 text-sm text-neutral-200 hover:text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <LinkedinIcon className="w-4 h-4 text-neutral-400" />
                      <span>LinkedIn</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-neutral-500" />
                  </a>
                )}
                {profile.githubUrl && (
                  <a
                    href={profile.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] hover:border-white/35 text-sm text-neutral-200 hover:text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <GithubIcon className="w-4 h-4 text-neutral-400" />
                      <span>GitHub</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-neutral-500" />
                  </a>
                )}
                {profile.websiteUrl && (
                  <a
                    href={profile.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] hover:border-white/35 text-sm text-neutral-200 hover:text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Globe className="w-4 h-4 text-neutral-400" />
                      <span>Site pessoal</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-neutral-500" />
                  </a>
                )}
              </div>
            ) : (
              <p className="text-xs text-neutral-500">
                Nenhum link público adicionado ainda.
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
