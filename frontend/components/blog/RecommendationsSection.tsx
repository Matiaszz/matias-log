"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Heart, MessageSquare } from "lucide-react";
import { PostSummary } from "@/types/post.types";
import { formatEditorialDate } from "@/lib/format";
import { getPostPath } from "@/lib/post-url";

interface RecommendationsSectionProps {
  id?: string;
  heading?: string;
  subtitle?: string;
  mostRelevant: PostSummary[];
  mostRecent: PostSummary[];
  loading?: boolean;
}

export function RecommendationsSection({
  id = "recomendados",
  heading = "Recomendados",
  subtitle = "Alterne entre os artigos mais relevantes e as publicações mais recentes.",
  mostRelevant,
  mostRecent,
  loading = false,
}: RecommendationsSectionProps) {
  const [activeTab, setActiveTab] = useState<"relevant" | "recent">("relevant");

  const activePosts = activeTab === "relevant" ? mostRelevant : mostRecent;

  if (!loading && mostRelevant.length === 0 && mostRecent.length === 0) {
    return null;
  }

  return (
    <section id={id} className="border-t border-[#1c1c1f] py-14 lg:py-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div className="space-y-2">
          <h2 className="display-section text-3xl sm:text-4xl font-bold text-white">
            {heading}
          </h2>
          <p className="text-sm sm:text-base text-neutral-400 max-w-xl">
            {subtitle}
          </p>
        </div>

        {/* Underline Tabs — Same Grammar as Portfolio */}
        <div
          role="tablist"
          aria-label="Critério de recomendação"
          className="flex items-center gap-7 border-b border-white/[0.08] self-start md:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "relevant"}
            onClick={() => setActiveTab("relevant")}
            className={`-mb-px pb-2.5 font-mono text-[11px] tracking-[0.12em] uppercase border-b transition-colors cursor-pointer ${
              activeTab === "relevant"
                ? "text-white border-[#9F1239]"
                : "text-neutral-500 hover:text-neutral-300 border-transparent"
            }`}
          >
            Mais relevantes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "recent"}
            onClick={() => setActiveTab("recent")}
            className={`-mb-px pb-2.5 font-mono text-[11px] tracking-[0.12em] uppercase border-b transition-colors cursor-pointer ${
              activeTab === "recent"
                ? "text-white border-[#9F1239]"
                : "text-neutral-500 hover:text-neutral-300 border-transparent"
            }`}
          >
            Mais recentes
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-[#1c1c1f] border border-[#1c1c1f]">
          {[0, 1, 2].map((skeleton) => (
            <div key={skeleton} className="bg-[#050505] p-6 space-y-4">
              <div className="h-3 w-24 bg-[#121216] animate-pulse" />
              <div className="h-6 w-4/5 bg-[#121216] animate-pulse" />
              <div className="h-12 w-full bg-[#0d0d10] animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-[#1c1c1f] border border-[#1c1c1f]">
          {activePosts.map((post, idx) => (
            <Link
              key={post.id}
              href={getPostPath(post)}
              className="article-row group bg-[#050505] hover:bg-[#0a0a0c] p-6 flex flex-col justify-between gap-6 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9F1239]"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.1em]">
                  <span className="text-accent truncate">{post.category}</span>
                  <span className="text-neutral-500 shrink-0">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>

                <h3 className="article-title text-lg sm:text-xl font-semibold text-neutral-100 leading-snug tracking-tight transition-colors">
                  {post.title}
                </h3>

                <p className="text-sm text-neutral-400 leading-relaxed line-clamp-3">
                  {post.excerpt}
                </p>
              </div>

              <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3 font-mono text-[11px] text-neutral-500">
                <div className="flex items-center gap-3">
                  <span>{formatEditorialDate(post.publishedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.readingTimeMinutes} min</span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="w-3 h-3" />
                    {post.likesCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="w-3 h-3" />
                    {post.commentsCount}
                  </span>
                  <ArrowUpRight className="article-arrow w-3.5 h-3.5 text-neutral-500 transition-transform" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
