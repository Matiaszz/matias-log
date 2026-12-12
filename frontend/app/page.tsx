"use client";

import React, { useEffect, useState, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  X,
  ArrowUpRight,
  SlidersHorizontal,
  PenLine,
  Heart,
  MessageSquare,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postService } from "@/lib/services/post.service";
import {
  POST_SORT_OPTIONS,
  PostSortBy,
  PostStatus,
  PostSummary,
} from "@/types/post.types";
import { formatEditorialDate } from "@/lib/format";
import { getPostPath } from "@/lib/post-url";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { RecommendationsSection } from "@/components/blog/RecommendationsSection";
import { PostRow } from "@/components/blog/PostRow";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

function BlogHomeContent() {
  const searchParams = useSearchParams();
  const { isCreator, idToken } = useAuth();

  const initialQueryParam = searchParams.get("q") || "";
  const initialCategoryParam = searchParams.get("category") || "";
  const initialTagParam = searchParams.get("tag") || "";
  const initialSortParam = searchParams.get("sort") as PostSortBy | null;
  const validInitialSort: PostSortBy =
    initialSortParam &&
    ["recent", "relevant", "popular", "discussed", "oldest"].includes(initialSortParam)
      ? initialSortParam
      : initialQueryParam
      ? "relevant"
      : "recent";

  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);

  const [mostRelevant, setMostRelevant] = useState<PostSummary[]>([]);
  const [mostRecent, setMostRecent] = useState<PostSummary[]>([]);
  const [recsLoaded, setRecsLoaded] = useState(false);

  const [searchInput, setSearchInput] = useState(initialQueryParam);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQueryParam);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategoryParam);
  const [selectedTag, setSelectedTag] = useState<string>(initialTagParam);
  const [sortBy, setSortBy] = useState<PostSortBy>(validInitialSort);
  const [creatorStatusFilter, setCreatorStatusFilter] = useState<PostStatus | "all">("all");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [loadedFeedKey, setLoadedFeedKey] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);

  const activeFeedKey = `${debouncedQuery}|${sortBy}|${selectedCategory}|${selectedTag}|${
    isCreator ? creatorStatusFilter : "published"
  }|${idToken || ""}|${reloadNonce}`;
  const activeFeedKeyRef = useRef(activeFeedKey);
  const loadingPosts = loadedFeedKey !== activeFeedKey;

  useEffect(() => {
    activeFeedKeyRef.current = activeFeedKey;
  }, [activeFeedKey]);

  // Keyboard shortcut: "/" or Cmd/Ctrl+K focuses full-text search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (!isTyping && e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Debounce search query and automatically prioritize relevance when typing
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      setDebouncedQuery(trimmed);
      if (trimmed && sortBy === "recent") {
        setSortBy("relevant");
      }
    }, 260);

    return () => clearTimeout(timer);
  }, [searchInput, sortBy]);

  // Load recommendations (Most Relevant & Most Recent)
  useEffect(() => {
    let cancelled = false;

    async function fetchRecs() {
      const res = await postService.getRecommendations({ limit: 3 }, idToken);
      if (cancelled) return;
      if (res.success && res.data) {
        setMostRelevant(res.data.mostRelevant);
        setMostRecent(res.data.mostRecent);
      }
      setRecsLoaded(true);
    }

    fetchRecs();
    return () => {
      cancelled = true;
    };
  }, [idToken, reloadNonce]);

  // Load main posts feed (FTS, category, tag, sort, status)
  useEffect(() => {
    let cancelled = false;

    async function fetchFeed() {
      const res = await postService.listPosts(
        {
          q: debouncedQuery || undefined,
          sort: sortBy,
          category: selectedCategory || undefined,
          tag: selectedTag || undefined,
          status: isCreator ? creatorStatusFilter : "published",
          page: 1,
          limit: 10,
        },
        idToken
      );

      if (cancelled) return;

      if (res.success && res.data) {
        setPosts(res.data.items);
        setTotal(res.data.total);
        setPage(res.data.page);
        setHasMore(res.data.hasMore);
        setCategories(res.data.categories);
        setError(null);
        setLoadMoreError(null);
      } else {
        setError(res.error?.message || "Não foi possível carregar os artigos.");
      }

      loadingMoreRef.current = false;
      setLoadingMore(false);
      setLoadedFeedKey(activeFeedKey);
    }

    fetchFeed();
    return () => {
      cancelled = true;
    };
  }, [
    activeFeedKey,
    debouncedQuery,
    sortBy,
    selectedCategory,
    selectedTag,
    isCreator,
    creatorStatusFilter,
    idToken,
  ]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMoreRef.current || loadingPosts || !hasMore) return;

    const requestFeedKey = activeFeedKey;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    const res = await postService.listPosts(
      {
        q: debouncedQuery || undefined,
        sort: sortBy,
        category: selectedCategory || undefined,
        tag: selectedTag || undefined,
        status: isCreator ? creatorStatusFilter : "published",
        page: page + 1,
        limit: 10,
      },
      idToken
    );

    // Ignore stale page response if filters/search changed mid-flight
    if (activeFeedKeyRef.current !== requestFeedKey) {
      return;
    }

    if (res.success && res.data) {
      setPosts((prev) => {
        const seenIds = new Set(prev.map((item) => item.id));
        const uniqueNext = res.data!.items.filter((item) => !seenIds.has(item.id));
        return [...prev, ...uniqueNext];
      });
      setTotal(res.data.total);
      setPage(res.data.page);
      setHasMore(res.data.hasMore);
    } else {
      setLoadMoreError(
        res.error?.message || "Não foi possível carregar mais artigos."
      );
    }

    loadingMoreRef.current = false;
    setLoadingMore(false);
  }, [
    activeFeedKey,
    loadingPosts,
    hasMore,
    debouncedQuery,
    sortBy,
    selectedCategory,
    selectedTag,
    isCreator,
    creatorStatusFilter,
    page,
    idToken,
  ]);

  // Infinite scroll observer on bottom sentinel
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMore || loadingPosts || loadMoreError) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMore();
        }
      },
      {
        rootMargin: "320px 0px",
        threshold: 0,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadingPosts, loadMoreError, handleLoadMore]);

  const clearAllFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setSelectedCategory("");
    setSelectedTag("");
    setSortBy("recent");
    if (isCreator) setCreatorStatusFilter("all");
  };

  const handleLikeChange = (
    postId: string,
    next: { liked: boolean; likesCount: number }
  ) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, likedByMe: next.liked, likesCount: next.likesCount }
          : p
      )
    );
  };

  const isFiltering = Boolean(
    debouncedQuery || selectedCategory || selectedTag
  );

  const leadPost =
    !isFiltering && posts.length > 0
      ? posts.find((p) => p.featured && p.status === "published") ||
        mostRelevant[0] ||
        posts[0]
      : null;

  return (
    <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
      {/* Editorial Hero + Full-Text Search */}
      <section className="relative pt-12 sm:pt-16 lg:pt-20 pb-12 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute right-2 sm:right-8 lg:right-14 top-4 opacity-[0.07]"
        >
          <BrandLogo
            decorative
            fill="#A5123B"
            className="h-[220px] sm:h-[300px] lg:h-[360px] w-auto"
          />
        </div>

        <div className="relative z-10 space-y-8">
          <div className="space-y-4 max-w-4xl">
            <h1 className="display-hero text-[clamp(3rem,7.2vw,5.8rem)] font-bold text-[#F5F5F5]">
              Matias<span className="text-accent">.</span>log
            </h1>
            <p className="text-lg sm:text-xl text-neutral-300 leading-relaxed max-w-[60ch]">
              Ensaios, notas técnicas e decisões reais sobre{" "}
              <strong className="text-white font-semibold">
                engenharia de software, arquitetura e sistemas em produção
              </strong>
              .
            </p>
          </div>

          <div className="border-y border-white/[0.08] py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-[11px] sm:text-xs tracking-[0.12em] uppercase">
            <span className="text-neutral-300">
              Por Allan Matias <span className="text-neutral-600 mx-2">—</span>{" "}
              <span className="text-neutral-400">
                Java · TypeScript · Arquitetura · Cloud
              </span>
            </span>
            <span className="text-neutral-400">
              {total === 1 ? "1 artigo" : `${total} artigos`}
            </span>
          </div>

          {/* Full-Text Search Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-center pt-1">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-neutral-400 absolute left-4 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Pesquisar por título, conteúdo, categoria ou tag..."
                aria-label="Pesquisar artigos"
                className="w-full bg-[#0a0a0c] border border-[#1c1c1f] focus:border-white/40 rounded-[2px] pl-11 pr-24 py-3.5 text-sm sm:text-base text-[#F5F5F5] placeholder:text-neutral-500 focus:outline-none transition-colors"
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedQuery("");
                  }}
                  aria-label="Limpar pesquisa"
                  className="absolute right-3 p-1.5 text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center gap-1 absolute right-3.5 px-2 py-0.5 rounded-[2px] border border-[#1c1c1f] bg-[#050505] font-mono text-[10px] text-neutral-500 pointer-events-none">
                  Ctrl K
                </kbd>
              )}
            </div>

            {isCreator && (
              <Link
                href="/escrever"
                className="bg-accent font-mono text-xs font-semibold tracking-[0.12em] uppercase px-5 py-3.5 rounded-[2px] transition-colors inline-flex items-center justify-center gap-2 shrink-0"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>Escrever artigo</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Featured Lead Story */}
      {leadPost && !loadingPosts && (
        <section className="border-t border-[#1c1c1f] py-12 lg:py-14">
          <Link
            href={getPostPath(leadPost)}
            className="article-row group grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 lg:gap-12 items-center"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.12em]">
                <span className="text-accent">Em destaque</span>
                <span className="text-neutral-700">—</span>
                <span className="text-neutral-300">{leadPost.category}</span>
                <span className="text-neutral-700">·</span>
                <span className="text-neutral-500">
                  {formatEditorialDate(leadPost.publishedAt)} · {leadPost.readingTimeMinutes} min
                </span>
              </div>

              <h2 className="article-title display-section text-3xl sm:text-4xl lg:text-5xl font-bold text-[#F5F5F5] transition-colors">
                {leadPost.title}
              </h2>

              <p className="text-base sm:text-lg text-neutral-400 leading-relaxed max-w-[62ch]">
                {leadPost.subtitle || leadPost.excerpt}
              </p>

              <div className="pt-2 flex items-center gap-5 font-mono text-xs uppercase tracking-[0.1em] text-neutral-400">
                <span className="inline-flex items-center gap-1.5 text-white">
                  <span>Ler artigo</span>
                  <ArrowUpRight className="article-arrow w-4 h-4 text-accent transition-transform" />
                </span>
                <span className="text-neutral-700">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5" />
                  {leadPost.likesCount}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {leadPost.commentsCount}
                </span>
              </div>
            </div>

            {leadPost.coverImageUrl ? (
              <div className="aspect-[16/10] rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={leadPost.coverImageUrl}
                  alt={leadPost.title}
                  className="w-full h-full object-cover block"
                />
              </div>
            ) : (
              <div className="p-8 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] space-y-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent">
                  Resumo
                </p>
                <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                  {leadPost.excerpt}
                </p>
                {leadPost.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {leadPost.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="font-mono text-[11px] px-2 py-0.5 border border-[#1c1c1f] bg-[#050505] text-neutral-400"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Link>
        </section>
      )}

      {/* Recommendations Section: Mais Relevantes & Mais Recentes */}
      {!isFiltering && (
        <RecommendationsSection
          id="recomendados"
          heading="Recomendados"
          subtitle="Explore os artigos mais relevantes pela comunidade ou acompanhe as notas mais recentes."
          mostRelevant={mostRelevant}
          mostRecent={mostRecent}
          loading={!recsLoaded}
        />
      )}

      {/* Main Explore, Filter & Sort Feed */}
      <section id="artigos" className="border-t border-[#1c1c1f] py-14">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#1c1c1f]">
          <div className="space-y-2">
            <h2 className="display-section text-3xl sm:text-4xl font-bold text-white">
              {debouncedQuery ? `Resultados para “${debouncedQuery}”` : "Todos os artigos"}
            </h2>
            <p className="font-mono text-xs text-neutral-400">
              {loadingPosts
                ? "Buscando no índice..."
                : total === 0
                ? "Nenhum artigo encontrado"
                : total === 1
                ? "1 artigo encontrado"
                : `${total} artigos encontrados`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isCreator && (
              <div className="inline-flex items-center border border-[#1c1c1f] rounded-[2px] bg-[#0a0a0c] p-0.5">
                {(
                  [
                    { value: "all", label: "Todos" },
                    { value: "published", label: "Publicados" },
                    { value: "hidden", label: "Ocultos" },
                    { value: "draft", label: "Rascunhos" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setCreatorStatusFilter(item.value)}
                    className={`font-mono text-[11px] uppercase tracking-[0.1em] px-2.5 py-1.5 rounded-[1px] transition-colors cursor-pointer ${
                      creatorStatusFilter === item.value
                        ? "bg-[#9F1239] text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            <div className="inline-flex items-center gap-2 border border-[#1c1c1f] bg-[#0a0a0c] rounded-[2px] px-3 py-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <label
                htmlFor="sort-posts"
                className="font-mono text-[11px] uppercase tracking-[0.1em] text-neutral-400 shrink-0"
              >
                Ordenar:
              </label>
              <select
                id="sort-posts"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PostSortBy)}
                className="bg-transparent font-mono text-[11px] uppercase tracking-[0.08em] text-white focus:outline-none cursor-pointer"
              >
                {POST_SORT_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-[#0a0a0c] text-white"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {(categories.length > 0 || selectedTag) && (
          <div className="py-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("")}
                className={`font-mono text-[11px] uppercase tracking-[0.1em] px-3 py-1.5 rounded-[2px] border transition-colors cursor-pointer ${
                  !selectedCategory
                    ? "border-[#9F1239] bg-[#9F1239]/16 text-white"
                    : "border-[#1c1c1f] bg-transparent text-neutral-400 hover:text-white hover:border-white/30"
                }`}
              >
                Todas
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) => (prev === cat ? "" : cat))
                  }
                  className={`font-mono text-[11px] uppercase tracking-[0.1em] px-3 py-1.5 rounded-[2px] border transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? "border-[#9F1239] bg-[#9F1239]/16 text-white"
                      : "border-[#1c1c1f] bg-transparent text-neutral-400 hover:text-white hover:border-white/30"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {selectedTag && (
              <div className="flex items-center gap-2">
                <Badge variant="accent">
                  <span>#{selectedTag}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTag("")}
                    aria-label="Remover filtro de tag"
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="my-8 p-5 rounded-[2px] border border-[#9F1239]/40 bg-[#9F1239]/12 flex items-center justify-between gap-4">
            <p className="text-sm text-rose-200">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              Tentar novamente
            </Button>
          </div>
        )}

        {loadingPosts ? (
          <div className="divide-y divide-[#1c1c1f]">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="py-8 space-y-3">
                <div className="h-3 w-44 bg-[#121216] animate-pulse" />
                <div className="h-7 w-2/3 bg-[#141418] animate-pulse" />
                <div className="h-4 w-full max-w-2xl bg-[#0e0e12] animate-pulse" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="py-16 text-center space-y-4 border-b border-[#1c1c1f]">
            <p className="text-lg font-semibold text-white">
              {isFiltering
                ? "Nenhum artigo corresponde aos filtros atuais."
                : "Nenhum artigo publicado ainda."}
            </p>
            <p className="text-sm text-neutral-400 max-w-md mx-auto">
              {isFiltering
                ? "Tente buscar por outro termo ou limpe os filtros para ver todo o acervo."
                : isCreator
                ? "Comece publicando seu primeiro artigo para inaugurar o Matias.log."
                : "Em breve novos artigos e notas técnicas estarão disponíveis aqui."}
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              {isFiltering && (
                <Button variant="outline" size="sm" onClick={clearAllFilters}>
                  Limpar filtros
                </Button>
              )}
              {isCreator && (
                <Link
                  href="/escrever"
                  className="bg-accent font-mono text-xs font-semibold uppercase tracking-[0.12em] px-5 py-2.5 rounded-[2px] inline-flex items-center gap-2"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Publicar primeiro artigo</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div>
            {posts.map((post) => (
              <PostRow
                key={post.id}
                post={post}
                searchQuery={debouncedQuery}
                isCreator={isCreator}
                onTagClick={(tag) => setSelectedTag(tag)}
                onLikeChange={handleLikeChange}
              />
            ))}

            {/* Infinite Scroll Sentinel & Status */}
            <div
              ref={loadMoreSentinelRef}
              aria-live="polite"
              className="pt-8"
            >
              {loadingMore && (
                <div className="space-y-6">
                  <div className="py-6 border-b border-[#1c1c1f] space-y-3">
                    <div className="h-3 w-40 bg-[#121216] animate-pulse" />
                    <div className="h-6 w-2/3 bg-[#141418] animate-pulse" />
                    <div className="h-4 w-full max-w-xl bg-[#0e0e12] animate-pulse" />
                  </div>
                  <div className="flex items-center justify-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                    <span>Carregando mais artigos...</span>
                  </div>
                </div>
              )}

              {loadMoreError && !loadingMore && (
                <div className="p-4 rounded-[2px] border border-[#9F1239]/40 bg-[#9F1239]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-xs text-rose-200">{loadMoreError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleLoadMore}
                  >
                    Tentar novamente
                  </Button>
                </div>
              )}

              {!hasMore && !loadingMore && posts.length > 0 && (
                <p className="text-center font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-600 pt-2">
                  Fim da lista · {posts.length}{" "}
                  {posts.length === 1 ? "artigo exibido" : "artigos exibidos"}
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default function BlogHomePage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-16">
          <div className="h-16 w-64 bg-[#0a0a0c] animate-pulse" />
        </div>
      }
    >
      <BlogHomeContent />
    </Suspense>
  );
}
