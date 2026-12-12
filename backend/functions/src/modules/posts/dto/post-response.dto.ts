import { PostAuthorSnapshot, PostEntity, PostStatus } from "../domain/post.entity";

export interface PostSummaryDto {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  coverImageUrl?: string;
  bannerImageUrl?: string;
  category: string;
  tags: string[];
  status: PostStatus;
  featured: boolean;
  readingTimeMinutes: number;
  author: PostAuthorSnapshot;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  relevanceScore: number;
  likedByMe: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  matchSnippet?: string;
  searchScore?: number;
}

export interface PostDetailDto extends PostSummaryDto {
  content: string;
}

export function toPostSummaryDto(
  post: PostEntity,
  options?: {
    likedByMe?: boolean;
    matchSnippet?: string;
    searchScore?: number;
  }
): PostSummaryDto {
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    subtitle: post.subtitle,
    excerpt: post.excerpt,
    ...(post.coverImageUrl && { coverImageUrl: post.coverImageUrl }),
    ...(post.bannerImageUrl && { bannerImageUrl: post.bannerImageUrl }),
    category: post.category,
    tags: post.tags,
    status: post.status,
    featured: post.featured,
    readingTimeMinutes: post.readingTimeMinutes,
    author: post.author,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    viewsCount: post.viewsCount,
    relevanceScore: post.relevanceScore,
    likedByMe: Boolean(options?.likedByMe),
    publishedAt: post.publishedAt,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    ...(options?.matchSnippet && { matchSnippet: options.matchSnippet }),
    ...(options?.searchScore !== undefined && { searchScore: options.searchScore }),
  };
}

export function toPostDetailDto(
  post: PostEntity,
  options?: { likedByMe?: boolean }
): PostDetailDto {
  return {
    ...toPostSummaryDto(post, options),
    content: post.content,
  };
}
