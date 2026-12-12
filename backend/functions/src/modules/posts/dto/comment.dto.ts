import { CommentAuthorSnapshot, CommentEntity } from "../domain/comment.entity";

export interface CreateCommentDto {
  content: string;
}

export interface CommentResponseDto {
  id: string;
  postId: string;
  author: CommentAuthorSnapshot;
  content: string;
  createdAt: string;
  updatedAt: string;
  canDelete: boolean;
}

export function toCommentResponseDto(
  comment: CommentEntity,
  viewer?: { userId?: string; isCreator?: boolean }
): CommentResponseDto {
  const canDelete = Boolean(
    viewer?.isCreator || (viewer?.userId && viewer.userId === comment.authorId)
  );

  return {
    id: comment.id,
    postId: comment.postId,
    author: comment.author,
    content: comment.content,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    canDelete,
  };
}
