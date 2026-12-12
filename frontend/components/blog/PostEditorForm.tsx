"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  Code,
  Eye,
  EyeOff,
  FileCode2,
  Heading2,
  Heading3,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  LayoutDashboard,
  Link2,
  List,
  Loader2,
  PenLine,
  Quote,
  Save,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postService } from "@/lib/services/post.service";
import {
  DEFAULT_POST_CATEGORIES,
  ImageUploadPurpose,
  PostDetail,
  PostStatus,
  SlugCheckResponse,
} from "@/types/post.types";
import { getPostPath } from "@/lib/post-url";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { MarkdownContent } from "@/components/blog/MarkdownContent";

interface PostEditorFormProps {
  initialPost?: PostDetail;
}

type AllowedExt = "png" | "jpg" | "jpeg" | "webp" | "gif";

const ALLOWED_EXTS = new Set<string>(["png", "jpg", "jpeg", "webp", "gif"]);
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

function resolveImageExtension(file: File): AllowedExt | null {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && ALLOWED_EXTS.has(fromName)) {
    return fromName as AllowedExt;
  }
  const mimeMap: Record<string, AllowedExt> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  return mimeMap[file.type.toLowerCase()] || null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Falha ao ler arquivo."));
    reader.readAsDataURL(file);
  });
}

function estimateReadingMinutes(markdown: string): number {
  const words = markdown
    .replace(/[#*_`>\-[\]()]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 210));
}

export function PostEditorForm({ initialPost }: PostEditorFormProps) {
  const router = useRouter();
  const { idToken, getFreshIdToken } = useAuth();
  const isEditing = Boolean(initialPost);

  const [title, setTitle] = useState(initialPost?.title || "");
  const [subtitle, setSubtitle] = useState(initialPost?.subtitle || "");
  const [excerpt, setExcerpt] = useState(initialPost?.excerpt || "");
  const [content, setContent] = useState(initialPost?.content || "");
  const [category, setCategory] = useState(
    initialPost?.category || DEFAULT_POST_CATEGORIES[0]
  );
  const [customCategory, setCustomCategory] = useState(
    initialPost?.category && !DEFAULT_POST_CATEGORIES.includes(initialPost.category)
      ? initialPost.category
      : ""
  );
  const [tags, setTags] = useState<string[]>(initialPost?.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState(initialPost?.coverImageUrl || "");
  const [bannerImageUrl, setBannerImageUrl] = useState(initialPost?.bannerImageUrl || "");
  const [featured, setFeatured] = useState(Boolean(initialPost?.featured));
  const [mode, setMode] = useState<"write" | "preview">("write");

  const [savingStatus, setSavingStatus] = useState<PostStatus | null>(null);
  const [uploadingPurpose, setUploadingPurpose] = useState<ImageUploadPurpose | null>(null);
  const [isEditorDragging, setIsEditorDragging] = useState(false);
  const [isCoverDragging, setIsCoverDragging] = useState(false);
  const [isBannerDragging, setIsBannerDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [slugCheck, setSlugCheck] = useState<SlugCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Live duplicate-title / slug conflict check for this author
  useEffect(() => {
    const trimmed = title.trim();
    if (trimmed.length < 3 || !idToken) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await postService.checkSlug(trimmed, idToken, initialPost?.id);
      if (!cancelled && res.success && res.data) {
        setSlugCheck(res.data);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [title, idToken, initialPost?.id]);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);
  const inlineFileInputRef = useRef<HTMLInputElement>(null);

  const effectiveCategory = customCategory.trim() || category;
  const readingMinutes = estimateReadingMinutes(content);

  const addTag = () => {
    const raw = tagInput.trim().replace(/^#+/, "").slice(0, 32);
    if (!raw) return;
    if (tags.length >= 8) {
      setTagInput("");
      return;
    }
    if (!tags.some((t) => t.toLowerCase() === raw.toLowerCase())) {
      setTags((prev) => [...prev, raw]);
    }
    setTagInput("");
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const insertMarkdown = (before: string, after = "", placeholder = "") => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const next =
      content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const uploadSingleImage = async (
    file: File,
    purpose: ImageUploadPurpose
  ): Promise<string | null> => {
    const ext = resolveImageExtension(file);
    if (!ext) {
      setError("Use uma imagem PNG, JPG, WEBP ou GIF.");
      return null;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError("Cada imagem deve ter no máximo 8 MB.");
      return null;
    }

    const token = await getFreshIdToken();
    if (!token) {
      setError("Sessão expirada. Faça login novamente.");
      return null;
    }

    setUploadingPurpose(purpose);
    setError(null);

    try {
      const base64 = await readFileAsDataUrl(file);
      const res = await postService.uploadImage(base64, ext, purpose, token);
      if (res.success && res.data?.url) {
        return res.data.url;
      }
      setError(res.error?.message || "Não foi possível enviar a imagem.");
      return null;
    } catch {
      setError("Erro ao processar a imagem.");
      return null;
    } finally {
      setUploadingPurpose(null);
    }
  };

  const handleCoverOrBannerFile = async (
    file: File,
    purpose: "cover" | "banner"
  ) => {
    const url = await uploadSingleImage(file, purpose);
    if (!url) return;
    if (purpose === "cover") {
      setCoverImageUrl(url);
    } else {
      setBannerImageUrl(url);
    }
  };

  /**
   * Uploads one or more images and inserts them as Markdown at the current cursor position.
   * Used by Ctrl+V paste, Drag & Drop onto the editor, and the toolbar Image button.
   */
  const uploadAndInsertInlineImages = async (files: File[]) => {
    const imageFiles = files.filter(
      (f) => f.type.startsWith("image/") || Boolean(resolveImageExtension(f))
    );
    if (imageFiles.length === 0) return;

    const el = textareaRef.current;
    const insertPos = el ? el.selectionStart : content.length;
    const placeholderToken = `![Enviando imagem...](uploading-${Date.now()})`;

    setContent((prev) => {
      const safePos = Math.min(insertPos, prev.length);
      const prefix = safePos > 0 && !prev.slice(0, safePos).endsWith("\n") ? "\n\n" : "";
      const suffix = !prev.slice(safePos).startsWith("\n") ? "\n\n" : "";
      return prev.slice(0, safePos) + prefix + placeholderToken + suffix + prev.slice(safePos);
    });

    const uploadedBlocks: string[] = [];
    for (const file of imageFiles) {
      const url = await uploadSingleImage(file, "inline");
      if (url) {
        const cleanAlt =
          file.name
            .replace(/\.[^/.]+$/, "")
            .replace(/[-_]+/g, " ")
            .trim() || "Imagem do artigo";
        const alt = cleanAlt.toLowerCase() === "image" ? "Imagem do artigo" : cleanAlt;
        uploadedBlocks.push(`![${alt}](${url})`);
      }
    }

    setContent((prev) => {
      if (uploadedBlocks.length === 0) {
        return prev.replace(placeholderToken, "");
      }
      return prev.replace(placeholderToken, uploadedBlocks.join("\n\n"));
    });
  };

  const handleTextareaPaste = async (
    e: React.ClipboardEvent<HTMLTextAreaElement>
  ) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles: File[] = [];

    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault();
      await uploadAndInsertInlineImages(imageFiles);
    }
  };

  const handleTextareaDrop = async (
    e: React.DragEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    setIsEditorDragging(false);

    const files = Array.from(e.dataTransfer?.files || []);
    const imageFiles = files.filter(
      (f) => f.type.startsWith("image/") || Boolean(resolveImageExtension(f))
    );
    if (imageFiles.length > 0) {
      await uploadAndInsertInlineImages(imageFiles);
    }
  };

  const handleSubmit = async (targetStatus: PostStatus) => {
    setError(null);

    if (title.trim().length < 3) {
      setError("Informe um título com pelo menos 3 caracteres.");
      return;
    }

    if (content.trim().length < 20) {
      setError("Escreva o conteúdo do artigo (mínimo de 20 caracteres).");
      return;
    }

    const token = await getFreshIdToken();
    if (!token) {
      setError("Sessão expirada. Faça login novamente.");
      return;
    }

    setSavingStatus(targetStatus);

    const payload = {
      title: title.trim(),
      subtitle: subtitle.trim(),
      excerpt: excerpt.trim(),
      content: content.trim(),
      coverImageUrl: coverImageUrl.trim(),
      bannerImageUrl: bannerImageUrl.trim(),
      category: effectiveCategory,
      tags,
      status: targetStatus,
      featured,
    };

    const res =
      isEditing && initialPost
        ? await postService.updatePost(initialPost.id, payload, token)
        : await postService.createPost(payload, token);

    setSavingStatus(null);

    if (res.success && res.data) {
      if (targetStatus === "hidden") {
        router.push("/meus-artigos");
      } else {
        router.push(getPostPath(res.data));
      }
      router.refresh();
    } else {
      setError(res.error?.message || "Não foi possível salvar o artigo.");
    }
  };

  const handleDelete = async () => {
    if (!initialPost) return;
    const token = await getFreshIdToken();
    if (!token) return;

    setDeleting(true);
    const res = await postService.deletePost(initialPost.id, token);
    setDeleting(false);

    if (res.success) {
      setIsDeleteModalOpen(false);
      router.push("/meus-artigos");
      router.refresh();
    } else {
      setError(res.error?.message || "Não foi possível excluir o artigo.");
    }
  };

  return (
    <div className="w-full max-w-[1220px] mx-auto px-5 sm:px-8 lg:px-12 py-10 sm:py-14 space-y-8">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1c1c1f]">
        <div className="space-y-1">
          <div className="flex items-center gap-4">
            <Link
              href={initialPost ? getPostPath(initialPost) : "/meus-artigos"}
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{initialPost ? "Voltar ao artigo" : "Meus artigos"}</span>
            </Link>
            <span className="text-neutral-700">·</span>
            <Link
              href="/meus-artigos"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400 hover:text-white transition-colors"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Painel</span>
            </Link>
          </div>
          <h1 className="display-section text-3xl sm:text-4xl font-bold text-white">
            {isEditing ? "Editar artigo" : "Novo artigo"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isEditing && (
            <>
              <Button
                type="button"
                variant="danger"
                size="sm"
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                onClick={() => setIsDeleteModalOpen(true)}
              >
                Excluir
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<EyeOff className="w-3.5 h-3.5" />}
                isLoading={savingStatus === "hidden"}
                disabled={savingStatus !== null}
                onClick={() => handleSubmit("hidden")}
              >
                Ocultar
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Save className="w-3.5 h-3.5" />}
            isLoading={savingStatus === "draft"}
            disabled={savingStatus !== null}
            onClick={() => handleSubmit("draft")}
          >
            Salvar rascunho
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            leftIcon={<Send className="w-3.5 h-3.5" />}
            isLoading={savingStatus === "published"}
            disabled={savingStatus !== null}
            onClick={() => handleSubmit("published")}
          >
            {isEditing && initialPost?.status === "published"
              ? "Atualizar artigo"
              : "Publicar"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-[2px] border border-[#9F1239]/50 bg-[#9F1239]/14 text-sm text-rose-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Fechar aviso"
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Editorial Metadata & Writing Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 items-start">
        <div className="space-y-5 min-w-0">
          <div className="space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título do artigo"
              maxLength={160}
              aria-label="Título do artigo"
              className="w-full bg-transparent border-b border-[#1c1c1f] focus:border-white/40 pb-3 text-2xl sm:text-4xl font-bold tracking-tight text-white placeholder:text-neutral-600 focus:outline-none transition-colors"
            />
            {title.trim().length >= 3 && slugCheck && slugCheck.slug && (
              <div className="space-y-2">
                <p className="font-mono text-[11px] text-neutral-500 truncate">
                  URL: <span className="text-neutral-300">{slugCheck.urlPath}</span>
                </p>
                {slugCheck.hasConflict && (
                  <div
                    role="status"
                    className="p-3 rounded-[2px] border border-amber-700/50 bg-amber-950/30 text-amber-200 text-xs flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        Já existe um artigo seu com este título.
                      </p>
                      <p className="text-amber-200/80">
                        Para evitar conflito, o endereço será incrementado automaticamente para{" "}
                        <span className="font-mono text-white">{slugCheck.slug}</span>{" "}
                        ({slugCheck.urlPath}).
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Subtítulo ou linha de apoio (opcional)"
              maxLength={220}
              aria-label="Subtítulo"
              className="w-full bg-transparent border-b border-white/[0.06] focus:border-white/30 pb-2.5 text-base sm:text-lg text-neutral-300 placeholder:text-neutral-600 focus:outline-none transition-colors"
            />
          </div>

          {/* Editor / Preview Box with Drag-and-Drop + Ctrl+V Image Paste */}
          <div
            onDragOver={(e) => {
              if (mode === "write") {
                e.preventDefault();
                setIsEditorDragging(true);
              }
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
              setIsEditorDragging(false);
            }}
            onDrop={handleTextareaDrop}
            className={`relative border rounded-[2px] bg-[#0a0a0c] overflow-hidden transition-colors ${
              isEditorDragging
                ? "border-[#9F1239]"
                : "border-[#1c1c1f]"
            }`}
          >
            {/* Hidden Inline Image File Picker */}
            <input
              ref={inlineFileInputRef}
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length > 0) {
                  uploadAndInsertInlineImages(files);
                }
                e.target.value = "";
              }}
              className="hidden"
            />

            <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#060608] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "write"}
                  onClick={() => setMode("write")}
                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] pb-1 border-b transition-colors cursor-pointer ${
                    mode === "write"
                      ? "text-white border-[#9F1239]"
                      : "text-neutral-500 hover:text-neutral-300 border-transparent"
                  }`}
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Escrever</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "preview"}
                  onClick={() => setMode("preview")}
                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] pb-1 border-b transition-colors cursor-pointer ${
                    mode === "preview"
                      ? "text-white border-[#9F1239]"
                      : "text-neutral-500 hover:text-neutral-300 border-transparent"
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Prévia</span>
                </button>
              </div>

              {mode === "write" && (
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => insertMarkdown("## ", "", "Seção")}
                    title="Título H2"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("### ", "", "Subseção")}
                    title="Subtítulo H3"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <Heading3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("**", "**", "negrito")}
                    title="Negrito"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("*", "*", "itálico")}
                    title="Itálico"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("`", "`", "código")}
                    title="Código inline"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <Code className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("\n```ts\n", "\n```\n", "// código")}
                    title="Bloco de código"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("\n- ", "", "item")}
                    title="Lista"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("\n> ", "", "citação")}
                    title="Citação"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("[", "](https://)", "texto do link")}
                    title="Link"
                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-[2px] cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-[1px] h-4 bg-white/[0.10] mx-1" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => inlineFileInputRef.current?.click()}
                    disabled={uploadingPurpose === "inline"}
                    title="Inserir imagem no conteúdo (ou arraste / Ctrl+V)"
                    className="inline-flex items-center gap-1.5 px-2 py-1 text-neutral-300 hover:text-white hover:bg-white/[0.06] rounded-[2px] font-mono text-[10px] uppercase tracking-[0.1em] cursor-pointer disabled:opacity-50"
                  >
                    {uploadingPurpose === "inline" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-accent" />
                    )}
                    <span>Imagem</span>
                  </button>
                </div>
              )}
            </div>

            {mode === "write" ? (
              <div className="relative">
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  onPaste={handleTextareaPaste}
                  rows={20}
                  placeholder="Escreva seu artigo em Markdown... Você pode arrastar imagens aqui ou colar com Ctrl+V."
                  aria-label="Conteúdo do artigo em Markdown"
                  className="w-full bg-[#050505] p-5 sm:p-6 text-sm sm:text-[15px] font-mono text-neutral-200 placeholder:text-neutral-600 leading-relaxed focus:outline-none resize-y min-h-[460px]"
                />

                {isEditorDragging && (
                  <div className="pointer-events-none absolute inset-0 bg-[#050505]/90 border border-dashed border-[#9F1239] flex flex-col items-center justify-center gap-2 text-center p-6">
                    <Upload className="w-6 h-6 text-accent" />
                    <p className="font-mono text-xs uppercase tracking-[0.12em] text-white">
                      Solte a imagem para inserir no artigo
                    </p>
                    <p className="text-xs text-neutral-400">
                      PNG, JPG, WEBP ou GIF até 8 MB
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 sm:p-8 bg-[#050505] min-h-[460px] space-y-6">
                {bannerImageUrl && (
                  <div className="aspect-[21/8] rounded-[2px] border border-[#1c1c1f] overflow-hidden bg-[#0a0a0c]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={bannerImageUrl}
                      alt="Prévia do banner"
                      className="w-full h-full object-cover block"
                    />
                  </div>
                )}
                {content.trim() ? (
                  <MarkdownContent content={content} />
                ) : (
                  <p className="text-sm text-neutral-500">
                    Comece a escrever para visualizar a prévia aqui.
                  </p>
                )}
              </div>
            )}

            <div className="px-4 py-2 border-t border-white/[0.06] bg-[#060608] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-neutral-500">
              <span>
                {uploadingPurpose === "inline"
                  ? "Enviando imagem para o artigo..."
                  : "Arraste imagens ou use Ctrl+V para colar direto no texto"}
              </span>
              <span>~{readingMinutes} min de leitura</span>
            </div>
          </div>
        </div>

        {/* Right Editorial Settings Sidebar */}
        <aside className="space-y-6 p-5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c]">
          {/* Category */}
          <div className="space-y-3">
            <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-300">
              Categoria
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_POST_CATEGORIES.map((cat) => {
                const active = !customCategory.trim() && category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setCustomCategory("");
                    }}
                    className={`font-mono text-[11px] px-2.5 py-1.5 rounded-[2px] border transition-colors cursor-pointer ${
                      active
                        ? "border-[#9F1239] bg-[#9F1239]/18 text-white"
                        : "border-[#1c1c1f] bg-[#050505] text-neutral-400 hover:text-white hover:border-white/30"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            <Input
              placeholder="Ou digite outra categoria..."
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
            />
          </div>

          {/* Tags */}
          <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
            <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-300">
              Tags ({tags.length}/8)
            </label>
            <div className="flex gap-2">
              <Input
                placeholder="Ex: java, arquitetura"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag();
                  }
                }}
              />
              <Button type="button" variant="secondary" size="sm" onClick={addTag}>
                +
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-1 rounded-[2px] border border-[#1c1c1f] bg-[#050505] text-neutral-300"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remover tag ${tag}`}
                      className="text-neutral-500 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Summary / Excerpt */}
          <div className="space-y-2 pt-4 border-t border-white/[0.08]">
            <label
              htmlFor="post-excerpt"
              className="block font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-300"
            >
              Resumo (opcional)
            </label>
            <textarea
              id="post-excerpt"
              rows={3}
              maxLength={260}
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="Resumo exibido na lista de artigos. Se vazio, será gerado automaticamente."
              className="w-full bg-[#050505] border border-[#1c1c1f] focus:border-white/40 rounded-[2px] p-3 text-xs text-neutral-200 placeholder:text-neutral-500 focus:outline-none resize-none"
            />
          </div>

          {/* Cover Image (Card / List Thumbnail) with Drag & Drop */}
          <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-300">
                Imagem de capa (miniatura)
              </span>
              {coverImageUrl && (
                <button
                  type="button"
                  onClick={() => setCoverImageUrl("")}
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-neutral-500 hover:text-[#E11D48] cursor-pointer"
                >
                  Remover
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsCoverDragging(true);
              }}
              onDragLeave={() => setIsCoverDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsCoverDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleCoverOrBannerFile(file, "cover");
              }}
              onClick={() => coverFileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  coverFileInputRef.current?.click();
                }
              }}
              className={`aspect-[16/10] rounded-[2px] border border-dashed overflow-hidden bg-[#050505] flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors ${
                isCoverDragging
                  ? "border-[#9F1239] bg-[#9F1239]/10"
                  : "border-[#1c1c1f] hover:border-white/35"
              }`}
            >
              {coverImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coverImageUrl}
                  alt="Prévia da capa"
                  className="w-full h-full object-cover block"
                />
              ) : uploadingPurpose === "cover" ? (
                <Loader2 className="w-5 h-5 animate-spin text-accent" />
              ) : (
                <>
                  <ImageIcon className="w-5 h-5 text-neutral-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-neutral-400">
                    Clique ou arraste a capa
                  </span>
                </>
              )}
            </div>

            <input
              ref={coverFileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleCoverOrBannerFile(file, "cover");
                e.target.value = "";
              }}
              className="hidden"
            />

            <Input
              placeholder="Ou cole a URL da capa https://..."
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
            />
          </div>

          {/* Wide Banner Image (Article Top Hero) with Drag & Drop */}
          <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-300">
                Banner do artigo (topo)
              </span>
              {bannerImageUrl && (
                <button
                  type="button"
                  onClick={() => setBannerImageUrl("")}
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-neutral-500 hover:text-[#E11D48] cursor-pointer"
                >
                  Remover
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsBannerDragging(true);
              }}
              onDragLeave={() => setIsBannerDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsBannerDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleCoverOrBannerFile(file, "banner");
              }}
              onClick={() => bannerFileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  bannerFileInputRef.current?.click();
                }
              }}
              className={`aspect-[21/8] rounded-[2px] border border-dashed overflow-hidden bg-[#050505] flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                isBannerDragging
                  ? "border-[#9F1239] bg-[#9F1239]/10"
                  : "border-[#1c1c1f] hover:border-white/35"
              }`}
            >
              {bannerImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={bannerImageUrl}
                  alt="Prévia do banner"
                  className="w-full h-full object-cover block"
                />
              ) : uploadingPurpose === "banner" ? (
                <Loader2 className="w-5 h-5 animate-spin text-accent" />
              ) : (
                <>
                  <ImagePlus className="w-4 h-4 text-neutral-500" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-neutral-400">
                    Clique ou arraste o banner
                  </span>
                </>
              )}
            </div>

            <input
              ref={bannerFileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleCoverOrBannerFile(file, "banner");
                e.target.value = "";
              }}
              className="hidden"
            />

            <Input
              placeholder="Ou cole a URL do banner https://..."
              value={bannerImageUrl}
              onChange={(e) => setBannerImageUrl(e.target.value)}
            />
          </div>

          {/* Featured Toggle */}
          <label className="pt-4 border-t border-white/[0.08] flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="mt-1 accent-[#9F1239] w-4 h-4 cursor-pointer"
            />
            <span className="space-y-0.5">
              <span className="block text-sm font-medium text-white">
                Destacar artigo
              </span>
              <span className="block text-xs text-neutral-500">
                Eleva a relevância e posiciona na abertura da página inicial.
              </span>
            </span>
          </label>
        </aside>
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Excluir artigo"
        description="Esta ação remove o artigo, curtidas, visualizações e comentários permanentemente."
        maxWidth="sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-neutral-300">
            Tem certeza que deseja excluir{" "}
            <strong className="text-white">{title}</strong>?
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
    </div>
  );
}
