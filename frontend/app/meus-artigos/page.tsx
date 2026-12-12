"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  Heart,
  Lock,
  MessageSquare,
  PenLine,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postService } from "@/lib/services/post.service";
import {
  CreatorDashboardSummary,
  PostAnalyticsResponse,
  PostStatus,
  PostSummary,
} from "@/types/post.types";
import { UserRole } from "@/types/user.types";
import { formatEditorialDate, formatRelativeTime } from "@/lib/format";
import { getPostPath } from "@/lib/post-url";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { UserProfileModal } from "@/components/profile/UserProfileModal";
import { GoogleLoginButton } from "@/components/auth/GoogleLoginButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

type DashboardSort = "recent" | "views" | "likes" | "comments";
type ActivityTab = "timeline" | "viewers" | "likers" | "comments";

function statusLabel(status: PostStatus): string {
  switch (status) {
    case "published":
      return "Publicado";
    case "hidden":
      return "Oculto";
    case "draft":
      return "Rascunho";
  }
}

function statusVariant(status: PostStatus): "success" | "outline" | "warning" {
  switch (status) {
    case "published":
      return "success";
    case "hidden":
      return "outline";
    case "draft":
      return "warning";
  }
}

export default function MyArticlesDashboardPage() {
  const {
    user,
    isCreator,
    loading: authLoading,
    idToken,
    authActionLoading,
    getFreshIdToken,
    signInWithGoogle,
  } = useAuth();

  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [summary, setSummary] = useState<CreatorDashboardSummary | null>(null);
  const [loadedToken, setLoadedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<PostStatus | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<DashboardSort>("recent");

  const [busyStatusPostId, setBusyStatusPostId] = useState<string | null>(null);
  const [postToDelete, setPostToDelete] = useState<PostSummary | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  // Selected article activity modal ("Quem viu, curtiu e comentou")
  const [selectedPostForAnalytics, setSelectedPostForAnalytics] =
    useState<PostSummary | null>(null);
  const [analytics, setAnalytics] = useState<PostAnalyticsResponse | null>(null);
  const [analyticsLoadedPostId, setAnalyticsLoadedPostId] = useState<string | null>(null);
  const [activityTab, setActivityTab] = useState<ActivityTab>("timeline");
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  // Person Profile Viewer Modal
  const [selectedProfile, setSelectedProfile] = useState<{
    userId: string;
    name: string;
  } | null>(null);

  const loadingDashboard =
    isCreator && Boolean(idToken) && loadedToken !== idToken;
  const loadingAnalytics =
    Boolean(selectedPostForAnalytics) &&
    analyticsLoadedPostId !== selectedPostForAnalytics?.id;

  useEffect(() => {
    if (authLoading || !isCreator || !idToken) return;
    let cancelled = false;

    async function fetchDashboard() {
      const res = await postService.getCreatorDashboard(idToken!);
      if (cancelled) return;
      if (res.success && res.data) {
        setPosts(res.data.items);
        setSummary(res.data.summary);
        setError(null);
      } else {
        setError(res.error?.message || "Não foi possível carregar o painel.");
      }
      setLoadedToken(idToken);
    }

    fetchDashboard();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isCreator, idToken]);

  useEffect(() => {
    if (!selectedPostForAnalytics || !idToken) return;
    let cancelled = false;
    const postId = selectedPostForAnalytics.id;

    async function fetchAnalytics() {
      const res = await postService.getPostAnalytics(postId, idToken!);
      if (cancelled) return;
      if (res.success && res.data) {
        setAnalytics(res.data);
      } else {
        setAnalytics(null);
      }
      setAnalyticsLoadedPostId(postId);
    }

    fetchAnalytics();
    return () => {
      cancelled = true;
    };
  }, [selectedPostForAnalytics, idToken]);

  const recomputeSummary = (nextPosts: PostSummary[]): CreatorDashboardSummary => ({
    totalPosts: nextPosts.length,
    publishedCount: nextPosts.filter((p) => p.status === "published").length,
    draftCount: nextPosts.filter((p) => p.status === "draft").length,
    hiddenCount: nextPosts.filter((p) => p.status === "hidden").length,
    totalViews: nextPosts.reduce((acc, p) => acc + p.viewsCount, 0),
    totalLikes: nextPosts.reduce((acc, p) => acc + p.likesCount, 0),
    totalComments: nextPosts.reduce((acc, p) => acc + p.commentsCount, 0),
  });

  const handleToggleStatus = async (post: PostSummary) => {
    const token = await getFreshIdToken();
    if (!token) return;

    const nextStatus: PostStatus =
      post.status === "published" ? "hidden" : "published";

    setBusyStatusPostId(post.id);
    const res = await postService.setPostStatus(post.id, nextStatus, token);
    if (res.success && res.data) {
      setPosts((prev) => {
        const updated = prev.map((item) =>
          item.id === post.id ? res.data! : item
        );
        setSummary(recomputeSummary(updated));
        return updated;
      });
    }
    setBusyStatusPostId(null);
  };

  const handleDeletePost = async () => {
    if (!postToDelete) return;
    const token = await getFreshIdToken();
    if (!token) return;

    setDeletingPost(true);
    const res = await postService.deletePost(postToDelete.id, token);
    setDeletingPost(false);

    if (res.success) {
      setPosts((prev) => {
        const next = prev.filter((p) => p.id !== postToDelete.id);
        setSummary(recomputeSummary(next));
        return next;
      });
      if (selectedPostForAnalytics?.id === postToDelete.id) {
        setSelectedPostForAnalytics(null);
        setAnalytics(null);
      }
      setPostToDelete(null);
    }
  };

  const handleDeleteCommentFromAnalytics = async (commentId: string) => {
    if (!selectedPostForAnalytics) return;
    const token = await getFreshIdToken();
    if (!token) return;

    setDeletingCommentId(commentId);
    const res = await postService.deleteComment(
      selectedPostForAnalytics.id,
      commentId,
      token
    );
    if (res.success && res.data) {
      const nextCount = res.data.commentsCount;
      setAnalytics((prev) =>
        prev
          ? {
              ...prev,
              post: { ...prev.post, commentsCount: nextCount },
              comments: prev.comments.filter((c) => c.id !== commentId),
              timeline: prev.timeline.filter((e) => e.commentId !== commentId),
            }
          : prev
      );
      setPosts((prev) => {
        const next = prev.map((p) =>
          p.id === selectedPostForAnalytics.id
            ? { ...p, commentsCount: nextCount }
            : p
        );
        setSummary(recomputeSummary(next));
        return next;
      });
    }
    setDeletingCommentId(null);
  };

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = posts.filter((post) => {
      if (statusFilter !== "all" && post.status !== statusFilter) return false;
      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        post.category.toLowerCase().includes(q) ||
        post.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "views":
          return b.viewsCount - a.viewsCount;
        case "likes":
          return b.likesCount - a.likesCount;
        case "comments":
          return b.commentsCount - a.commentsCount;
        case "recent":
        default:
          return (
            (Date.parse(b.updatedAt || b.createdAt) || 0) -
            (Date.parse(a.updatedAt || a.createdAt) || 0)
          );
      }
    });
  }, [posts, statusFilter, searchQuery, sortBy]);

  if (authLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-neutral-400">
          Carregando painel...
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
          Painel exclusivo do autor
        </h1>
        <p className="text-sm text-neutral-400 leading-relaxed">
          O gerenciamento de artigos e métricas de leitura é restrito ao criador do Matias.log.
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

  return (
    <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-10 sm:py-14 space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-[#1c1c1f]">
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao blog</span>
          </Link>
          <h1 className="display-section text-3xl sm:text-5xl font-bold text-white">
            Meus artigos
          </h1>
          <p className="text-sm sm:text-base text-neutral-400 max-w-2xl">
            Acompanhe visualizações, curtidas, comentários e quem interagiu com cada publicação. Oculte, edite ou remova artigos diretamente.
          </p>
        </div>

        <Link
          href="/escrever"
          className="bg-accent font-mono text-xs font-semibold tracking-[0.12em] uppercase px-5 py-3 rounded-[2px] transition-colors inline-flex items-center justify-center gap-2 shrink-0"
        >
          <PenLine className="w-3.5 h-3.5" />
          <span>Novo artigo</span>
        </Link>
      </div>

      {/* Hairline-Divided Editorial Summary Strip */}
      <section aria-label="Resumo geral" className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#1c1c1f] border border-[#1c1c1f]">
        <div className="bg-[#0a0a0c] p-5 sm:p-6 space-y-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400">
            Artigos
          </span>
          <p className="text-2xl sm:text-3xl font-bold text-white font-mono">
            {summary?.totalPosts ?? 0}
          </p>
          <p className="font-mono text-[11px] text-neutral-500">
            {summary?.publishedCount ?? 0} pub · {summary?.hiddenCount ?? 0} ocultos · {summary?.draftCount ?? 0} rascunhos
          </p>
        </div>

        <div className="bg-[#0a0a0c] p-5 sm:p-6 space-y-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400 inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-accent" />
            <span>Visualizações</span>
          </span>
          <p className="text-2xl sm:text-3xl font-bold text-white font-mono">
            {summary?.totalViews ?? 0}
          </p>
          <p className="font-mono text-[11px] text-neutral-500">
            Leituras acumuladas
          </p>
        </div>

        <div className="bg-[#0a0a0c] p-5 sm:p-6 space-y-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400 inline-flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 text-accent" />
            <span>Curtidas</span>
          </span>
          <p className="text-2xl sm:text-3xl font-bold text-white font-mono">
            {summary?.totalLikes ?? 0}
          </p>
          <p className="font-mono text-[11px] text-neutral-500">
            Interações positivas
          </p>
        </div>

        <div className="bg-[#0a0a0c] p-5 sm:p-6 space-y-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400 inline-flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-accent" />
            <span>Comentários</span>
          </span>
          <p className="text-2xl sm:text-3xl font-bold text-white font-mono">
            {summary?.totalComments ?? 0}
          </p>
          <p className="font-mono text-[11px] text-neutral-500">
            Discussões abertas
          </p>
        </div>
      </section>

      {/* Filter, Search & Sort Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#1c1c1f]">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { value: "all", label: `Todos (${summary?.totalPosts ?? 0})` },
              { value: "published", label: `Publicados (${summary?.publishedCount ?? 0})` },
              { value: "hidden", label: `Ocultos (${summary?.hiddenCount ?? 0})` },
              { value: "draft", label: `Rascunhos (${summary?.draftCount ?? 0})` },
            ] as const
          ).map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setStatusFilter(item.value)}
              className={`font-mono text-[11px] uppercase tracking-[0.1em] px-3 py-2 rounded-[2px] border transition-colors cursor-pointer ${
                statusFilter === item.value
                  ? "border-[#9F1239] bg-[#9F1239]/18 text-white"
                  : "border-[#1c1c1f] bg-[#0a0a0c] text-neutral-400 hover:text-white hover:border-white/30"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex items-center sm:w-64">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar por título ou tag..."
              aria-label="Filtrar artigos no painel"
              className="w-full bg-[#0a0a0c] border border-[#1c1c1f] focus:border-white/35 rounded-[2px] pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-2 border border-[#1c1c1f] bg-[#0a0a0c] rounded-[2px] px-3 py-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <select
              aria-label="Ordenar artigos no painel"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as DashboardSort)}
              className="bg-transparent font-mono text-[11px] uppercase tracking-[0.08em] text-white focus:outline-none cursor-pointer"
            >
              <option value="recent" className="bg-[#0a0a0c] text-white">
                Mais recentes
              </option>
              <option value="views" className="bg-[#0a0a0c] text-white">
                Mais vistos
              </option>
              <option value="likes" className="bg-[#0a0a0c] text-white">
                Mais curtidos
              </option>
              <option value="comments" className="bg-[#0a0a0c] text-white">
                Mais comentados
              </option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-[2px] border border-[#9F1239]/50 bg-[#9F1239]/14 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Articles Management List */}
      {loadingDashboard ? (
        <div className="divide-y divide-[#1c1c1f]">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="py-6 space-y-3">
              <div className="h-4 w-48 bg-[#121216] animate-pulse" />
              <div className="h-6 w-2/3 bg-[#141418] animate-pulse" />
            </div>
          ))}
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="py-16 text-center space-y-4 border border-[#1c1c1f] bg-[#0a0a0c]">
          <p className="text-base font-semibold text-white">
            Nenhum artigo encontrado nesta visualização.
          </p>
          <p className="text-sm text-neutral-400">
            Altere o filtro acima ou publique um novo artigo para começar.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#1c1c1f] border-b border-[#1c1c1f]">
          {filteredPosts.map((post) => (
            <div
              key={post.id}
              className="py-6 flex flex-col xl:flex-row xl:items-center justify-between gap-6"
            >
              {/* Left: Thumbnail + Info */}
              <div className="flex items-start gap-4 min-w-0 flex-1">
                {post.coverImageUrl && (
                  <Link
                    href={getPostPath(post)}
                    className="hidden sm:block w-28 aspect-[16/10] rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] overflow-hidden shrink-0"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.coverImageUrl}
                      alt={post.title}
                      className="w-full h-full object-cover block"
                    />
                  </Link>
                )}

                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.1em]">
                    <Badge variant={statusVariant(post.status)}>
                      {statusLabel(post.status)}
                    </Badge>
                    <span className="text-accent">{post.category}</span>
                    <span className="text-neutral-700">·</span>
                    <span className="text-neutral-500">
                      {formatEditorialDate(post.publishedAt || post.createdAt)}
                    </span>
                    <span className="text-neutral-700">·</span>
                    <span className="text-neutral-500">
                      {post.readingTimeMinutes} min
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={getPostPath(post)}
                      className="text-lg sm:text-xl font-semibold text-white hover:text-[#E11D48] transition-colors truncate"
                    >
                      {post.title}
                    </Link>
                    <Link
                      href={getPostPath(post)}
                      aria-label={`Abrir ${post.title}`}
                      className="text-neutral-500 hover:text-white shrink-0"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </Link>
                  </div>

                  {/* Metrics Row — Clickable to jump directly to corresponding activity tab */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActivityTab("viewers");
                        setSelectedPostForAnalytics(post);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] hover:border-white/30 font-mono text-[11px] text-neutral-300 hover:text-white transition-colors cursor-pointer"
                      title="Ver quem visualizou"
                    >
                      <Eye className="w-3.5 h-3.5 text-neutral-400" />
                      <span>{post.viewsCount}</span>
                      <span className="text-neutral-500 hidden sm:inline">views</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActivityTab("likers");
                        setSelectedPostForAnalytics(post);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] hover:border-white/30 font-mono text-[11px] text-neutral-300 hover:text-white transition-colors cursor-pointer"
                      title="Ver quem curtiu"
                    >
                      <Heart className="w-3.5 h-3.5 text-accent" />
                      <span>{post.likesCount}</span>
                      <span className="text-neutral-500 hidden sm:inline">likes</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActivityTab("comments");
                        setSelectedPostForAnalytics(post);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] hover:border-white/30 font-mono text-[11px] text-neutral-300 hover:text-white transition-colors cursor-pointer"
                      title="Ver comentários"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-neutral-400" />
                      <span>{post.commentsCount}</span>
                      <span className="text-neutral-500 hidden sm:inline">comentários</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Quick Management Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Activity className="w-3.5 h-3.5 text-accent" />}
                  onClick={() => {
                    setActivityTab("timeline");
                    setSelectedPostForAnalytics(post);
                  }}
                >
                  Atividade
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={busyStatusPostId === post.id}
                  leftIcon={
                    post.status === "published" ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )
                  }
                  onClick={() => handleToggleStatus(post)}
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
                  aria-label={`Excluir ${post.title}`}
                  onClick={() => setPostToDelete(post)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detailed Article Activity Modal — Who Viewed, Liked & Commented */}
      <Modal
        isOpen={Boolean(selectedPostForAnalytics)}
        onClose={() => {
          setSelectedPostForAnalytics(null);
          setAnalytics(null);
        }}
        title={selectedPostForAnalytics?.title || "Atividade do artigo"}
        description="Veja quem visualizou, curtiu ou comentou. Clique em qualquer pessoa para abrir o perfil."
        maxWidth="xl"
      >
        {loadingAnalytics ? (
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 bg-[#0a0a0c] border border-[#1c1c1f] animate-pulse" />
              ))}
            </div>
            <div className="h-44 bg-[#0a0a0c] border border-[#1c1c1f] animate-pulse" />
          </div>
        ) : !analytics ? (
          <p className="text-sm text-neutral-400 py-6">
            Não foi possível carregar os detalhes deste artigo.
          </p>
        ) : (
          <div className="space-y-6">
            {/* Compact Metrics Bar */}
            <div className="grid grid-cols-3 gap-px bg-[#1c1c1f] border border-[#1c1c1f]">
              <div className="bg-[#0a0a0c] p-3.5 space-y-0.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-neutral-500">
                  Visualizações
                </span>
                <p className="font-mono text-xl font-bold text-white">
                  {analytics.post.viewsCount}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {analytics.uniqueLoggedViewersCount} membros · {analytics.anonymousViewsCount} visitantes
                </p>
              </div>
              <div className="bg-[#0a0a0c] p-3.5 space-y-0.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-neutral-500">
                  Curtidas
                </span>
                <p className="font-mono text-xl font-bold text-white">
                  {analytics.likers.length}
                </p>
                <p className="text-[11px] text-neutral-500">Pessoas curtiram</p>
              </div>
              <div className="bg-[#0a0a0c] p-3.5 space-y-0.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-neutral-500">
                  Comentários
                </span>
                <p className="font-mono text-xl font-bold text-white">
                  {analytics.comments.length}
                </p>
                <p className="text-[11px] text-neutral-500">Publicados</p>
              </div>
            </div>

            {/* Underline Activity Tabs */}
            <div
              role="tablist"
              className="flex flex-wrap items-center gap-6 border-b border-white/[0.08]"
            >
              {(
                [
                  { id: "timeline", label: `Tudo (${analytics.timeline.length})` },
                  { id: "viewers", label: `Quem viu (${analytics.viewers.length})` },
                  { id: "likers", label: `Curtidas (${analytics.likers.length})` },
                  { id: "comments", label: `Comentários (${analytics.comments.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activityTab === tab.id}
                  onClick={() => setActivityTab(tab.id)}
                  className={`-mb-px pb-2.5 font-mono text-[11px] uppercase tracking-[0.11em] border-b transition-colors cursor-pointer ${
                    activityTab === tab.id
                      ? "text-white border-[#9F1239]"
                      : "text-neutral-500 hover:text-neutral-300 border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Unified Timeline ("Quem fez o quê") */}
            {activityTab === "timeline" && (
              <div className="space-y-3">
                {analytics.timeline.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-6 text-center">
                    Nenhuma interação registrada por membros ainda.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    {analytics.timeline.map((event) => {
                      const fullName = `${event.user.firstName} ${event.user.lastName}`.trim();
                      return (
                        <div
                          key={event.id}
                          className="py-3.5 flex items-start justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedProfile({
                                  userId: event.user.id,
                                  name: fullName,
                                })
                              }
                              className="cursor-pointer shrink-0 mt-0.5"
                            >
                              <UserAvatar
                                photoUrl={event.user.photoUrl}
                                firstName={event.user.firstName}
                                lastName={event.user.lastName}
                                isCreator={event.user.role === UserRole.CREATOR}
                                size="sm"
                              />
                            </button>

                            <div className="min-w-0 space-y-1">
                              <p className="text-sm text-neutral-300">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedProfile({
                                      userId: event.user.id,
                                      name: fullName,
                                    })
                                  }
                                  className="font-semibold text-white hover:text-[#E11D48] transition-colors cursor-pointer mr-1.5"
                                >
                                  {fullName}
                                </button>
                                {event.type === "view" && (
                                  <span className="text-neutral-400">
                                    visualizou o artigo
                                    {event.viewCount && event.viewCount > 1
                                      ? ` (${event.viewCount}x)`
                                      : ""}
                                  </span>
                                )}
                                {event.type === "like" && (
                                  <span className="text-[#E11D48]">curtiu o artigo</span>
                                )}
                                {event.type === "comment" && (
                                  <span className="text-neutral-300">comentou:</span>
                                )}
                              </p>

                              {event.detail && (
                                <p className="text-xs text-neutral-400 bg-[#0a0a0c] border border-[#1c1c1f] px-3 py-2 rounded-[2px] whitespace-pre-wrap break-words">
                                  {event.detail}
                                </p>
                              )}
                            </div>
                          </div>

                          <span className="font-mono text-[11px] text-neutral-500 shrink-0">
                            {formatRelativeTime(event.timestamp)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Who Viewed */}
            {activityTab === "viewers" && (
              <div className="space-y-4">
                {analytics.anonymousViewsCount > 0 && (
                  <div className="p-3.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-neutral-300">
                      <Users className="w-4 h-4 text-neutral-500 shrink-0" />
                      <span>Visitantes sem conta (anônimos)</span>
                    </div>
                    <span className="font-mono text-xs text-neutral-400">
                      {analytics.anonymousViewsCount}{" "}
                      {analytics.anonymousViewsCount === 1
                        ? "visualização"
                        : "visualizações"}
                    </span>
                  </div>
                )}

                {analytics.viewers.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-6 text-center">
                    Nenhum membro logado visualizou este artigo ainda.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    {analytics.viewers.map((viewer) => {
                      const fullName = `${viewer.user.firstName} ${viewer.user.lastName}`.trim();
                      return (
                        <button
                          key={viewer.userId}
                          type="button"
                          onClick={() =>
                            setSelectedProfile({
                              userId: viewer.userId,
                              name: fullName,
                            })
                          }
                          className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar
                              photoUrl={viewer.user.photoUrl}
                              firstName={viewer.user.firstName}
                              lastName={viewer.user.lastName}
                              isCreator={viewer.user.role === UserRole.CREATOR}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-white truncate">
                                  {fullName}
                                </span>
                                {viewer.user.role === UserRole.CREATOR && (
                                  <Badge variant="accent" size="sm">
                                    Autor
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-neutral-500 truncate">
                                {viewer.user.occupation || "Membro"}
                                {viewer.user.company ? ` · ${viewer.user.company}` : ""}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0 space-y-0.5">
                            <span className="block font-mono text-xs text-neutral-200">
                              {viewer.viewCount}x
                            </span>
                            <span className="block font-mono text-[10px] text-neutral-500">
                              {formatRelativeTime(viewer.lastViewedAt)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Who Liked */}
            {activityTab === "likers" && (
              <div>
                {analytics.likers.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-6 text-center">
                    Nenhuma curtida registrada ainda.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    {analytics.likers.map((liker) => {
                      const fullName = `${liker.user.firstName} ${liker.user.lastName}`.trim();
                      return (
                        <button
                          key={liker.userId}
                          type="button"
                          onClick={() =>
                            setSelectedProfile({
                              userId: liker.userId,
                              name: fullName,
                            })
                          }
                          className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar
                              photoUrl={liker.user.photoUrl}
                              firstName={liker.user.firstName}
                              lastName={liker.user.lastName}
                              isCreator={liker.user.role === UserRole.CREATOR}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <span className="block text-sm font-semibold text-white truncate">
                                {fullName}
                              </span>
                              <span className="block text-xs text-neutral-500 truncate">
                                {liker.user.occupation || "Membro"}
                                {liker.user.company ? ` · ${liker.user.company}` : ""}
                              </span>
                            </div>
                          </div>

                          <span className="font-mono text-[11px] text-neutral-500 shrink-0">
                            {formatRelativeTime(liker.createdAt)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Comments + Moderation */}
            {activityTab === "comments" && (
              <div>
                {analytics.comments.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-6 text-center">
                    Nenhum comentário neste artigo ainda.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                    {analytics.comments.map((comment) => {
                      const fullName =
                        `${comment.author.firstName} ${comment.author.lastName}`.trim();
                      return (
                        <div key={comment.id} className="py-4 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedProfile({
                                  userId: comment.author.id,
                                  name: fullName,
                                })
                              }
                              className="flex items-center gap-2.5 text-left cursor-pointer group"
                            >
                              <UserAvatar
                                photoUrl={comment.author.photoUrl}
                                firstName={comment.author.firstName}
                                lastName={comment.author.lastName}
                                isCreator={comment.author.role === UserRole.CREATOR}
                                size="xs"
                              />
                              <span className="text-sm font-semibold text-white group-hover:text-[#E11D48] transition-colors">
                                {fullName}
                              </span>
                            </button>

                            <div className="flex items-center gap-3">
                              <span className="font-mono text-[11px] text-neutral-500">
                                {formatRelativeTime(comment.createdAt)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteCommentFromAnalytics(comment.id)
                                }
                                disabled={deletingCommentId === comment.id}
                                aria-label="Excluir comentário"
                                title="Excluir comentário"
                                className="text-neutral-500 hover:text-[#E11D48] transition-colors cursor-pointer disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="text-sm text-neutral-300 leading-relaxed whitespace-pre-wrap break-words">
                            {comment.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-white/[0.08]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-neutral-500">
                <UserCheck className="w-3.5 h-3.5 text-accent" />
                <span>Clique em um nome para ver o perfil</span>
              </span>
              <Link
                href={`/escrever/${analytics.post.id}`}
                className="font-mono text-[11px] uppercase tracking-[0.1em] text-white hover:text-accent transition-colors"
              >
                Editar artigo →
              </Link>
            </div>
          </div>
        )}
      </Modal>

      {/* Person Profile Viewer Modal */}
      <UserProfileModal
        userId={selectedProfile?.userId || null}
        fallbackName={selectedProfile?.name}
        onClose={() => setSelectedProfile(null)}
      />

      {/* Delete Article Confirmation Modal */}
      <Modal
        isOpen={Boolean(postToDelete)}
        onClose={() => setPostToDelete(null)}
        title="Excluir artigo"
        description="Esta ação remove permanentemente o artigo, suas visualizações, curtidas e comentários."
        maxWidth="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-neutral-300">
            Tem certeza que deseja excluir{" "}
            <strong className="text-white">{postToDelete?.title}</strong>?
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPostToDelete(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={deletingPost}
              onClick={handleDeletePost}
            >
              Confirmar exclusão
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
