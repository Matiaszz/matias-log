import { firestoreDb } from "../../../shared/infrastructure/firebaseAdmin";
import { CommentEntity } from "../domain/comment.entity";
import { calculateRelevanceScore } from "../services/relevance.service";

export class CommentRepository {
  private postsCollection = firestoreDb.collection("posts");

  public async listByPostId(postId: string): Promise<CommentEntity[]> {
    const snapshot = await this.postsCollection
      .doc(postId)
      .collection("comments")
      .orderBy("createdAt", "asc")
      .get();

    return snapshot.docs.map((doc) => ({
      ...doc.data(),
      id: doc.id,
    })) as CommentEntity[];
  }

  public async findById(postId: string, commentId: string): Promise<CommentEntity | null> {
    const doc = await this.postsCollection
      .doc(postId)
      .collection("comments")
      .doc(commentId)
      .get();

    if (!doc.exists) return null;

    return {
      ...doc.data(),
      id: doc.id,
    } as CommentEntity;
  }

  public async create(postId: string, comment: CommentEntity): Promise<{
    comment: CommentEntity;
    commentsCount: number;
  } | null> {
    const postRef = this.postsCollection.doc(postId);
    const commentRef = postRef.collection("comments").doc(comment.id);

    return firestoreDb.runTransaction(async (tx) => {
      const postDoc = await tx.get(postRef);
      if (!postDoc.exists) return null;

      const data = postDoc.data() || {};
      const nextCommentsCount = (typeof data.commentsCount === "number" ? data.commentsCount : 0) + 1;
      const nextRelevanceScore = calculateRelevanceScore({
        likesCount: typeof data.likesCount === "number" ? data.likesCount : 0,
        commentsCount: nextCommentsCount,
        viewsCount: typeof data.viewsCount === "number" ? data.viewsCount : 0,
        featured: Boolean(data.featured),
        publishedAt: data.publishedAt || data.createdAt || null,
      });

      tx.set(commentRef, comment);
      tx.update(postRef, {
        commentsCount: nextCommentsCount,
        relevanceScore: nextRelevanceScore,
      });

      return {
        comment,
        commentsCount: nextCommentsCount,
      };
    });
  }

  public async delete(postId: string, commentId: string): Promise<{
    commentsCount: number;
  } | null> {
    const postRef = this.postsCollection.doc(postId);
    const commentRef = postRef.collection("comments").doc(commentId);

    return firestoreDb.runTransaction(async (tx) => {
      const [postDoc, commentDoc] = await Promise.all([
        tx.get(postRef),
        tx.get(commentRef),
      ]);

      if (!postDoc.exists || !commentDoc.exists) return null;

      const data = postDoc.data() || {};
      const nextCommentsCount = Math.max(
        0,
        (typeof data.commentsCount === "number" ? data.commentsCount : 0) - 1
      );
      const nextRelevanceScore = calculateRelevanceScore({
        likesCount: typeof data.likesCount === "number" ? data.likesCount : 0,
        commentsCount: nextCommentsCount,
        viewsCount: typeof data.viewsCount === "number" ? data.viewsCount : 0,
        featured: Boolean(data.featured),
        publishedAt: data.publishedAt || data.createdAt || null,
      });

      tx.delete(commentRef);
      tx.update(postRef, {
        commentsCount: nextCommentsCount,
        relevanceScore: nextRelevanceScore,
      });

      return { commentsCount: nextCommentsCount };
    });
  }
}

export const commentRepository = new CommentRepository();
