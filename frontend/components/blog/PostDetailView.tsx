"use client";

import React, { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  MessageSquare,
  PenLine,
  Share2,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postService } from "@/lib/services/post.service";
import { PostDetail, PostSummary } from "@/types/post.types";
import { formatLongDate } from "@/lib/format";
import { getPostPath } from "@/lib/post-url";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { UserProfileModal } from "@/components/profile/UserProfileModal";
import { MarkdownContent } from "@/components/blog/MarkdownContent";
import { LikeButton } from "@/components/blog/LikeButton";
import { CommentsSection } from "@/components/blog/CommentsSection";
import { RecommendationsSection } from "@/components/blog/RecommendationsSection";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

interface PostDetailViewProps {
  authorId?: string;
  slug: string;
}

export function PostDetailView({ authorId, slug }: PostDetailViewProps) {
  const router = useRouter();
  const { user, isCreator, idToken, getFreshIdToken } = useAuth();

  const [post, setPost] = useState<PostDetail | null>(null);
  const [mostRelevant, setMostRelevant] = useState<PostSummary[]>([]);
  const [mostRecent, setMostRecent] = useState<PostSummary[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [scrollProgress, setScrollProgress] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<{
    userId: string;
    name: string;
  } | null>(null);

  const recordedViewsRef = useRef<Set<string>>(new Set());

  const currentKey = `${authorId || ""}|${slug}|${idToken || ""}`;
  const loading = loadedKey !== currentKey;

  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(
        Math.min(100, Math.max(0, (scrollTop / docHeight) * 100))
      );
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;

    async function fetchArticle() {
      const [postRes, recsRes] = authorId
        ? await Promise.all([
            postService.getPostByAuthorAndSlug(authorId, slug, idToken),
            postService.getPostRecommendationsByAuthorAndSlug(authorId, slug, 3, idToken),
          ])
        : await Promise.all([
            postService.getPost(slug, idToken),
            postService.getPostRecommendations(slug, 3, idToken),
          ]);

      if (cancelled) return;

      if (postRes.success && postRes.data) {
        setPost(postRes.data);
        setNotFound(false);

        // Redirect legacy /post/:slug URLs seamlessly to canonical /post/:authorId/:slug
        if (!authorId && postRes.data.author?.id) {
          router.replace(getPostPath(postRes.data));
        }

        if (postRes.data.status === "published") {
          const viewKey = `${postRes.data.id}|${idToken ? "auth" : "anon"}`;
          if (!recordedViewsRef.current.has(viewKey)) {
            recordedViewsRef.current.add(viewKey);
            postService.recordView(postRes.data.id, idToken).catch(() => undefined);
          }
        }
      } else {
        setPost(null);
        setNotFound(true);
      }

      if (recsRes.success && recsRes.data) {
        setMostRelevant(recsRes.data.mostRelevant);
        setMostRecent(recsRes.data.mostRecent);
      }

      setLoadedKey(currentKey);
    }

    fetchArticle();
    return () => {
      cancelled = true;
    };
  }, [authorId, slug, idToken, currentKey, router]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleVisibility = async () => {
    if (!post || togglingVisibility) return;
    const token = await getFreshIdToken();
    if (!token) return;

    const nextStatus = post.status === "published" ? "hidden" : "published";
    setTogglingVisibility(true);
    const res = await postService.setPostStatus(post.id, nextStatus, token);
    if (res.success && res.data) {
      setPost((prev) =>
        prev
          ? {
              ...prev,
              status: res.data!.status,
              publishedAt: res.data!.publishedAt,
            }
          : prev
      );
    }
    setTogglingVisibility(false);
  };

  const handleDelete = async () => {
    if (!post) return;
    const token = await getFreshIdToken();
    if (!token) return;

    setDeleting(true);
    const res = await postService.deletePost(post.id, token);
    setDeleting(false);

    if (res.success) {
      setIsDeleteModalOpen(false);
      router.push("/");
      router.refresh();
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-[920px] mx-auto px-5 sm:px-8 py-16 space-y-6">
        <div className="h-4 w-32 bg-[#121216] animate-pulse" />
        <div className="h-12 w-4/5 bg-[#141418] animate-pulse" />
        <div className="h-6 w-2/3 bg-[#101014] animate-pulse" />
        <div className="h-64 w-full bg-[#0a0a0c] border border-[#1c1c1f] animate-pulse" />
      </div>
    );
  }

  if (notFound || !post) {
    return (
      <div className="w-full max-w-[920px] mx-auto px-5 sm:px-8 py-24 text-center space-y-5">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-accent">
          404
        </p>
        <h1 className="display-section text-3xl sm:text-4xl font-bold text-white">
          Artigo não encontrado
        </h1>
        <p className="text-sm sm:text-base text-neutral-400 max-w-md mx-auto">
          O artigo pode ter sido removido, ocultado ou ainda não foi publicado.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 border border-white/[0.14] hover:border-white/40 px-5 py-2.5 rounded-[2px] font-mono text-xs uppercase tracking-[0.12em] text-neutral-200 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar para o blog</span>
          </Link>
        </div>
      </div>
    );
  }

  // Always reflect the logged-in author's latest photo/name immediately on screen
  const isViewerAuthor = Boolean(user && user.id === post.author.id);
  const authorFirstName = isViewerAuthor ? user!.firstName : post.author.firstName;
  const authorLastName = isViewerAuthor ? user!.lastName : post.author.lastName;
  const authorPhotoUrl = isViewerAuthor ? user!.photoUrl : post.author.photoUrl;
  const authorOccupation = isViewerAuthor ? user!.occupation : post.author.occupation;

  const heroImageUrl = post.bannerImageUrl || post.coverImageUrl;

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed top-20 left-0 right-0 h-[1px] z-30 pointer-events-none bg-transparent"
      >
        <div
          className="h-full bg-[#9F1239] transition-[width] duration-75"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {post.bannerImageUrl && (
        <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-8">
          <div className="rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] overflow-hidden aspect-[21/8] max-h-[420px] w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.bannerImageUrl}
              alt={`Banner de ${post.title}`}
              className="w-full h-full object-cover block"
            />
          </div>
        </div>
      )}

      <article className="w-full max-w-[920px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Todos os artigos</span>
          </Link>

          {isCreator && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={togglingVisibility}
                leftIcon={
                  post.status === "published" ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )
                }
                onClick={handleToggleVisibility}
              >
                {post.status === "published" ? "Ocultar" : "Publicar"}
              </Button>
              <Link
                href={`/escrever/${post.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[2px] border border-white/[0.14] hover:border-white/40 font-mono text-[11px] uppercase tracking-[0.1em] text-neutral-200 hover:text-white transition-colors"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>Editar</span>
              </Link>
              <Button
                type="button"
                variant="danger"
                size="sm"
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                onClick={() => setIsDeleteModalOpen(true)}
              >
                Excluir
              </Button>
            </div>
          )}
        </div>

        <header className="space-y-6 pb-8 border-b border-[#1c1c1f]">
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.12em]">
            <span className="text-accent">{post.category}</span>
            <span className="text-neutral-700">—</span>
            <span className="text-neutral-400">
              {formatLongDate(post.publishedAt || post.createdAt)}
            </span>
            <span className="text-neutral-700">·</span>
            <span className="text-neutral-500">
              {post.readingTimeMinutes} min de leitura
            </span>
            {post.status === "draft" && (
              <Badge variant="warning">Rascunho</Badge>
            )}
            {post.status === "hidden" && (
              <Badge variant="outline">Oculto</Badge>
            )}
          </div>

          <h1 className="display-section text-3xl sm:text-5xl font-bold text-[#F5F5F5]">
            {post.title}
          </h1>

          {post.subtitle && (
            <p className="text-lg sm:text-xl text-neutral-400 leading-relaxed max-w-[65ch]">
              {post.subtitle}
            </p>
          )}

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <button
              type="button"
              onClick={() =>
                setSelectedProfile({
                  userId: post.author.id,
                  name: `${authorFirstName} ${authorLastName}`.trim(),
                })
              }
              className="flex items-center gap-3 text-left group cursor-pointer focus-visible:outline-none"
            >
              <UserAvatar
                photoUrl={authorPhotoUrl}
                firstName={authorFirstName}
                lastName={authorLastName}
                isCreator
                size="sm"
              />
              <div className="leading-tight">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white group-hover:text-[#E11D48] transition-colors">
                    {authorFirstName} {authorLastName}
                  </span>
                  <Badge variant="accent" size="sm">
                    Autor
                  </Badge>
                </div>
                {authorOccupation && (
                  <span className="text-xs text-neutral-500">
                    {authorOccupation}
                  </span>
                )}
              </div>
            </button>

            {post.status === "published" && (
              <div className="flex items-center gap-2.5">
                <LikeButton
                  postId={post.id}
                  initialLiked={post.likedByMe}
                  initialCount={post.likesCount}
                  size="md"
                  onChange={(next) =>
                    setPost((prev) =>
                      prev
                        ? { ...prev, likedByMe: next.liked, likesCount: next.likesCount }
                        : prev
                    )
                  }
                />
                <a
                  href="#comentarios"
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[2px] border border-white/[0.10] hover:border-white/30 font-mono text-xs text-neutral-300 hover:text-white transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{post.commentsCount}</span>
                </a>
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Copiar link do artigo"
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[2px] border border-white/[0.10] hover:border-white/30 font-mono text-xs text-neutral-300 hover:text-white transition-colors cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-400 hidden sm:inline">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Compartilhar</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </header>

        {!post.bannerImageUrl && heroImageUrl && (
          <div className="my-10 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImageUrl}
              alt={post.title}
              className="w-full max-h-[500px] object-cover block"
            />
          </div>
        )}

        <div className="py-8">
          <MarkdownContent content={post.content} />
        </div>

        <div className="pt-8 border-t border-[#1c1c1f] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex flex-wrap items-center gap-2">
            {post.tags.map((tag) => (
              <Link
                key={tag}
                href={`/?tag=${encodeURIComponent(tag)}`}
                className="font-mono text-[11px] px-2.5 py-1 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] text-neutral-400 hover:text-white hover:border-white/30 transition-colors"
              >
                #{tag}
              </Link>
            ))}
          </div>

          {post.status === "published" && (
            <div className="flex items-center gap-2.5">
              <LikeButton
                postId={post.id}
                initialLiked={post.likedByMe}
                initialCount={post.likesCount}
                size="md"
                onChange={(next) =>
                  setPost((prev) =>
                    prev
                      ? { ...prev, likedByMe: next.liked, likesCount: next.likesCount }
                      : prev
                  )
                }
              />
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[2px] border border-white/[0.10] hover:border-white/30 font-mono text-xs text-neutral-300 hover:text-white transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400">Link copiado</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>Compartilhar</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {post.status === "published" && (
          <CommentsSection
            postId={post.id}
            onCommentsCountChange={(count) =>
              setPost((prev) => (prev ? { ...prev, commentsCount: count } : prev))
            }
          />
        )}
      </article>

      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
        <RecommendationsSection
          id="continue-lendo"
          heading="Continue lendo"
          subtitle="Artigos relacionados mais relevantes e publicações mais recentes do Matias.log."
          mostRelevant={mostRelevant}
          mostRecent={mostRecent}
        />
      </div>

      <UserProfileModal
        userId={selectedProfile?.userId || null}
        fallbackName={selectedProfile?.name}
        onClose={() => setSelectedProfile(null)}
      />

      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Excluir artigo"
        description="Esta ação remove o artigo, curtidas e comentários permanentemente."
        maxWidth="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-neutral-300">
            Tem certeza que deseja excluir <strong className="text-white">{post.title}</strong>?
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsDeleteModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={deleting}
              onClick={handleDelete}
            >
              Confirmar exclusão
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
