"use client";

import React, { useEffect, useState } from "react";
import { MessageSquare, Send, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postService } from "@/lib/services/post.service";
import { CommentItem } from "@/types/post.types";
import { UserRole } from "@/types/user.types";
import { formatRelativeTime } from "@/lib/format";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { UserProfileModal } from "@/components/profile/UserProfileModal";
import { GoogleLoginButton } from "@/components/auth/GoogleLoginButton";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

interface CommentsSectionProps {
  postId: string;
  onCommentsCountChange?: (count: number) => void;
}

export function CommentsSection({
  postId,
  onCommentsCountChange,
}: CommentsSectionProps) {
  const { user, idToken, authActionLoading, getFreshIdToken, signInWithGoogle } = useAuth();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadedPostId, setLoadedPostId] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<{
    userId: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loading = loadedPostId !== postId;

  useEffect(() => {
    let cancelled = false;

    async function fetchComments() {
      const res = await postService.listComments(postId, idToken);
      if (cancelled) return;
      if (res.success && res.data) {
        setComments(res.data.items);
        onCommentsCountChange?.(res.data.total);
      }
      setLoadedPostId(postId);
    }

    fetchComments();
    return () => {
      cancelled = true;
    };
  }, [postId, idToken, onCommentsCountChange]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (trimmed.length < 2 || submitting) return;

    const token = await getFreshIdToken();
    if (!token) {
      await signInWithGoogle();
      return;
    }

    setSubmitting(true);
    setError(null);

    const res = await postService.createComment(postId, trimmed, token);
    if (res.success && res.data) {
      setComments((prev) => [...prev, res.data!.comment]);
      setContent("");
      onCommentsCountChange?.(res.data.commentsCount);
    } else {
      setError(res.error?.message || "Não foi possível publicar o comentário.");
    }

    setSubmitting(false);
  };

  const handleDelete = async (commentId: string) => {
    const token = await getFreshIdToken();
    if (!token) return;

    setDeletingId(commentId);
    const res = await postService.deleteComment(postId, commentId, token);
    if (res.success && res.data) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onCommentsCountChange?.(res.data.commentsCount);
    }
    setDeletingId(null);
  };

  return (
    <section id="comentarios" className="border-t border-[#1c1c1f] pt-12 mt-14 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="display-section text-2xl sm:text-3xl font-bold text-white">
            Comentários
          </h2>
          <span className="font-mono text-xs px-2 py-0.5 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] text-neutral-400">
            {comments.length}
          </span>
        </div>
      </div>

      {user ? (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-start gap-3">
            <UserAvatar
              photoUrl={user.photoUrl}
              firstName={user.firstName}
              lastName={user.lastName}
              isCreator={user.role === UserRole.CREATOR}
              size="sm"
              className="mt-1"
            />
            <div className="flex-1 space-y-2.5">
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                rows={3}
                maxLength={2000}
                placeholder="Compartilhe uma perspectiva, dúvida ou complemento sobre este artigo..."
                aria-label="Escreva seu comentário"
                className="w-full bg-[#0a0a0c] border border-[#1c1c1f] focus:border-white/40 rounded-[2px] px-4 py-3 text-sm text-[#F5F5F5] placeholder:text-neutral-500 focus:outline-none transition-colors resize-y min-h-[96px]"
              />
              {error && <p className="text-xs text-[#E11D48]">{error}</p>}
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-neutral-500">
                  {content.length}/2000 · Ctrl+Enter para enviar
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={submitting}
                  disabled={content.trim().length < 2}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                >
                  Comentar
                </Button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div className="p-6 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">
              Participe da discussão
            </p>
            <p className="text-sm text-neutral-400">
              Entre com sua conta Google para curtir e comentar neste artigo.
            </p>
          </div>
          <GoogleLoginButton
            onClick={signInWithGoogle}
            isLoading={authActionLoading}
            size="sm"
            text="Entrar com Google"
            className="shrink-0"
          />
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[0, 1].map((idx) => (
            <div key={idx} className="p-5 border border-[#1c1c1f] bg-[#0a0a0c] space-y-3">
              <div className="h-4 w-40 bg-[#141418] animate-pulse" />
              <div className="h-10 w-full bg-[#101014] animate-pulse" />
            </div>
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="py-10 border-t border-white/[0.06] flex items-center gap-3 text-neutral-500 text-sm">
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>Nenhum comentário ainda. Seja o primeiro a iniciar a conversa.</span>
        </div>
      ) : (
        <div className="divide-y divide-[#1c1c1f] border-t border-[#1c1c1f]">
          {comments.map((comment) => {
            const commentByCreator = comment.author.role === UserRole.CREATOR;
            const isOwnComment = Boolean(user && user.id === comment.author.id);
            const authorPhoto = isOwnComment ? user!.photoUrl : comment.author.photoUrl;
            const authorFirst = isOwnComment ? user!.firstName : comment.author.firstName;
            const authorLast = isOwnComment ? user!.lastName : comment.author.lastName;
            const authorOcc = isOwnComment ? user!.occupation : comment.author.occupation;
            const authorComp = isOwnComment ? user!.company : comment.author.company;
            return (
              <div key={comment.id} className="py-6 flex items-start gap-3.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedProfile({
                      userId: comment.author.id,
                      name: `${authorFirst} ${authorLast}`.trim(),
                    })
                  }
                  className="mt-0.5 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9F1239] rounded-[2px]"
                  aria-label={`Ver perfil de ${authorFirst} ${authorLast}`}
                >
                  <UserAvatar
                    photoUrl={authorPhoto}
                    firstName={authorFirst}
                    lastName={authorLast}
                    isCreator={commentByCreator}
                    size="sm"
                  />
                </button>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedProfile({
                            userId: comment.author.id,
                            name: `${authorFirst} ${authorLast}`.trim(),
                          })
                        }
                        className="text-sm font-semibold text-white hover:text-[#E11D48] transition-colors cursor-pointer text-left"
                      >
                        {authorFirst} {authorLast}
                      </button>
                      {commentByCreator && (
                        <Badge variant="accent" size="sm">
                          Autor
                        </Badge>
                      )}
                      {authorOcc && (
                        <span className="text-xs text-neutral-500">
                          {authorOcc}
                          {authorComp ? ` · ${authorComp}` : ""}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <time
                        dateTime={comment.createdAt}
                        className="font-mono text-[11px] text-neutral-500"
                      >
                        {formatRelativeTime(comment.createdAt)}
                      </time>

                      {comment.canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(comment.id)}
                          disabled={deletingId === comment.id}
                          aria-label="Excluir comentário"
                          title="Excluir comentário"
                          className="text-neutral-500 hover:text-[#E11D48] transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm sm:text-[15px] text-neutral-300 leading-relaxed whitespace-pre-wrap break-words">
                    {comment.content}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <UserProfileModal
        userId={selectedProfile?.userId || null}
        fallbackName={selectedProfile?.name}
        onClose={() => setSelectedProfile(null)}
      />
    </section>
  );
}
