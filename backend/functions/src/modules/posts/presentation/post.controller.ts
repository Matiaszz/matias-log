import { Response } from "express";
import { randomUUID } from "crypto";
import { firebaseStorage } from "../../../shared/infrastructure/firebaseAdmin";
import { sendError, sendSuccess } from "../../../shared/infrastructure/utils/apiResponse";
import { ErrorCode } from "../../../shared/infrastructure/types/api.types";
import { AuthenticatedRequest } from "../../../shared/infrastructure/middlewares/auth.middleware";
import { isCreatorUser, resolveUserRole } from "../../users/domain/user-role.enum";
import { PostEntity, PostSortBy, PostStatus } from "../domain/post.entity";
import { CreatePostDto, UpdatePostDto } from "../dto/post-mutation.dto";
import { toPostDetailDto, toPostSummaryDto } from "../dto/post-response.dto";
import { toCommentResponseDto } from "../dto/comment.dto";
import { postRepository } from "../repositories/post.repository";
import { buildPostSearchData } from "../services/search-index.service";
import {
  buildExcerpt,
  calculateReadingTime,
  calculateRelevanceScore,
  generateSlug,
} from "../services/relevance.service";

const VALID_SORTS: PostSortBy[] = ["recent", "relevant", "popular", "discussed", "oldest"];
const VALID_STATUSES: PostStatus[] = ["published", "draft", "hidden"];
const ALLOWED_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function sanitizeTags(rawTags?: string[]): string[] {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of rawTags) {
    if (typeof raw !== "string") continue;
    const tag = raw.trim().replace(/^#+/, "").slice(0, 32);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(tag);
    }
    if (cleaned.length >= 8) break;
  }

  return cleaned;
}

function isValidHttpUrl(value?: string): boolean {
  if (!value || !value.trim()) return true;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export class PostController {
  /**
   * List, search (full-text index), filter and sort posts.
   * Endpoint: GET /posts
   */
  public async listPosts(req: AuthenticatedRequest, res: Response): Promise<void> {
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    const rawSort = typeof req.query.sort === "string" ? req.query.sort : undefined;
    const sort: PostSortBy | undefined = rawSort && VALID_SORTS.includes(rawSort as PostSortBy) ?
      (rawSort as PostSortBy) :
      undefined;

    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const tag = typeof req.query.tag === "string" ? req.query.tag : undefined;
    const page = typeof req.query.page === "string" ? Number.parseInt(req.query.page, 10) || 1 : 1;
    const limit = typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) || 12 : 12;

    const viewerIsCreator = isCreatorUser(req.currentUser?.id);
    const rawStatus = typeof req.query.status === "string" ? req.query.status : "published";
    const status: PostStatus | "all" =
      viewerIsCreator &&
      (rawStatus === "all" || VALID_STATUSES.includes(rawStatus as PostStatus)) ?
        (rawStatus as PostStatus | "all") :
        "published";

    const result = await postRepository.listPosts({
      q,
      sort,
      category,
      tag,
      status,
      includeDrafts: viewerIsCreator,
      page,
      limit,
    });

    const postIds = result.items.map((item) => item.post.id);
    const likedSet = await postRepository.getLikedPostIds(postIds, req.currentUser?.id);

    const items = result.items.map((item) =>
      toPostSummaryDto(item.post, {
        likedByMe: likedSet.has(item.post.id),
        matchSnippet: item.matchSnippet,
        searchScore: item.searchScore,
      })
    );

    sendSuccess(res, {
      items,
      total: result.total,
      page: result.page,
      limit: result.limit,
      hasMore: result.hasMore,
      categories: result.categories,
      tags: result.tags,
      query: q?.trim() || "",
      sort: sort || (q?.trim() ? "relevant" : "recent"),
    });
  }

  /**
   * Returns recommended posts ranked by relevance and recency.
   * Endpoint: GET /posts/recommendations
   */
  public async getRecommendations(req: AuthenticatedRequest, res: Response): Promise<void> {
    const limit = typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) || 4 : 4;
    const excludeId = typeof req.query.excludeId === "string" ? req.query.excludeId : undefined;

    const { mostRelevant, mostRecent } = await postRepository.getRecommendations({
      limit,
      excludeId,
    });

    const allIds = [...mostRelevant, ...mostRecent].map((p) => p.id);
    const likedSet = await postRepository.getLikedPostIds(allIds, req.currentUser?.id);

    sendSuccess(res, {
      mostRelevant: mostRelevant.map((p) =>
        toPostSummaryDto(p, { likedByMe: likedSet.has(p.id) })
      ),
      mostRecent: mostRecent.map((p) =>
        toPostSummaryDto(p, { likedByMe: likedSet.has(p.id) })
      ),
    });
  }

  /**
   * Creator dashboard with all articles (published, draft, hidden) and aggregated stats.
   * Endpoint: GET /posts/creator/dashboard
   */
  public async getCreatorDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor pode acessar este painel.",
      });
      return;
    }

    const { posts, summary } = await postRepository.getCreatorDashboard();
    const likedSet = await postRepository.getLikedPostIds(
      posts.map((p) => p.id),
      creator.id
    );

    sendSuccess(res, {
      summary,
      items: posts.map((post) =>
        toPostSummaryDto(post, { likedByMe: likedSet.has(post.id) })
      ),
    });
  }

  /**
   * Detailed activity analytics for a single post: who viewed, liked, and commented.
   * Endpoint: GET /posts/:id/analytics
   */
  public async getPostAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor pode visualizar as métricas detalhadas.",
      });
      return;
    }

    const idOrSlug = String(req.params.id || "").trim();
    const existing = await postRepository.findByIdOrSlug(idOrSlug);
    if (!existing) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const analytics = await postRepository.getPostAnalytics(existing.id);
    if (!analytics) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const likedSet = await postRepository.getLikedPostIds([analytics.post.id], creator.id);

    sendSuccess(res, {
      post: toPostSummaryDto(analytics.post, {
        likedByMe: likedSet.has(analytics.post.id),
      }),
      viewers: analytics.viewers,
      likers: analytics.likers,
      comments: analytics.comments.map((comment) =>
        toCommentResponseDto(comment, { userId: creator.id, isCreator: true })
      ),
      uniqueLoggedViewersCount: analytics.uniqueLoggedViewersCount,
      loggedViewsTotal: analytics.loggedViewsTotal,
      anonymousViewsCount: analytics.anonymousViewsCount,
      timeline: analytics.timeline,
    });
  }

  /**
   * Quick status change (published / hidden / draft) for CREATOR.
   * Endpoint: PATCH /posts/:id/status
   */
  public async setPostStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor pode alterar a visibilidade do artigo.",
      });
      return;
    }

    const idOrSlug = String(req.params.id || "").trim();
    const { status } = req.body as { status?: PostStatus };

    if (!status || !VALID_STATUSES.includes(status)) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "Status inválido. Use published, hidden ou draft.",
      });
      return;
    }

    const existing = await postRepository.findByIdOrSlug(idOrSlug);
    if (!existing) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const now = new Date().toISOString();
    const publishedAt =
      status === "published" ? existing.publishedAt || now : existing.publishedAt;

    const updated = await postRepository.update(existing.id, {
      status,
      publishedAt,
      updatedAt: now,
    });

    if (!updated) {
      sendError(res, ErrorCode.INTERNAL_ERROR, req.path, {
        message: "Erro ao atualizar status do artigo.",
      });
      return;
    }

    const likedSet = await postRepository.getLikedPostIds([updated.id], creator.id);
    sendSuccess(res, toPostSummaryDto(updated, { likedByMe: likedSet.has(updated.id) }));
  }

  /**
   * Checks whether a title's generated slug conflicts with another post by this author.
   * Endpoint: GET /posts/check-slug?title=...&excludeId=...
   */
  public async checkSlug(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor do blog pode verificar slugs.",
      });
      return;
    }

    const title = typeof req.query.title === "string" ? req.query.title.trim() : "";
    const excludeId = typeof req.query.excludeId === "string" ? req.query.excludeId.trim() : undefined;

    if (title.length < 3) {
      sendSuccess(res, {
        baseSlug: "",
        slug: "",
        authorId: creator.id,
        urlPath: "",
        hasConflict: false,
        existingCount: 0,
        nextNumber: null,
      });
      return;
    }

    const baseSlug = generateSlug(title);
    const resolution = await postRepository.resolveUniqueSlugForAuthor(
      creator.id,
      baseSlug,
      excludeId || undefined
    );

    sendSuccess(res, {
      ...resolution,
      authorId: creator.id,
      urlPath: `/post/${creator.id}/${resolution.slug}`,
    });
  }

  /**
   * Get single post by authorId + slug.
   * Endpoint: GET /posts/by-author/:authorId/:slug
   */
  public async getPostByAuthorAndSlug(req: AuthenticatedRequest, res: Response): Promise<void> {
    const authorId = String(req.params.authorId || "").trim();
    const slug = String(req.params.slug || "").trim();

    if (!authorId || !slug) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "Artigo inválido.",
      });
      return;
    }

    const post = await postRepository.findByAuthorAndSlug(authorId, slug);
    const viewerIsCreator = isCreatorUser(req.currentUser?.id);

    if (!post || (post.status !== "published" && !viewerIsCreator)) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const likedSet = await postRepository.getLikedPostIds([post.id], req.currentUser?.id);
    sendSuccess(res, toPostDetailDto(post, { likedByMe: likedSet.has(post.id) }));
  }

  /**
   * Returns recommendations tailored to a post identified by authorId + slug.
   * Endpoint: GET /posts/by-author/:authorId/:slug/recommendations
   */
  public async getPostRecommendationsByAuthorAndSlug(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    const authorId = String(req.params.authorId || "").trim();
    const slug = String(req.params.slug || "").trim();
    const limit = typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) || 3 : 3;

    const post = await postRepository.findByAuthorAndSlug(authorId, slug);
    if (!post) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const { mostRelevant, mostRecent } = await postRepository.getRecommendations({
      limit,
      excludeId: post.id,
      referencePost: post,
    });

    const allIds = [...mostRelevant, ...mostRecent].map((p) => p.id);
    const likedSet = await postRepository.getLikedPostIds(allIds, req.currentUser?.id);

    sendSuccess(res, {
      mostRelevant: mostRelevant.map((p) =>
        toPostSummaryDto(p, { likedByMe: likedSet.has(p.id) })
      ),
      mostRecent: mostRecent.map((p) =>
        toPostSummaryDto(p, { likedByMe: likedSet.has(p.id) })
      ),
    });
  }

  /**
   * Get single post by ID or slug.
   * Endpoint: GET /posts/:idOrSlug
   */
  public async getPost(req: AuthenticatedRequest, res: Response): Promise<void> {
    const idOrSlug = String(req.params.idOrSlug || "").trim();
    if (!idOrSlug) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "Artigo inválido.",
      });
      return;
    }

    const post = await postRepository.findByIdOrSlug(idOrSlug);
    const viewerIsCreator = isCreatorUser(req.currentUser?.id);

    if (!post || (post.status !== "published" && !viewerIsCreator)) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const likedSet = await postRepository.getLikedPostIds([post.id], req.currentUser?.id);
    sendSuccess(res, toPostDetailDto(post, { likedByMe: likedSet.has(post.id) }));
  }

  /**
   * Returns recommendations tailored to a specific post.
   * Endpoint: GET /posts/:idOrSlug/recommendations
   */
  public async getPostRecommendations(req: AuthenticatedRequest, res: Response): Promise<void> {
    const idOrSlug = String(req.params.idOrSlug || "").trim();
    const limit = typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) || 3 : 3;

    const post = await postRepository.findByIdOrSlug(idOrSlug);
    if (!post) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const { mostRelevant, mostRecent } = await postRepository.getRecommendations({
      limit,
      excludeId: post.id,
      referencePost: post,
    });

    const allIds = [...mostRelevant, ...mostRecent].map((p) => p.id);
    const likedSet = await postRepository.getLikedPostIds(allIds, req.currentUser?.id);

    sendSuccess(res, {
      mostRelevant: mostRelevant.map((p) =>
        toPostSummaryDto(p, { likedByMe: likedSet.has(p.id) })
      ),
      mostRecent: mostRecent.map((p) =>
        toPostSummaryDto(p, { likedByMe: likedSet.has(p.id) })
      ),
    });
  }

  /**
   * Create a new blog post (CREATOR ONLY).
   * Endpoint: POST /posts
   */
  public async createPost(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor do blog pode publicar artigos.",
      });
      return;
    }

    const body = req.body as CreatePostDto;
    const title = (body.title || "").trim();
    const subtitle = (body.subtitle || "").trim();
    const content = (body.content || "").trim();
    const category = (body.category || "").trim() || "Engenharia";
    const coverImageUrl = body.coverImageUrl?.trim() || "";
    const bannerImageUrl = body.bannerImageUrl?.trim() || "";
    const status: PostStatus =
      body.status && VALID_STATUSES.includes(body.status) ? body.status : "published";
    const featured = Boolean(body.featured);
    const tags = sanitizeTags(body.tags);

    if (title.length < 3 || title.length > 160) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "O título deve ter entre 3 e 160 caracteres.",
      });
      return;
    }

    if (content.length < 20) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "O conteúdo do artigo é muito curto.",
      });
      return;
    }

    if (!isValidHttpUrl(coverImageUrl) || !isValidHttpUrl(bannerImageUrl)) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "A URL da imagem de capa ou banner é inválida.",
      });
      return;
    }

    const now = new Date().toISOString();
    const publishedAt = status === "published" ? now : null;
    const excerpt = buildExcerpt(content, subtitle, body.excerpt);
    const readingTimeMinutes = calculateReadingTime(content);
    const slugResolution = await postRepository.resolveUniqueSlugForAuthor(
      creator.id,
      generateSlug(title)
    );
    const slug = slugResolution.slug;
    const { searchTokens, searchIndex } = buildPostSearchData({
      title,
      subtitle,
      excerpt,
      content,
      category,
      tags,
    });

    const relevanceScore = calculateRelevanceScore({
      likesCount: 0,
      commentsCount: 0,
      viewsCount: 0,
      featured,
      publishedAt: publishedAt || now,
    });

    const newPost: PostEntity = {
      id: randomUUID(),
      slug,
      title,
      subtitle,
      excerpt,
      content,
      ...(coverImageUrl && { coverImageUrl }),
      ...(bannerImageUrl && { bannerImageUrl }),
      category,
      tags,
      status,
      featured,
      readingTimeMinutes,
      authorId: creator.id,
      author: {
        id: creator.id,
        firstName: creator.firstName,
        lastName: creator.lastName,
        photoUrl: creator.photoUrl,
        occupation: creator.occupation,
        company: creator.company,
        role: resolveUserRole(creator.id),
      },
      likesCount: 0,
      commentsCount: 0,
      viewsCount: 0,
      relevanceScore,
      searchTokens,
      searchIndex,
      publishedAt,
      createdAt: now,
      updatedAt: now,
    };

    const created = await postRepository.create(newPost);
    sendSuccess(res, toPostDetailDto(created, { likedByMe: false }), 201);
  }

  /**
   * Update an existing blog post (CREATOR ONLY).
   * Endpoint: PATCH /posts/:id
   */
  public async updatePost(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor do blog pode editar artigos.",
      });
      return;
    }

    const idOrSlug = String(req.params.id || "").trim();
    const existing = await postRepository.findByIdOrSlug(idOrSlug);
    if (!existing) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const body = req.body as UpdatePostDto;

    if (
      (body.coverImageUrl !== undefined && !isValidHttpUrl(body.coverImageUrl)) ||
      (body.bannerImageUrl !== undefined && !isValidHttpUrl(body.bannerImageUrl))
    ) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "A URL da imagem de capa ou banner é inválida.",
      });
      return;
    }

    const title = body.title !== undefined ? body.title.trim() : existing.title;
    const subtitle = body.subtitle !== undefined ? body.subtitle.trim() : existing.subtitle;
    const content = body.content !== undefined ? body.content.trim() : existing.content;
    const category = body.category !== undefined ? (body.category.trim() || "Engenharia") : existing.category;
    const tags = body.tags !== undefined ? sanitizeTags(body.tags) : existing.tags;
    const status: PostStatus =
      body.status && VALID_STATUSES.includes(body.status) ? body.status : existing.status;
    const featured = body.featured !== undefined ? Boolean(body.featured) : existing.featured;

    if (title.length < 3 || title.length > 160) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "O título deve ter entre 3 e 160 caracteres.",
      });
      return;
    }

    if (content.length < 20) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "O conteúdo do artigo é muito curto.",
      });
      return;
    }

    const now = new Date().toISOString();
    const publishedAt =
      status === "published" ?
        existing.publishedAt || now :
        existing.publishedAt;

    const excerpt = buildExcerpt(
      content,
      subtitle,
      body.excerpt !== undefined ? body.excerpt : existing.excerpt
    );
    const readingTimeMinutes = calculateReadingTime(content);

    const nextSlug =
      body.title !== undefined && title !== existing.title ?
        (await postRepository.resolveUniqueSlugForAuthor(
          creator.id,
          generateSlug(title),
          existing.id
        )).slug :
        existing.slug;

    const { searchTokens, searchIndex } = buildPostSearchData({
      title,
      subtitle,
      excerpt,
      content,
      category,
      tags,
    });

    const relevanceScore = calculateRelevanceScore({
      likesCount: existing.likesCount,
      commentsCount: existing.commentsCount,
      viewsCount: existing.viewsCount,
      featured,
      publishedAt: publishedAt || existing.createdAt,
    });

    const updates: Partial<PostEntity> = {
      slug: nextSlug,
      title,
      subtitle,
      excerpt,
      content,
      category,
      tags,
      status,
      featured,
      readingTimeMinutes,
      publishedAt,
      relevanceScore,
      searchTokens,
      searchIndex,
      author: {
        id: creator.id,
        firstName: creator.firstName,
        lastName: creator.lastName,
        photoUrl: creator.photoUrl,
        occupation: creator.occupation,
        company: creator.company,
        role: resolveUserRole(creator.id),
      },
      updatedAt: now,
    };

    if (body.coverImageUrl !== undefined) {
      updates.coverImageUrl = body.coverImageUrl.trim();
    }
    if (body.bannerImageUrl !== undefined) {
      updates.bannerImageUrl = body.bannerImageUrl.trim();
    }

    const updated = await postRepository.update(existing.id, updates);
    if (!updated) {
      sendError(res, ErrorCode.INTERNAL_ERROR, req.path, {
        message: "Erro ao atualizar artigo.",
      });
      return;
    }

    const likedSet = await postRepository.getLikedPostIds([updated.id], creator.id);
    sendSuccess(res, toPostDetailDto(updated, { likedByMe: likedSet.has(updated.id) }));
  }

  /**
   * Delete a post (CREATOR ONLY).
   * Endpoint: DELETE /posts/:id
   */
  public async deletePost(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor do blog pode excluir artigos.",
      });
      return;
    }

    const idOrSlug = String(req.params.id || "").trim();
    const existing = await postRepository.findByIdOrSlug(idOrSlug);
    if (!existing) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    await postRepository.delete(existing.id);
    sendSuccess(res, { deleted: true, id: existing.id });
  }

  /**
   * Toggle like on a published post (MEMBER or CREATOR).
   * Endpoint: POST /posts/:idOrSlug/like
   */
  public async toggleLike(req: AuthenticatedRequest, res: Response): Promise<void> {
    const user = req.currentUser;
    if (!user) {
      sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
        message: "Faça login para curtir este artigo.",
      });
      return;
    }

    const idOrSlug = String(req.params.idOrSlug || "").trim();
    const post = await postRepository.findByIdOrSlug(idOrSlug);
    if (!post || post.status !== "published") {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const result = await postRepository.toggleLike(post.id, user);
    if (!result) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    sendSuccess(res, result);
  }

  /**
   * Record a view on a published post (tracks logged-in viewer when authenticated).
   * Endpoint: POST /posts/:idOrSlug/view
   */
  public async recordView(req: AuthenticatedRequest, res: Response): Promise<void> {
    const idOrSlug = String(req.params.idOrSlug || "").trim();
    const post = await postRepository.findByIdOrSlug(idOrSlug);

    if (!post || post.status !== "published") {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const viewsCount = await postRepository.incrementViews(post.id, req.currentUser);
    sendSuccess(res, { viewsCount: viewsCount ?? post.viewsCount });
  }

  /**
   * Upload cover, banner, or inline content image for an article (CREATOR ONLY).
   * Endpoints: POST /posts/upload-image & POST /posts/upload-cover
   */
  public async uploadImage(req: AuthenticatedRequest, res: Response): Promise<void> {
    const creator = req.currentUser;
    if (!creator || !isCreatorUser(creator.id)) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Apenas o autor do blog pode enviar imagens.",
      });
      return;
    }

    const { imageBase64, extension, purpose } = req.body as {
      imageBase64?: string;
      extension?: string;
      purpose?: "cover" | "banner" | "inline";
    };

    const ext = (extension || "").toLowerCase().replace(/^\./, "");
    if (!imageBase64 || !ALLOWED_IMAGE_EXTS.has(ext)) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "Envie uma imagem PNG, JPG, WEBP ou GIF válida.",
      });
      return;
    }

    const base64Clean = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
    const buffer = Buffer.from(base64Clean, "base64");

    if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "A imagem deve ter no máximo 8 MB.",
      });
      return;
    }

    const mimeType =
      ext === "png" ?
        "image/png" :
        ext === "webp" ?
          "image/webp" :
          ext === "gif" ?
            "image/gif" :
            "image/jpeg";

    const folder =
      purpose === "banner" ?
        "banners" :
        purpose === "inline" ?
          "article-images" :
          "covers";

    const fileId = randomUUID();
    const token = randomUUID();
    const filePath = `${folder}/${fileId}.${ext}`;

    try {
      const bucket = firebaseStorage.bucket();
      const file = bucket.file(filePath);

      await file.save(buffer, {
        metadata: {
          contentType: mimeType,
          metadata: {
            firebaseStorageDownloadTokens: token,
          },
        },
      });

      const encodedPath = encodeURIComponent(filePath);
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${token}`;

      sendSuccess(res, { url }, 201);
    } catch {
      sendError(res, ErrorCode.INTERNAL_ERROR, req.path, {
        message: "Não foi possível salvar a imagem.",
      });
    }
  }
}

export const postController = new PostController();
