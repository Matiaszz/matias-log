import { UserRole } from "./user.types";

export type PostStatus = "published" | "draft" | "hidden";

export type PostSortBy = "recent" | "relevant" | "popular" | "discussed" | "oldest";

export type ImageUploadPurpose = "cover" | "banner" | "inline";

export const POST_SORT_OPTIONS: { value: PostSortBy; label: string }[] = [
  { value: "relevant", label: "Mais relevantes" },
  { value: "recent", label: "Mais recentes" },
  { value: "popular", label: "Mais curtidos" },
  { value: "discussed", label: "Mais comentados" },
  { value: "oldest", label: "Mais antigos" },
];

export const DEFAULT_POST_CATEGORIES = [
  "Engenharia",
  "Arquitetura",
  "Backend",
  "Frontend",
  "Cloud & DevOps",
  "Carreira",
  "Notas",
];

export interface PostAuthorSnapshot {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string;
  occupation: string;
  company?: string;
  role: UserRole;
}

export interface PostSummary {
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

export interface PostDetail extends PostSummary {
  content: string;
}

export interface PostListResponse {
  items: PostSummary[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  categories: string[];
  tags: string[];
  query: string;
  sort: PostSortBy;
}

export interface PostRecommendationsResponse {
  mostRelevant: PostSummary[];
  mostRecent: PostSummary[];
}

export interface CreatePostPayload {
  title: string;
  subtitle?: string;
  excerpt?: string;
  content: string;
  coverImageUrl?: string;
  bannerImageUrl?: string;
  category: string;
  tags?: string[];
  status?: PostStatus;
  featured?: boolean;
}

export type UpdatePostPayload = Partial<CreatePostPayload>;

export interface CommentAuthorSnapshot {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string;
  occupation: string;
  company: string;
  role: UserRole;
}

export interface CommentItem {
  id: string;
  postId: string;
  author: CommentAuthorSnapshot;
  content: string;
  createdAt: string;
  updatedAt: string;
  canDelete: boolean;
}

export interface CommentListResponse {
  items: CommentItem[];
  total: number;
}

export interface CreatorDashboardSummary {
  totalPosts: number;
  publishedCount: number;
  draftCount: number;
  hiddenCount: number;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
}

export interface CreatorDashboardResponse {
  summary: CreatorDashboardSummary;
  items: PostSummary[];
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

export interface PostActivityEvent {
  id: string;
  type: "view" | "like" | "comment";
  timestamp: string;
  user: PostAuthorSnapshot;
  detail?: string;
  viewCount?: number;
  commentId?: string;
}

export interface PostAnalyticsResponse {
  post: PostSummary;
  viewers: PostViewerRecord[];
  likers: PostLikerRecord[];
  comments: CommentItem[];
  uniqueLoggedViewersCount: number;
  loggedViewsTotal: number;
  anonymousViewsCount: number;
  timeline: PostActivityEvent[];
}

export interface SlugCheckResponse {
  baseSlug: string;
  slug: string;
  authorId: string;
  urlPath: string;
  hasConflict: boolean;
  existingCount: number;
  nextNumber: number | null;
}
