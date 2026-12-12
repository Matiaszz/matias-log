import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";

export function Footer() {
  return (
    <footer className="border-t border-[#1c1c1f] bg-[#050505] mt-20">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <BrandLogo fill="#9F1239" className="h-6 w-auto" decorative />
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-white tracking-tight">
              Matias<span className="text-accent font-mono">.log</span>
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-neutral-500">
              © {new Date().getFullYear()} Allan Matias
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400">
          <Link href="/" className="hover:text-white transition-colors">
            Artigos
          </Link>
          <a
            href="https://allanmatias.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            Portfólio ↗
          </a>
          <a
            href="https://github.com/Matiaszz"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            GitHub ↗
          </a>
          <a
            href="https://www.linkedin.com/in/matiassdev/"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            LinkedIn ↗
          </a>
        </div>
      </div>
    </footer>
  );
}
