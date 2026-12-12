import { firestoreDb } from "../../../shared/infrastructure/firebaseAdmin";
import { UserEntity } from "../../users/domain/user.entity";
import { resolveUserRole } from "../../users/domain/user-role.enum";
import { userRepository } from "../../users/repositories/user.repository";
import {
  PostAuthorSnapshot,
  PostEntity,
  PostLikerRecord,
  PostSortBy,
  PostStatus,
  PostViewerRecord,
} from "../domain/post.entity";
import { CommentEntity } from "../domain/comment.entity";
import {
  buildQueryTokens,
  extractMatchSnippet,
  normalizeText,
  scorePostAgainstQuery,
} from "../services/search-index.service";
import {
  calculateRelatedScore,
  calculateRelevanceScore,
} from "../services/relevance.service";

export interface ListPostsOptions {
  q?: string;
  sort?: PostSortBy;
  category?: string;
  tag?: string;
  status?: PostStatus | "all";
  includeDrafts?: boolean;
  page?: number;
  limit?: number;
}

export interface ScoredPostItem {
  post: PostEntity;
  searchScore?: number;
  matchSnippet?: string;
}

export interface ListPostsResult {
  items: ScoredPostItem[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  categories: string[];
  tags: string[];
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

export interface PostActivityEvent {
  id: string;
  type: "view" | "like" | "comment";
  timestamp: string;
  user: PostAuthorSnapshot;
  detail?: string;
  viewCount?: number;
  commentId?: string;
}

export interface PostAnalyticsResult {
  post: PostEntity;
  viewers: PostViewerRecord[];
  likers: PostLikerRecord[];
  comments: CommentEntity[];
  uniqueLoggedViewersCount: number;
  loggedViewsTotal: number;
  anonymousViewsCount: number;
  timeline: PostActivityEvent[];
}

export interface SlugResolutionResult {
  baseSlug: string;
  slug: string;
  hasConflict: boolean;
  existingCount: number;
  nextNumber: number | null;
}

function toUserSnapshot(user: UserEntity): PostAuthorSnapshot {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    photoUrl: user.photoUrl,
    occupation: user.occupation,
    company: user.company,
    role: resolveUserRole(user.id),
  };
}

export class PostRepository {
  private collection = firestoreDb.collection("posts");

  private hydratePost(id: string, data: FirebaseFirestore.DocumentData): PostEntity {
    return {
      ...data,
      id,
      tags: Array.isArray(data.tags) ? data.tags : [],
      searchTokens: Array.isArray(data.searchTokens) ? data.searchTokens : [],
      likesCount: typeof data.likesCount === "number" ? data.likesCount : 0,
      commentsCount: typeof data.commentsCount === "number" ? data.commentsCount : 0,
      viewsCount: typeof data.viewsCount === "number" ? data.viewsCount : 0,
      relevanceScore: typeof data.relevanceScore === "number" ? data.relevanceScore : 0,
      featured: Boolean(data.featured),
    } as PostEntity;
  }

  /**
   * Hydrates posts with live author snapshots from the `users` collection so profile
   * photo or name changes reflect immediately everywhere without stale snapshots.
   */
  public async hydratePostsWithLiveAuthors(posts: PostEntity[]): Promise<PostEntity[]> {
    if (posts.length === 0) return posts;
    const authorIds = posts.map((p) => p.authorId || p.author?.id).filter(Boolean);
    const usersMap = await userRepository.findByIds(authorIds);

    return posts.map((post) => {
      const authorId = post.authorId || post.author?.id;
      const liveUser = authorId ? usersMap.get(authorId) : undefined;
      if (!liveUser) return post;
      return {
        ...post,
        author: toUserSnapshot(liveUser),
      };
    });
  }

  /**
   * Propagates updated author profile data into stored post documents.
   */
  public async syncAuthorSnapshot(user: UserEntity): Promise<void> {
    const snap = await this.collection.where("authorId", "==", user.id).get();
    if (snap.empty) return;

    const snapshot = toUserSnapshot(user);
    for (let i = 0; i < snap.docs.length; i += 450) {
      const batch = firestoreDb.batch();
      snap.docs.slice(i, i + 450).forEach((doc) => {
        batch.update(doc.ref, { author: snapshot });
      });
      await batch.commit();
    }
  }

  public async findById(id: string): Promise<PostEntity | null> {
    const doc = await this.collection.doc(id).get();
    if (!doc.exists) return null;
    const [hydrated] = await this.hydratePostsWithLiveAuthors([
      this.hydratePost(doc.id, doc.data() || {}),
    ]);
    return hydrated;
  }

  public async findBySlug(slug: string): Promise<PostEntity | null> {
    const snapshot = await this.collection
      .where("slug", "==", slug)
      .limit(1)
      .get();

    if (snapshot.empty) return null;
    const doc = snapshot.docs[0];
    const [hydrated] = await this.hydratePostsWithLiveAuthors([
      this.hydratePost(doc.id, doc.data()),
    ]);
    return hydrated;
  }

  public async findByAuthorAndSlug(
    authorId: string,
    slug: string
  ): Promise<PostEntity | null> {
    const snapshot = await this.collection
      .where("authorId", "==", authorId)
      .get();

    const matchedDoc = snapshot.docs.find((doc) => doc.data().slug === slug);
    if (!matchedDoc) return null;

    const [hydrated] = await this.hydratePostsWithLiveAuthors([
      this.hydratePost(matchedDoc.id, matchedDoc.data()),
    ]);
    return hydrated;
  }

  public async findByIdOrSlug(idOrSlug: string): Promise<PostEntity | null> {
    const byId = await this.findById(idOrSlug);
    if (byId) return byId;
    return this.findBySlug(idOrSlug);
  }

  /**
   * Resolves a unique slug scoped to an author.
   * First post with a title gets `primeiro-post`; duplicates become `primeiro-post2`, `primeiro-post3`, etc.
   */
  public async resolveUniqueSlugForAuthor(
    authorId: string,
    baseSlug: string,
    excludePostId?: string
  ): Promise<SlugResolutionResult> {
    const snapshot = await this.collection
      .where("authorId", "==", authorId)
      .get();

    const authorSlugs = new Set<string>();
    let existingCount = 0;
    const escapedBase = baseSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const sameBaseRegex = new RegExp(`^${escapedBase}(\\d+)?$`);

    for (const doc of snapshot.docs) {
      if (excludePostId && doc.id === excludePostId) continue;
      const docSlug = String(doc.data().slug || "");
      if (!docSlug) continue;
      authorSlugs.add(docSlug);
      if (sameBaseRegex.test(docSlug)) {
        existingCount++;
      }
    }

    if (!authorSlugs.has(baseSlug)) {
      return {
        baseSlug,
        slug: baseSlug,
        hasConflict: false,
        existingCount,
        nextNumber: null,
      };
    }

    let suffix = 2;
    while (authorSlugs.has(`${baseSlug}${suffix}`)) {
      suffix++;
    }

    return {
      baseSlug,
      slug: `${baseSlug}${suffix}`,
      hasConflict: true,
      existingCount,
      nextNumber: suffix,
    };
  }

  public async create(post: PostEntity): Promise<PostEntity> {
    await this.collection.doc(post.id).set(post);
    return post;
  }

  public async update(id: string, updates: Partial<PostEntity>): Promise<PostEntity | null> {
    const docRef = this.collection.doc(id);
    const doc = await docRef.get();
    if (!doc.exists) return null;

    await docRef.update(updates);
    const refreshed = await docRef.get();
    const [hydrated] = await this.hydratePostsWithLiveAuthors([
      this.hydratePost(refreshed.id, refreshed.data() || {}),
    ]);
    return hydrated;
  }

  public async delete(id: string): Promise<boolean> {
    const docRef = this.collection.doc(id);
    const doc = await docRef.get();
    if (!doc.exists) return false;

    const [commentsSnap, likesSnap, viewsSnap] = await Promise.all([
      docRef.collection("comments").get(),
      docRef.collection("likes").get(),
      docRef.collection("views").get(),
    ]);

    const refsToDelete: FirebaseFirestore.DocumentReference[] = [
      ...commentsSnap.docs.map((d) => d.ref),
      ...likesSnap.docs.map((d) => d.ref),
      ...viewsSnap.docs.map((d) => d.ref),
      docRef,
    ];

    for (let i = 0; i < refsToDelete.length; i += 450) {
      const batch = firestoreDb.batch();
      refsToDelete.slice(i, i + 450).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    return true;
  }

  private async fetchCandidatePosts(options: {
    queryTokens?: string[];
    includeDrafts?: boolean;
    status?: PostStatus | "all";
  }): Promise<PostEntity[]> {
    const { queryTokens, includeDrafts, status } = options;

    if (queryTokens && queryTokens.length > 0) {
      const indexedSnap = await this.collection
        .where("searchTokens", "array-contains-any", queryTokens.slice(0, 30))
        .get();

      const indexedPosts = indexedSnap.docs.map((doc) =>
        this.hydratePost(doc.id, doc.data())
      );

      if (indexedPosts.length > 0) {
        return this.filterByVisibility(indexedPosts, includeDrafts, status);
      }
    }

    if (includeDrafts && (status === "all" || status === "draft" || status === "hidden")) {
      const snap =
        status === "draft" || status === "hidden" ?
          await this.collection.where("status", "==", status).get() :
          await this.collection.get();
      return snap.docs.map((doc) => this.hydratePost(doc.id, doc.data()));
    }

    const publishedSnap = await this.collection
      .where("status", "==", "published")
      .get();

    return publishedSnap.docs.map((doc) => this.hydratePost(doc.id, doc.data()));
  }

  private filterByVisibility(
    posts: PostEntity[],
    includeDrafts?: boolean,
    status?: PostStatus | "all"
  ): PostEntity[] {
    if (!includeDrafts) {
      return posts.filter((p) => p.status === "published");
    }
    if (status === "draft" || status === "hidden" || status === "published") {
      return posts.filter((p) => p.status === status);
    }
    return posts;
  }

  private getEffectiveTimestamp(post: PostEntity): number {
    const iso = post.publishedAt || post.createdAt;
    const ms = Date.parse(iso);
    return Number.isNaN(ms) ? 0 : ms;
  }

  private getLiveRelevance(post: PostEntity): number {
    return calculateRelevanceScore({
      likesCount: post.likesCount,
      commentsCount: post.commentsCount,
      viewsCount: post.viewsCount,
      featured: post.featured,
      publishedAt: post.publishedAt || post.createdAt,
    });
  }

  public async listPosts(options: ListPostsOptions): Promise<ListPostsResult> {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(50, Math.max(1, options.limit || 12));
    const trimmedQuery = (options.q || "").trim();
    const queryTokens = trimmedQuery ? buildQueryTokens(trimmedQuery) : [];

    const [allVisiblePosts, candidatePosts] = await Promise.all([
      this.fetchCandidatePosts({
        includeDrafts: options.includeDrafts,
        status: options.status,
      }),
      queryTokens.length > 0 ?
        this.fetchCandidatePosts({
          queryTokens,
          includeDrafts: options.includeDrafts,
          status: options.status,
        }) :
        Promise.resolve<PostEntity[] | null>(null),
    ]);

    const categorySet = new Set<string>();
    const tagSet = new Set<string>();
    for (const post of allVisiblePosts) {
      if (post.category) categorySet.add(post.category);
      for (const tag of post.tags) {
        if (tag) tagSet.add(tag);
      }
    }

    let pool = candidatePosts ?? allVisiblePosts;

    if (options.category && options.category.trim()) {
      const targetCat = normalizeText(options.category.trim());
      pool = pool.filter((p) => normalizeText(p.category) === targetCat);
    }

    if (options.tag && options.tag.trim()) {
      const targetTag = normalizeText(options.tag.trim());
      pool = pool.filter((p) =>
        p.tags.some((t) => normalizeText(t) === targetTag)
      );
    }

    let scored: ScoredPostItem[];

    if (trimmedQuery) {
      scored = pool
        .map((post) => {
          const searchScore = scorePostAgainstQuery(post, trimmedQuery);
          return {
            post,
            searchScore,
            matchSnippet: searchScore > 0 ? extractMatchSnippet(post, trimmedQuery) : undefined,
          };
        })
        .filter((entry) => (entry.searchScore || 0) > 0);
    } else {
      scored = pool.map((post) => ({ post }));
    }

    const effectiveSort: PostSortBy = options.sort || (trimmedQuery ? "relevant" : "recent");

    scored.sort((a, b) => {
      switch (effectiveSort) {
      case "relevant": {
        if (trimmedQuery) {
          const diff = (b.searchScore || 0) - (a.searchScore || 0);
          if (Math.abs(diff) > 0.001) return diff;
        }
        const relDiff = this.getLiveRelevance(b.post) - this.getLiveRelevance(a.post);
        if (Math.abs(relDiff) > 0.001) return relDiff;
        return this.getEffectiveTimestamp(b.post) - this.getEffectiveTimestamp(a.post);
      }
      case "popular": {
        const likesDiff = b.post.likesCount - a.post.likesCount;
        if (likesDiff !== 0) return likesDiff;
        return this.getEffectiveTimestamp(b.post) - this.getEffectiveTimestamp(a.post);
      }
      case "discussed": {
        const commentsDiff = b.post.commentsCount - a.post.commentsCount;
        if (commentsDiff !== 0) return commentsDiff;
        return this.getEffectiveTimestamp(b.post) - this.getEffectiveTimestamp(a.post);
      }
      case "oldest":
        return this.getEffectiveTimestamp(a.post) - this.getEffectiveTimestamp(b.post);
      case "recent":
      default:
        return this.getEffectiveTimestamp(b.post) - this.getEffectiveTimestamp(a.post);
      }
    });

    const total = scored.length;
    const offset = (page - 1) * limit;
    const pagedSlice = scored.slice(offset, offset + limit);

    // Hydrate only the returned page with live author photos/profiles
    const hydratedPosts = await this.hydratePostsWithLiveAuthors(
      pagedSlice.map((entry) => entry.post)
    );
    const pagedItems: ScoredPostItem[] = pagedSlice.map((entry, idx) => ({
      ...entry,
      post: hydratedPosts[idx],
    }));

    return {
      items: pagedItems,
      total,
      page,
      limit,
      hasMore: offset + pagedItems.length < total,
      categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b, "pt-BR")),
      tags: Array.from(tagSet).sort((a, b) => a.localeCompare(b, "pt-BR")),
    };
  }

  public async getRecommendations(params: {
    limit?: number;
    excludeId?: string;
    referencePost?: PostEntity;
  }): Promise<{ mostRelevant: PostEntity[]; mostRecent: PostEntity[] }> {
    const limit = Math.min(10, Math.max(1, params.limit || 4));
    const published = await this.fetchCandidatePosts({ includeDrafts: false });

    const candidates = params.excludeId ?
      published.filter((p) => p.id !== params.excludeId) :
      published;

    const rawRecent = [...candidates]
      .sort((a, b) => this.getEffectiveTimestamp(b) - this.getEffectiveTimestamp(a))
      .slice(0, limit);

    const rawRelevant = [...candidates]
      .sort((a, b) => {
        if (params.referencePost) {
          const simDiff =
            calculateRelatedScore(params.referencePost, b) -
            calculateRelatedScore(params.referencePost, a);
          if (Math.abs(simDiff) > 0.001) return simDiff;
        } else {
          const relDiff = this.getLiveRelevance(b) - this.getLiveRelevance(a);
          if (Math.abs(relDiff) > 0.001) return relDiff;
        }
        return this.getEffectiveTimestamp(b) - this.getEffectiveTimestamp(a);
      })
      .slice(0, limit);

    const [mostRelevant, mostRecent] = await Promise.all([
      this.hydratePostsWithLiveAuthors(rawRelevant),
      this.hydratePostsWithLiveAuthors(rawRecent),
    ]);

    return { mostRelevant, mostRecent };
  }

  public async getCreatorDashboard(): Promise<{
    posts: PostEntity[];
    summary: CreatorDashboardSummary;
  }> {
    const snap = await this.collection.get();
    const rawPosts = snap.docs
      .map((doc) => this.hydratePost(doc.id, doc.data()))
      .sort((a, b) => {
        const bTime = Date.parse(b.updatedAt || b.createdAt) || 0;
        const aTime = Date.parse(a.updatedAt || a.createdAt) || 0;
        return bTime - aTime;
      });

    const posts = await this.hydratePostsWithLiveAuthors(rawPosts);

    const summary: CreatorDashboardSummary = {
      totalPosts: posts.length,
      publishedCount: posts.filter((p) => p.status === "published").length,
      draftCount: posts.filter((p) => p.status === "draft").length,
      hiddenCount: posts.filter((p) => p.status === "hidden").length,
      totalViews: posts.reduce((acc, p) => acc + p.viewsCount, 0),
      totalLikes: posts.reduce((acc, p) => acc + p.likesCount, 0),
      totalComments: posts.reduce((acc, p) => acc + p.commentsCount, 0),
    };

    return { posts, summary };
  }

  public async getPostAnalytics(postId: string): Promise<PostAnalyticsResult | null> {
    const post = await this.findById(postId);
    if (!post) return null;

    const postRef = this.collection.doc(post.id);
    const [viewsSnap, likesSnap, commentsSnap] = await Promise.all([
      postRef.collection("views").get(),
      postRef.collection("likes").get(),
      postRef.collection("comments").orderBy("createdAt", "desc").get(),
    ]);

    // Collect all referenced user IDs and fetch their LIVE profile data in one batch
    const allUserIds: string[] = [];
    viewsSnap.docs.forEach((doc) => allUserIds.push(String(doc.data().userId || doc.id)));
    likesSnap.docs.forEach((doc) => allUserIds.push(String(doc.data().userId || doc.id)));
    commentsSnap.docs.forEach((doc) => {
      const data = doc.data();
      if (data.authorId) allUserIds.push(String(data.authorId));
    });

    const liveUsersMap = await userRepository.findByIds(allUserIds);

    const resolveLiveSnapshot = (
      userId: string,
      embedded?: Partial<PostAuthorSnapshot>
    ): PostAuthorSnapshot => {
      const liveUser = liveUsersMap.get(userId);
      if (liveUser) {
        return toUserSnapshot(liveUser);
      }
      if (embedded && embedded.firstName) {
        return {
          id: userId,
          firstName: embedded.firstName,
          lastName: embedded.lastName || "",
          photoUrl: embedded.photoUrl || "",
          occupation: embedded.occupation || "",
          company: embedded.company,
          role: resolveUserRole(userId),
        };
      }
      return {
        id: userId,
        firstName: "Leitor",
        lastName: "",
        photoUrl: "",
        occupation: "",
        role: resolveUserRole(userId),
      };
    };

    const viewers: PostViewerRecord[] = viewsSnap.docs.map((doc) => {
      const data = doc.data();
      const userId = String(data.userId || doc.id);
      return {
        userId,
        user: resolveLiveSnapshot(userId, data.user),
        viewCount: typeof data.viewCount === "number" ? data.viewCount : 1,
        firstViewedAt: String(data.firstViewedAt || data.lastViewedAt || ""),
        lastViewedAt: String(data.lastViewedAt || data.firstViewedAt || ""),
      };
    });
    viewers.sort((a, b) => Date.parse(b.lastViewedAt) - Date.parse(a.lastViewedAt));

    const likers: PostLikerRecord[] = likesSnap.docs.map((doc) => {
      const data = doc.data();
      const userId = String(data.userId || doc.id);
      return {
        userId,
        user: resolveLiveSnapshot(userId, data.user),
        createdAt: String(data.createdAt || ""),
      };
    });
    likers.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const comments: CommentEntity[] = commentsSnap.docs.map((doc) => {
      const raw = { ...doc.data(), id: doc.id } as CommentEntity;
      const liveSnapshot = resolveLiveSnapshot(raw.authorId, raw.author);
      return {
        ...raw,
        author: {
          id: liveSnapshot.id,
          firstName: liveSnapshot.firstName,
          lastName: liveSnapshot.lastName,
          photoUrl: liveSnapshot.photoUrl,
          occupation: liveSnapshot.occupation,
          company: liveSnapshot.company || raw.author?.company || "",
          role: liveSnapshot.role,
        },
      };
    });

    const loggedViewsTotal = viewers.reduce((acc, v) => acc + v.viewCount, 0);
    const anonymousViewsCount = Math.max(0, post.viewsCount - loggedViewsTotal);

    const timeline: PostActivityEvent[] = [
      ...viewers.map((v) => ({
        id: `view-${v.userId}`,
        type: "view" as const,
        timestamp: v.lastViewedAt,
        user: v.user,
        viewCount: v.viewCount,
      })),
      ...likers.map((l) => ({
        id: `like-${l.userId}`,
        type: "like" as const,
        timestamp: l.createdAt,
        user: l.user,
      })),
      ...comments.map((c) => ({
        id: `comment-${c.id}`,
        type: "comment" as const,
        timestamp: c.createdAt,
        user: {
          id: c.author.id,
          firstName: c.author.firstName,
          lastName: c.author.lastName,
          photoUrl: c.author.photoUrl,
          occupation: c.author.occupation,
          company: c.author.company,
          role: resolveUserRole(c.author.id),
        },
        detail: c.content,
        commentId: c.id,
      })),
    ].sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0));

    return {
      post,
      viewers,
      likers,
      comments,
      uniqueLoggedViewersCount: viewers.length,
      loggedViewsTotal,
      anonymousViewsCount,
      timeline,
    };
  }

  public async getLikedPostIds(postIds: string[], userId?: string): Promise<Set<string>> {
    const likedSet = new Set<string>();
    if (!userId || postIds.length === 0) return likedSet;

    const uniqueIds = Array.from(new Set(postIds));
    const likeRefs = uniqueIds.map((postId) =>
      this.collection.doc(postId).collection("likes").doc(userId)
    );

    const snapshots = await firestoreDb.getAll(...likeRefs);
    snapshots.forEach((snap, idx) => {
      if (snap.exists) {
        likedSet.add(uniqueIds[idx]);
      }
    });

    return likedSet;
  }

  public async toggleLike(
    postId: string,
    user: UserEntity
  ): Promise<{ liked: boolean; likesCount: number } | null> {
    const postRef = this.collection.doc(postId);
    const likeRef = postRef.collection("likes").doc(user.id);

    return firestoreDb.runTransaction(async (tx) => {
      const [postDoc, likeDoc] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);

      if (!postDoc.exists) return null;

      const post = this.hydratePost(postDoc.id, postDoc.data() || {});
      const alreadyLiked = likeDoc.exists;
      const nextLikesCount = alreadyLiked ?
        Math.max(0, post.likesCount - 1) :
        post.likesCount + 1;

      const nextRelevanceScore = calculateRelevanceScore({
        likesCount: nextLikesCount,
        commentsCount: post.commentsCount,
        viewsCount: post.viewsCount,
        featured: post.featured,
        publishedAt: post.publishedAt || post.createdAt,
      });

      if (alreadyLiked) {
        tx.delete(likeRef);
      } else {
        tx.set(likeRef, {
          userId: user.id,
          user: toUserSnapshot(user),
          createdAt: new Date().toISOString(),
        });
      }

      tx.update(postRef, {
        likesCount: nextLikesCount,
        relevanceScore: nextRelevanceScore,
      });

      return {
        liked: !alreadyLiked,
        likesCount: nextLikesCount,
      };
    });
  }

  public async incrementViews(
    postId: string,
    viewerUser?: UserEntity
  ): Promise<number | null> {
    const postRef = this.collection.doc(postId);
    const viewRef = viewerUser ? postRef.collection("views").doc(viewerUser.id) : null;

    return firestoreDb.runTransaction(async (tx) => {
      const [postDoc, viewDoc] = await Promise.all([
        tx.get(postRef),
        viewRef ? tx.get(viewRef) : Promise.resolve(null),
      ]);

      if (!postDoc.exists) return null;

      const post = this.hydratePost(postDoc.id, postDoc.data() || {});
      const nextViewsCount = post.viewsCount + 1;
      const nextRelevanceScore = calculateRelevanceScore({
        likesCount: post.likesCount,
        commentsCount: post.commentsCount,
        viewsCount: nextViewsCount,
        featured: post.featured,
        publishedAt: post.publishedAt || post.createdAt,
      });

      const now = new Date().toISOString();

      if (viewerUser && viewRef) {
        const existingData = viewDoc?.exists ? viewDoc.data() || {} : null;
        const prevCount = existingData && typeof existingData.viewCount === "number" ?
          existingData.viewCount :
          0;

        tx.set(viewRef, {
          userId: viewerUser.id,
          user: toUserSnapshot(viewerUser),
          viewCount: prevCount + 1,
          firstViewedAt: existingData?.firstViewedAt || now,
          lastViewedAt: now,
        });
      }

      tx.update(postRef, {
        viewsCount: nextViewsCount,
        relevanceScore: nextRelevanceScore,
      });

      return nextViewsCount;
    });
  }
}

export const postRepository = new PostRepository();
