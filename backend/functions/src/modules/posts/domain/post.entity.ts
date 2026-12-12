import { UserRole } from "../../users/domain/user-role.enum";

export type PostStatus = "published" | "draft" | "hidden";

export type PostSortBy = "recent" | "relevant" | "popular" | "discussed" | "oldest";

export interface PostAuthorSnapshot {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string;
  occupation: string;
  company?: string;
  role: UserRole;
}

export interface PostSearchIndex {
  titleTokens: string[];
  excerptTokens: string[];
  tagTokens: string[];
  categoryTokens: string[];
  bodyTermFreq: Record<string, number>;
  totalBodyTerms: number;
}

export interface PostViewerRecord {
  userId: string;
  user: PostAuthorSnapshot;
  viewCount: number;
  firstViewedAt: string;
  lastViewedAt: string;
}

export interface PostLikerRecord {
  userId: string;
  user: PostAuthorSnapshot;
  createdAt: string;
}

export interface PostEntity {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  content: string;
  coverImageUrl?: string;
  bannerImageUrl?: string;
  category: string;
  tags: string[];
  status: PostStatus;
  featured: boolean;
  readingTimeMinutes: number;
  authorId: string;
  author: PostAuthorSnapshot;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  relevanceScore: number;
  searchTokens: string[];
  searchIndex: PostSearchIndex;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
