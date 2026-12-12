import { Api } from "@/lib/api";
import { ApiResponse } from "@/types/api.types";
import {
  CommentItem,
  CommentListResponse,
  CreatePostPayload,
  CreatorDashboardResponse,
  ImageUploadPurpose,
  PostAnalyticsResponse,
  PostDetail,
  PostListResponse,
  PostRecommendationsResponse,
  PostSortBy,
  PostStatus,
  PostSummary,
  SlugCheckResponse,
  UpdatePostPayload,
} from "@/types/post.types";

function authHeaders(idToken?: string | null): Record<string, string> | undefined {
  if (!idToken) return undefined;
  return { Authorization: `Bearer ${idToken}` };
}

export class PostService {
  public async listPosts(
    params?: {
      q?: string;
      sort?: PostSortBy;
      category?: string;
      tag?: string;
      status?: PostStatus | "all";
      page?: number;
      limit?: number;
    },
    idToken?: string | null
  ): Promise<ApiResponse<PostListResponse>> {
    return Api.get<PostListResponse>("/posts", undefined, {
      params,
      headers: authHeaders(idToken),
    });
  }

  public async getRecommendations(
    params?: { limit?: number; excludeId?: string },
    idToken?: string | null
  ): Promise<ApiResponse<PostRecommendationsResponse>> {
    return Api.get<PostRecommendationsResponse>("/posts/recommendations", undefined, {
      params,
      headers: authHeaders(idToken),
    });
  }

  public async getCreatorDashboard(
    idToken: string
  ): Promise<ApiResponse<CreatorDashboardResponse>> {
    return Api.get<CreatorDashboardResponse>("/posts/creator/dashboard", undefined, {
      headers: authHeaders(idToken),
    });
  }

  public async getPostAnalytics(
    id: string,
    idToken: string
  ): Promise<ApiResponse<PostAnalyticsResponse>> {
    return Api.get<PostAnalyticsResponse>(
      `/posts/${encodeURIComponent(id)}/analytics`,
      undefined,
      { headers: authHeaders(idToken) }
    );
  }

  public async setPostStatus(
    id: string,
    status: PostStatus,
    idToken: string
  ): Promise<ApiResponse<PostSummary>> {
    return Api.patch<PostSummary>(
      `/posts/${encodeURIComponent(id)}/status`,
      { status },
      { headers: authHeaders(idToken) }
    );
  }

  public async getPost(
    idOrSlug: string,
    idToken?: string | null
  ): Promise<ApiResponse<PostDetail>> {
    return Api.get<PostDetail>(`/posts/${encodeURIComponent(idOrSlug)}`, undefined, {
      headers: authHeaders(idToken),
    });
  }

  public async getPostByAuthorAndSlug(
    authorId: string,
    slug: string,
    idToken?: string | null
  ): Promise<ApiResponse<PostDetail>> {
    return Api.get<PostDetail>(
      `/posts/by-author/${encodeURIComponent(authorId)}/${encodeURIComponent(slug)}`,
      undefined,
      { headers: authHeaders(idToken) }
    );
  }

  public async getPostRecommendationsByAuthorAndSlug(
    authorId: string,
    slug: string,
    limit = 3,
    idToken?: string | null
  ): Promise<ApiResponse<PostRecommendationsResponse>> {
    return Api.get<PostRecommendationsResponse>(
      `/posts/by-author/${encodeURIComponent(authorId)}/${encodeURIComponent(slug)}/recommendations`,
      undefined,
      {
        params: { limit },
        headers: authHeaders(idToken),
      }
    );
  }

  public async checkSlug(
    title: string,
    idToken: string,
    excludeId?: string
  ): Promise<ApiResponse<SlugCheckResponse>> {
    return Api.get<SlugCheckResponse>("/posts/check-slug", undefined, {
      params: { title, excludeId },
      headers: authHeaders(idToken),
    });
  }

  public async getPostRecommendations(
    idOrSlug: string,
    limit = 3,
    idToken?: string | null
  ): Promise<ApiResponse<PostRecommendationsResponse>> {
    return Api.get<PostRecommendationsResponse>(
      `/posts/${encodeURIComponent(idOrSlug)}/recommendations`,
      undefined,
      {
        params: { limit },
        headers: authHeaders(idToken),
      }
    );
  }

  public async createPost(
    payload: CreatePostPayload,
    idToken: string
  ): Promise<ApiResponse<PostDetail>> {
    return Api.post<PostDetail>("/posts", payload, {
      headers: authHeaders(idToken),
    });
  }

  public async updatePost(
    id: string,
    payload: UpdatePostPayload,
    idToken: string
  ): Promise<ApiResponse<PostDetail>> {
    return Api.patch<PostDetail>(`/posts/${encodeURIComponent(id)}`, payload, {
      headers: authHeaders(idToken),
    });
  }

  public async deletePost(
    id: string,
    idToken: string
  ): Promise<ApiResponse<{ deleted: boolean; id: string }>> {
    return Api.delete<{ deleted: boolean; id: string }>(
      `/posts/${encodeURIComponent(id)}`,
      undefined,
      { headers: authHeaders(idToken) }
    );
  }

  public async uploadImage(
    imageBase64: string,
    extension: "png" | "jpg" | "jpeg" | "webp" | "gif",
    purpose: ImageUploadPurpose,
    idToken: string
  ): Promise<ApiResponse<{ url: string }>> {
    return Api.post<{ url: string }>(
      "/posts/upload-image",
      { imageBase64, extension, purpose },
      { headers: authHeaders(idToken) }
    );
  }

  public async toggleLike(
    idOrSlug: string,
    idToken: string
  ): Promise<ApiResponse<{ liked: boolean; likesCount: number }>> {
    return Api.post<{ liked: boolean; likesCount: number }>(
      `/posts/${encodeURIComponent(idOrSlug)}/like`,
      undefined,
      { headers: authHeaders(idToken) }
    );
  }

  public async recordView(
    idOrSlug: string,
    idToken?: string | null
  ): Promise<ApiResponse<{ viewsCount: number }>> {
    return Api.post<{ viewsCount: number }>(
      `/posts/${encodeURIComponent(idOrSlug)}/view`,
      undefined,
      { headers: authHeaders(idToken) }
    );
  }

  public async listComments(
    idOrSlug: string,
    idToken?: string | null
  ): Promise<ApiResponse<CommentListResponse>> {
    return Api.get<CommentListResponse>(
      `/posts/${encodeURIComponent(idOrSlug)}/comments`,
      undefined,
      { headers: authHeaders(idToken) }
    );
  }

  public async createComment(
    idOrSlug: string,
    content: string,
    idToken: string
  ): Promise<ApiResponse<{ comment: CommentItem; commentsCount: number }>> {
    return Api.post<{ comment: CommentItem; commentsCount: number }>(
      `/posts/${encodeURIComponent(idOrSlug)}/comments`,
      { content },
      { headers: authHeaders(idToken) }
    );
  }

  public async deleteComment(
    idOrSlug: string,
    commentId: string,
    idToken: string
  ): Promise<ApiResponse<{ deleted: boolean; commentId: string; commentsCount: number }>> {
    return Api.delete<{ deleted: boolean; commentId: string; commentsCount: number }>(
      `/posts/${encodeURIComponent(idOrSlug)}/comments/${encodeURIComponent(commentId)}`,
      undefined,
      { headers: authHeaders(idToken) }
    );
  }
}

export const postService = new PostService();
