"use client";

import React, { useState, useRef } from "react";
import {
  Globe,
  Building,
  Upload,
  CheckCircle2,
  AlertCircle,
  Camera,
  LogOut,
  ExternalLink,
} from "lucide-react";
import { LinkedinIcon, GithubIcon } from "@/components/ui/Icons";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { useAuth } from "@/context/AuthContext";
import { OCCUPATION_OPTIONS, UserResponseDto } from "@/types/user.types";
import { formatMemberSince } from "@/lib/format";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function ProfileFormBody({
  user,
  isCreator,
  onClose,
}: {
  user: UserResponseDto;
  isCreator: boolean;
  onClose: () => void;
}) {
  const { updateProfile, uploadProfilePicture, signOut, authActionLoading, error } = useAuth();

  const [firstName, setFirstName] = useState(user.firstName || "");
  const [lastName, setLastName] = useState(user.lastName || "");
  const [occupation, setOccupation] = useState(user.occupation || "");
  const [company, setCompany] = useState(user.company || "");
  const [linkedinUrl, setLinkedinUrl] = useState(user.linkedinUrl || "");
  const [githubUrl, setGithubUrl] = useState(user.githubUrl || "");
  const [websiteUrl, setWebsiteUrl] = useState(user.websiteUrl || "");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateUrl = (url: string): boolean => {
    if (!url.trim()) return true;
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!ext || !["png", "jpg", "jpeg"].includes(ext)) {
      setFormErrors((prev) => ({
        ...prev,
        photo: "Escolha uma imagem no formato PNG ou JPG.",
      }));
      return;
    }

    setFormErrors((prev) => {
      const next = { ...prev };
      delete next.photo;
      return next;
    });

    const success = await uploadProfilePicture(file);
    if (success) {
      setSuccessMessage("Foto atualizada.");
      setTimeout(() => setSuccessMessage(null), 2800);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!firstName.trim()) errors.firstName = "Informe seu nome.";
    if (!lastName.trim()) errors.lastName = "Informe seu sobrenome.";
    if (!occupation.trim()) errors.occupation = "Selecione sua área ou ocupação.";
    if (!company.trim()) errors.company = "Informe sua empresa ou instituição.";

    if (linkedinUrl && !validateUrl(linkedinUrl)) {
      errors.linkedinUrl = "Informe um endereço válido começando com https://";
    }
    if (githubUrl && !validateUrl(githubUrl)) {
      errors.githubUrl = "Informe um endereço válido começando com https://";
    }
    if (websiteUrl && !validateUrl(websiteUrl)) {
      errors.websiteUrl = "Informe um endereço válido começando com https://";
    }

    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const ok = await updateProfile({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      occupation: occupation.trim(),
      company: company.trim(),
      linkedinUrl: linkedinUrl.trim(),
      githubUrl: githubUrl.trim(),
      websiteUrl: websiteUrl.trim(),
    });

    if (ok) {
      setSuccessMessage("Perfil atualizado.");
      setTimeout(() => {
        setSuccessMessage(null);
        onClose();
      }, 1000);
    }
  };

  const handleSignOut = async () => {
    onClose();
    await signOut();
  };

  const memberSince = formatMemberSince(user.createdAt);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-[#0a0a0c] border border-[#1c1c1f] rounded-[2px]">
        <div className="flex items-center gap-4">
          <div className="relative">
            <UserAvatar
              photoUrl={user.photoUrl}
              firstName={user.firstName}
              lastName={user.lastName}
              isCreator={isCreator}
              size="lg"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-1.5 -right-1.5 p-1.5 bg-[#0a0a0c] hover:bg-[#141418] text-neutral-200 rounded-[2px] border border-white/[0.18] transition-colors cursor-pointer"
              title="Alterar foto"
              aria-label="Alterar foto de perfil"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-base font-semibold text-white truncate">
                {user.firstName} {user.lastName}
              </p>
              <Badge variant={isCreator ? "accent" : "default"}>
                {isCreator ? "Autor" : "Membro"}
              </Badge>
            </div>
            <p className="text-sm text-neutral-400 truncate">
              {user.occupation}
              {user.company ? ` · ${user.company}` : ""}
            </p>
            {memberSince && (
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-neutral-500">
                No blog desde {memberSince}
              </p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<Upload className="w-3.5 h-3.5" />}
          onClick={() => fileInputRef.current?.click()}
          isLoading={authActionLoading}
        >
          Trocar foto
        </Button>
      </div>

      {formErrors.photo && (
        <p className="text-xs text-[#E11D48]">{formErrors.photo}</p>
      )}

      {(user.linkedinUrl || user.githubUrl || user.websiteUrl) && (
        <div className="flex flex-wrap items-center gap-2">
          {user.linkedinUrl && (
            <a
              href={user.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] text-xs text-neutral-300 hover:text-white hover:border-white/30 transition-colors"
            >
              <LinkedinIcon className="w-3.5 h-3.5" />
              <span>LinkedIn</span>
              <ExternalLink className="w-3 h-3 text-neutral-500" />
            </a>
          )}
          {user.githubUrl && (
            <a
              href={user.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] text-xs text-neutral-300 hover:text-white hover:border-white/30 transition-colors"
            >
              <GithubIcon className="w-3.5 h-3.5" />
              <span>GitHub</span>
              <ExternalLink className="w-3 h-3 text-neutral-500" />
            </a>
          )}
          {user.websiteUrl && (
            <a
              href={user.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] text-xs text-neutral-300 hover:text-white hover:border-white/30 transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Site</span>
              <ExternalLink className="w-3 h-3 text-neutral-500" />
            </a>
          )}
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-emerald-950/30 border border-emerald-800/50 text-emerald-200 text-xs rounded-[2px] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-[#9F1239]/15 border border-[#9F1239]/40 text-rose-200 text-xs rounded-[2px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Nome"
          required
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          error={formErrors.firstName}
        />
        <Input
          label="Sobrenome"
          required
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          error={formErrors.lastName}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select
          label="Ocupação"
          required
          options={OCCUPATION_OPTIONS}
          value={occupation}
          onChange={(e) => setOccupation(e.target.value)}
          error={formErrors.occupation}
        />
        <Input
          label="Empresa ou instituição"
          required
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          error={formErrors.company}
          leftIcon={<Building className="w-4 h-4" />}
        />
      </div>

      <div className="space-y-3 pt-2 border-t border-white/[0.08]">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400">
          Links pessoais (opcional)
        </p>

        <Input
          label="LinkedIn"
          placeholder="https://linkedin.com/in/seuperfil"
          value={linkedinUrl}
          onChange={(e) => setLinkedinUrl(e.target.value)}
          error={formErrors.linkedinUrl}
          leftIcon={<LinkedinIcon className="w-4 h-4" />}
        />

        <Input
          label="GitHub"
          placeholder="https://github.com/seuperfil"
          value={githubUrl}
          onChange={(e) => setGithubUrl(e.target.value)}
          error={formErrors.githubUrl}
          leftIcon={<GithubIcon className="w-4 h-4" />}
        />

        <Input
          label="Site pessoal"
          placeholder="https://seusite.com"
          value={websiteUrl}
          onChange={(e) => setWebsiteUrl(e.target.value)}
          error={formErrors.websiteUrl}
          leftIcon={<Globe className="w-4 h-4" />}
        />
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          leftIcon={<LogOut className="w-3.5 h-3.5" />}
          onClick={handleSignOut}
        >
          Sair da conta
        </Button>

        <div className="flex items-center justify-end gap-2.5">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={authActionLoading}
          >
            Salvar perfil
          </Button>
        </div>
      </div>
    </form>
  );
}

export function ProfileModal({ isOpen, onClose }: ProfileModalProps) {
  const { user, isCreator } = useAuth();

  if (!user) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Seu perfil"
      description="Como seu nome e informações aparecem nos comentários do blog."
      maxWidth="lg"
    >
      {isOpen && (
        <ProfileFormBody
          key={`${user.id}-${user.firstName}-${user.lastName}`}
          user={user}
          isCreator={isCreator}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}
