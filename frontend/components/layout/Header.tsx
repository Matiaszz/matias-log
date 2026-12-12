"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PenLine, Menu, X, LogOut } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { GoogleLoginButton } from "@/components/auth/GoogleLoginButton";
import { ProfileModal } from "@/components/profile/ProfileModal";

export function Header() {
  const pathname = usePathname();
  const { user, isCreator, loading, authActionLoading, signInWithGoogle, signOut } = useAuth();
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems: {
    href: string;
    label: string;
    active: boolean;
    external?: boolean;
  }[] = [
    { href: "/", label: "Artigos", active: pathname === "/" },
    { href: "/#recomendados", label: "Recomendados", active: false },
    ...(isCreator
      ? [
          {
            href: "/meus-artigos",
            label: "Meus artigos",
            active: pathname === "/meus-artigos",
          },
        ]
      : []),
    {
      href: "https://allanmatias.com",
      label: "Portfólio ↗",
      external: true,
      active: false,
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#050505]/92 backdrop-blur-md border-b border-white/[0.08]">
        <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 h-20 flex items-center justify-between gap-6">
          <Link
            href="/"
            className="flex items-center gap-3 group shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9F1239] rounded-[2px]"
            aria-label="Matias.log — Início"
          >
            <BrandLogo
              fill="#FFFFFF"
              className="h-8 w-auto transition-opacity duration-200 group-hover:opacity-80"
            />
            <span className="text-base font-semibold tracking-tight text-white">
              Matias<span className="text-accent font-mono">.log</span>
            </span>
          </Link>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-8 lg:gap-10 h-full"
          >
            {navItems.map((item) =>
              item.external ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative h-full inline-flex items-center font-mono text-[11px] lg:text-xs tracking-[0.12em] uppercase text-neutral-400 hover:text-white transition-colors"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`relative h-full inline-flex items-center font-mono text-[11px] lg:text-xs tracking-[0.12em] uppercase transition-colors ${
                    item.active ? "text-white" : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.active && (
                    <span className="absolute bottom-0 inset-x-0 h-[1px] bg-[#9F1239]" />
                  )}
                </Link>
              )
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {isCreator && (
              <Link
                href="/escrever"
                className="bg-accent font-mono text-[11px] font-semibold tracking-[0.12em] uppercase px-4 py-2.5 rounded-[2px] transition-colors inline-flex items-center gap-2 shrink-0"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Novo artigo</span>
              </Link>
            )}

            {loading ? (
              <div className="w-24 h-9 bg-[#0a0a0c] border border-[#1c1c1f] rounded-[2px] animate-pulse" />
            ) : user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(true)}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-[2px] border border-white/[0.12] bg-[#0a0a0c] hover:border-white/35 transition-colors cursor-pointer text-left"
                  aria-label="Abrir perfil"
                >
                  <UserAvatar
                    photoUrl={user.photoUrl}
                    firstName={user.firstName}
                    lastName={user.lastName}
                    isCreator={isCreator}
                    size="xs"
                  />
                  <span className="hidden sm:inline text-xs font-medium text-neutral-100 max-w-[130px] truncate">
                    {user.firstName}
                  </span>
                  {isCreator && (
                    <span className="hidden lg:inline font-mono text-[10px] uppercase tracking-[0.1em] text-accent">
                      Autor
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={signOut}
                  aria-label="Sair"
                  title="Sair"
                  className="hidden sm:inline-flex p-2.5 rounded-[2px] border border-white/[0.10] text-neutral-400 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <GoogleLoginButton
                onClick={signInWithGoogle}
                isLoading={authActionLoading}
                size="sm"
                text="Entrar"
              />
            )}

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2.5 rounded-[2px] border border-white/[0.12] text-neutral-300 hover:text-white hover:border-white/35 transition-colors cursor-pointer"
              aria-label={isMobileMenuOpen ? "Fechar menu" : "Abrir menu"}
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isMobileMenuOpen && (
          <nav
            aria-label="Menu mobile"
            className="md:hidden border-t border-white/[0.08] bg-[#050505]"
          >
            <div className="max-w-[1440px] mx-auto px-5 py-2 divide-y divide-white/[0.08]">
              {navItems.map((item) =>
                item.external ? (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="flex items-center justify-between py-4 font-mono text-xs tracking-[0.12em] uppercase text-neutral-400 hover:text-white"
                  >
                    <span>{item.label}</span>
                  </a>
                ) : (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="flex items-center justify-between py-4 font-mono text-xs tracking-[0.12em] uppercase text-neutral-300 hover:text-white"
                  >
                    <span>{item.label}</span>
                    <span className="text-accent" aria-hidden="true">→</span>
                  </Link>
                )
              )}
              {isCreator && (
                <Link
                  href="/escrever"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-between py-4 font-mono text-xs tracking-[0.12em] uppercase text-accent"
                >
                  <span>Escrever novo artigo</span>
                  <span aria-hidden="true">→</span>
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      {user && (
        <ProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
        />
      )}
    </>
  );
}
