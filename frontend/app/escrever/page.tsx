"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { PostEditorForm } from "@/components/blog/PostEditorForm";
import { GoogleLoginButton } from "@/components/auth/GoogleLoginButton";

export default function WritePostPage() {
  const { user, isCreator, loading, authActionLoading, signInWithGoogle } = useAuth();

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-neutral-400">
          Verificando acesso...
        </p>
      </div>
    );
  }

  if (!isCreator) {
    return (
      <div className="w-full max-w-lg mx-auto px-5 py-24 text-center space-y-5">
        <div className="mx-auto w-11 h-11 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] flex items-center justify-center text-accent">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="display-section text-2xl sm:text-3xl font-bold text-white">
          Área exclusiva do autor
        </h1>
        <p className="text-sm text-neutral-400 leading-relaxed">
          Apenas o criador do Matias.log pode publicar e editar artigos. Membros podem ler, curtir e comentar em todas as publicações.
        </p>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          {!user && (
            <GoogleLoginButton
              onClick={signInWithGoogle}
              isLoading={authActionLoading}
              size="sm"
              text="Entrar com Google"
            />
          )}
          <Link
            href="/"
            className="inline-flex items-center gap-2 border border-white/[0.14] hover:border-white/40 px-4 py-2.5 rounded-[2px] font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-200 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar aos artigos</span>
          </Link>
        </div>
      </div>
    );
  }

  return <PostEditorForm />;
}
