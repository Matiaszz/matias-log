"use client";

import React from "react";
import { useParams } from "next/navigation";
import { PostDetailView } from "@/components/blog/PostDetailView";

export default function AuthorPostDetailPage() {
  const params = useParams<{ authorId: string; slug: string }>();
  return (
    <PostDetailView
      authorId={params?.authorId || ""}
      slug={params?.slug || ""}
    />
  );
}
