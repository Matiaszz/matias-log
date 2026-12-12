"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, MessageSquare, PenLine } from "lucide-react";
import { PostSummary } from "@/types/post.types";
import { formatEditorialDate } from "@/lib/format";
import { getPostPath } from "@/lib/post-url";
import { LikeButton } from "@/components/blog/LikeButton";
import { Badge } from "@/components/ui/Badge";

interface PostRowProps {
  post: PostSummary;
  searchQuery?: string;
  isCreator?: boolean;
  onTagClick?: (tag: string) => void;
  onLikeChange?: (postId: string, next: { liked: boolean; likesCount: number }) => void;
}

function highlightQuery(text: string, query?: string): React.ReactNode {
  const trimmed = (query || "").trim();
  if (!trimmed) return text;

  const terms = trimmed
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

  if (terms.length === 0) return text;

  const regex = new RegExp(`(${terms.join("|")})`, "gi");
  const parts = text.split(regex);

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="bg-[#9F1239]/35 text-white px-0.5 rounded-[1px]"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export function PostRow({
  post,
  searchQuery,
  isCreator = false,
  onTagClick,
  onLikeChange,
}: PostRowProps) {
  const previewText = post.matchSnippet || post.excerpt;
  const postPath = getPostPath(post);

  return (
    <article className="article-row border-b border-[#1c1c1f] py-8 sm:py-9">
      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          post.coverImageUrl ? "lg:grid-cols-[1fr_240px]" : ""
        }`}
      >
        <div className="space-y-3.5 min-w-0">
          {/* Metadata strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[11px] uppercase tracking-[0.11em]">
            <span className="text-accent">{post.category}</span>
            <span className="text-neutral-700">—</span>
            <span className="text-neutral-400">
              {formatEditorialDate(post.publishedAt || post.createdAt)}
            </span>
            <span className="text-neutral-700">·</span>
            <span className="text-neutral-500">
              {post.readingTimeMinutes} min de leitura
            </span>
            {post.status === "draft" && (
              <Badge variant="warning" size="sm">
                Rascunho
              </Badge>
            )}
            {post.status === "hidden" && (
              <Badge variant="outline" size="sm">
                Oculto
              </Badge>
            )}
            {post.featured && post.status === "published" && (
              <Badge variant="accent" size="sm">
                Destaque
              </Badge>
            )}
          </div>

          {/* Title & Excerpt */}
          <Link
            href={postPath}
            className="block group space-y-2 focus-visible:outline-none"
          >
            <h3 className="article-title text-xl sm:text-2xl font-bold text-[#F5F5F5] tracking-tight leading-snug transition-colors flex items-start gap-2">
              <span>{highlightQuery(post.title, searchQuery)}</span>
              <ArrowUpRight className="article-arrow w-5 h-5 text-neutral-500 shrink-0 mt-1 transition-transform" />
            </h3>
            <p className="text-sm sm:text-[15px] text-neutral-400 leading-relaxed max-w-[68ch]">
              {highlightQuery(previewText, searchQuery)}
            </p>
          </Link>

          {/* Tags & Engagement Bar */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {post.tags.slice(0, 5).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick?.(tag)}
                  className="font-mono text-[11px] px-2 py-0.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] text-neutral-400 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              {post.status === "published" && (
                <>
                  <LikeButton
                    postId={post.id}
                    initialLiked={post.likedByMe}
                    initialCount={post.likesCount}
                    onChange={(next) => onLikeChange?.(post.id, next)}
                  />
                  <Link
                    href={`${postPath}#comentarios`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-white/[0.10] font-mono text-[11px] text-neutral-400 hover:text-white hover:border-white/30 transition-colors"
                    aria-label={`${post.commentsCount} comentários`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{post.commentsCount}</span>
                  </Link>
                </>
              )}

              {isCreator && (
                <Link
                  href={`/escrever/${post.id}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#9F1239]/40 bg-[#9F1239]/10 font-mono text-[11px] uppercase tracking-[0.08em] text-[#E11D48] hover:bg-[#9F1239]/20 transition-colors"
                >
                  <PenLine className="w-3 h-3" />
                  <span>Editar</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Optional Editorial Cover Thumbnail — Zero Hover Image Transform */}
        {post.coverImageUrl && (
          <Link
            href={postPath}
            className="block rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] overflow-hidden aspect-[16/10] w-full"
            aria-label={`Ler ${post.title}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.coverImageUrl}
              alt={post.title}
              className="w-full h-full object-cover block"
              loading="lazy"
            />
          </Link>
        )}
      </div>
    </article>
  );
}
