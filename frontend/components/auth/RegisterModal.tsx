"use client";

import React, { useState, useRef } from "react";
import { Upload, Trash2, Building, User as UserIcon, AlertCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { PendingGoogleUser, useAuth } from "@/context/AuthContext";
import { OCCUPATION_OPTIONS } from "@/types/user.types";

function RegisterFormBody({ pendingGoogleUser }: { pendingGoogleUser: PendingGoogleUser }) {
  const { completeRegistration, cancelRegistration, authActionLoading, error } = useAuth();

  const [firstName, setFirstName] = useState(pendingGoogleUser.suggestedFirstName || "");
  const [lastName, setLastName] = useState(pendingGoogleUser.suggestedLastName || "");
  const [occupation, setOccupation] = useState("");
  const [company, setCompany] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    pendingGoogleUser.photoUrl || null
  );
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!ext || !["png", "jpg", "jpeg"].includes(ext)) {
      setFormErrors((prev) => ({
        ...prev,
        photo: "Escolha uma imagem PNG ou JPG.",
      }));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFormErrors((prev) => ({
        ...prev,
        photo: "A imagem deve ter no máximo 5 MB.",
      }));
      return;
    }

    setPhotoFile(file);
    setFormErrors((prev) => {
      const copy = { ...prev };
      delete copy.photo;
      return copy;
    });

    const reader = new FileReader();
    reader.onload = () => {
      setPhotoPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!firstName.trim()) errors.firstName = "Informe seu nome.";
    if (!lastName.trim()) errors.lastName = "Informe seu sobrenome.";
    if (!occupation.trim()) errors.occupation = "Selecione sua ocupação.";
    if (!company.trim()) errors.company = "Informe onde trabalha ou estuda.";

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    await completeRegistration({
      firstName,
      lastName,
      occupation,
      company,
      photoFile,
      photoPreview,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="flex items-start gap-2.5 p-3 bg-[#9F1239]/15 border border-[#9F1239]/40 rounded-[2px] text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-[#E11D48] mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-2">
        <span className="block font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-300">
          Foto de perfil (opcional)
        </span>
        <div className="flex items-center gap-4 p-3.5 bg-[#0a0a0c] border border-[#1c1c1f] rounded-[2px]">
          <div className="w-12 h-12 rounded-[2px] overflow-hidden bg-[#050505] border border-white/[0.12] flex items-center justify-center shrink-0">
            {photoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoPreview}
                alt="Prévia da foto"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserIcon className="w-5 h-5 text-neutral-500" />
            )}
          </div>

          <div className="flex-1 space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              onChange={handlePhotoSelect}
              className="hidden"
            />
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Upload className="w-3.5 h-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {photoPreview ? "Trocar" : "Escolher"}
              </Button>
              {photoPreview && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={handleRemovePhoto}
                >
                  Remover
                </Button>
              )}
            </div>
            <p className="text-[11px] text-neutral-500">PNG ou JPG (até 5 MB)</p>
          </div>
        </div>
        {formErrors.photo && (
          <p className="text-xs text-[#E11D48]">{formErrors.photo}</p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Nome"
          required
          placeholder="Seu nome"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          error={formErrors.firstName}
        />
        <Input
          label="Sobrenome"
          required
          placeholder="Seu sobrenome"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          error={formErrors.lastName}
        />
      </div>

      <Select
        label="Ocupação"
        required
        placeholder="Selecione sua ocupação..."
        options={OCCUPATION_OPTIONS}
        value={occupation}
        onChange={(e) => setOccupation(e.target.value)}
        error={formErrors.occupation}
      />

      <Input
        label="Empresa ou instituição"
        required
        placeholder="Ex: Freelancer, Estudante, Empresa..."
        value={company}
        onChange={(e) => setCompany(e.target.value)}
        error={formErrors.company}
        leftIcon={<Building className="w-4 h-4" />}
      />

      <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-white/[0.08]">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={cancelRegistration}
          disabled={authActionLoading}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          isLoading={authActionLoading}
        >
          Entrar como membro
        </Button>
      </div>
    </form>
  );
}

export function RegisterModal() {
  const { isPendingRegistration, pendingGoogleUser, cancelRegistration } = useAuth();

  if (!isPendingRegistration || !pendingGoogleUser) {
    return null;
  }

  return (
    <Modal
      isOpen={isPendingRegistration}
      onClose={cancelRegistration}
      title="Bem-vindo ao Matias.log"
      description="Preencha rapidamente seu perfil de membro para curtir e comentar nos artigos."
      maxWidth="md"
    >
      <RegisterFormBody
        key={pendingGoogleUser.firebaseUid}
        pendingGoogleUser={pendingGoogleUser}
      />
    </Modal>
  );
}
