"use client";

import React, { useState } from "react";
import { Heart } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { postService } from "@/lib/services/post.service";

interface LikeButtonProps {
  postId: string;
  initialLiked: boolean;
  initialCount: number;
  size?: "sm" | "md";
  onChange?: (next: { liked: boolean; likesCount: number }) => void;
}

export function LikeButton({
  postId,
  initialLiked,
  initialCount,
  size = "sm",
  onChange,
}: LikeButtonProps) {
  const { user, getFreshIdToken, signInWithGoogle } = useAuth();
  const [localState, setLocalState] = useState<{
    postId: string;
    baseLiked: boolean;
    baseCount: number;
    liked: boolean;
    likesCount: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const isLocalFresh =
    localState &&
    localState.postId === postId &&
    localState.baseLiked === initialLiked &&
    localState.baseCount === initialCount;

  const liked = isLocalFresh ? localState.liked : initialLiked;
  const likesCount = isLocalFresh ? localState.likesCount : initialCount;

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (busy) return;

    if (!user) {
      await signInWithGoogle();
      return;
    }

    const token = await getFreshIdToken();
    if (!token) return;

    const prevLiked = liked;
    const prevCount = likesCount;
    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

    setLocalState({
      postId,
      baseLiked: initialLiked,
      baseCount: initialCount,
      liked: optimisticLiked,
      likesCount: optimisticCount,
    });
    setBusy(true);

    try {
      const res = await postService.toggleLike(postId, token);
      if (res.success && res.data) {
        setLocalState({
          postId,
          baseLiked: initialLiked,
          baseCount: initialCount,
          liked: res.data.liked,
          likesCount: res.data.likesCount,
        });
        onChange?.(res.data);
      } else {
        setLocalState({
          postId,
          baseLiked: initialLiked,
          baseCount: initialCount,
          liked: prevLiked,
          likesCount: prevCount,
        });
      }
    } catch {
      setLocalState({
        postId,
        baseLiked: initialLiked,
        baseCount: initialCount,
        liked: prevLiked,
        likesCount: prevCount,
      });
    } finally {
      setBusy(false);
    }
  };

  const sizeClass =
    size === "md"
      ? "px-4 py-2 text-xs gap-2"
      : "px-2.5 py-1 text-[11px] gap-1.5";

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      aria-pressed={liked}
      aria-label={liked ? "Remover curtida" : "Curtir artigo"}
      title={user ? (liked ? "Remover curtida" : "Curtir artigo") : "Entre para curtir"}
      className={`inline-flex items-center font-mono rounded-[2px] border transition-colors cursor-pointer select-none ${sizeClass} ${
        liked
          ? "bg-[#9F1239]/16 border-[#9F1239]/55 text-[#E11D48]"
          : "bg-transparent border-white/[0.10] text-neutral-400 hover:text-white hover:border-white/30"
      }`}
    >
      <Heart
        className={`${size === "md" ? "w-4 h-4" : "w-3.5 h-3.5"} ${
          liked ? "fill-[#E11D48] text-[#E11D48]" : ""
        }`}
      />
      <span>{likesCount}</span>
    </button>
  );
}
