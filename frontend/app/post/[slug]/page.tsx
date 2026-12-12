"use client";

import React from "react";
import { useParams } from "next/navigation";
import { PostDetailView } from "@/components/blog/PostDetailView";

export default function LegacyPostDetailPage() {
  const params = useParams<{ slug: string }>();
  return <PostDetailView slug={params?.slug || ""} />;
}
