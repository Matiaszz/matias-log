"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postService } from "@/lib/services/post.service";
import { PostDetail } from "@/types/post.types";
import { PostEditorForm } from "@/components/blog/PostEditorForm";

export default function EditPostPage() {
  const params = useParams<{ id: string }>();
  const postId = params?.id || "";
  const { isCreator, loading, idToken } = useAuth();

  const [post, setPost] = useState<PostDetail | null>(null);
  const [loadedPostId, setLoadedPostId] = useState<string | null>(null);

  const fetching = isCreator && Boolean(postId) && loadedPostId !== postId;

  useEffect(() => {
    if (loading || !isCreator || !postId) return;

    let active = true;
    async function fetchPost() {
      const res = await postService.getPost(postId, idToken);
      if (active) {
        setPost(res.success && res.data ? res.data : null);
        setLoadedPostId(postId);
      }
    }

    fetchPost();
    return () => {
      active = false;
    };
  }, [loading, isCreator, postId, idToken]);

  if (loading || fetching) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-neutral-400">
          Carregando editor...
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
        <p className="text-sm text-neutral-400">
          Apenas o criador do Matias.log pode editar artigos.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 border border-white/[0.14] hover:border-white/40 px-4 py-2.5 rounded-[2px] font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-200 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar aos artigos</span>
        </Link>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="w-full max-w-lg mx-auto px-5 py-24 text-center space-y-4">
        <h1 className="display-section text-2xl font-bold text-white">
          Artigo não encontrado
        </h1>
        <Link
          href="/"
          className="inline-flex items-center gap-2 border border-white/[0.14] hover:border-white/40 px-4 py-2.5 rounded-[2px] font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-200 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar aos artigos</span>
        </Link>
      </div>
    );
  }

  return <PostEditorForm initialPost={post} />;
}
