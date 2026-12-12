import { Response } from "express";
import { randomUUID } from "crypto";
import { sendError, sendSuccess } from "../../../shared/infrastructure/utils/apiResponse";
import { ErrorCode } from "../../../shared/infrastructure/types/api.types";
import { AuthenticatedRequest } from "../../../shared/infrastructure/middlewares/auth.middleware";
import { isCreatorUser, resolveUserRole } from "../../users/domain/user-role.enum";
import { CommentEntity } from "../domain/comment.entity";
import { CreateCommentDto, toCommentResponseDto } from "../dto/comment.dto";
import { postRepository } from "../repositories/post.repository";
import { commentRepository } from "../repositories/comment.repository";

export class CommentController {
  /**
   * List comments on a post.
   * Endpoint: GET /posts/:idOrSlug/comments
   */
  public async listComments(req: AuthenticatedRequest, res: Response): Promise<void> {
    const idOrSlug = String(req.params.idOrSlug || "").trim();
    const post = await postRepository.findByIdOrSlug(idOrSlug);
    const viewerIsCreator = isCreatorUser(req.currentUser?.id);

    if (!post || (post.status !== "published" && !viewerIsCreator)) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const comments = await commentRepository.listByPostId(post.id);
    const viewer = {
      userId: req.currentUser?.id,
      isCreator: viewerIsCreator,
    };

    sendSuccess(res, {
      items: comments.map((comment) => toCommentResponseDto(comment, viewer)),
      total: comments.length,
    });
  }

  /**
   * Create a comment on a published post (MEMBER or CREATOR).
   * Endpoint: POST /posts/:idOrSlug/comments
   */
  public async createComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    const user = req.currentUser;
    if (!user) {
      sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
        message: "Faça login para comentar neste artigo.",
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

    const { content } = req.body as CreateCommentDto;
    const trimmed = (content || "").trim();

    if (trimmed.length < 2) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "Escreva um comentário antes de enviar.",
      });
      return;
    }

    if (trimmed.length > 2000) {
      sendError(res, ErrorCode.BAD_REQUEST, req.path, {
        message: "O comentário pode ter no máximo 2.000 caracteres.",
      });
      return;
    }

    const now = new Date().toISOString();
    const newComment: CommentEntity = {
      id: randomUUID(),
      postId: post.id,
      authorId: user.id,
      author: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        photoUrl: user.photoUrl,
        occupation: user.occupation,
        company: user.company,
        role: resolveUserRole(user.id),
      },
      content: trimmed,
      createdAt: now,
      updatedAt: now,
    };

    const result = await commentRepository.create(post.id, newComment);
    if (!result) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    sendSuccess(
      res,
      {
        comment: toCommentResponseDto(result.comment, {
          userId: user.id,
          isCreator: isCreatorUser(user.id),
        }),
        commentsCount: result.commentsCount,
      },
      201
    );
  }

  /**
   * Delete a comment (owner or CREATOR).
   * Endpoint: DELETE /posts/:idOrSlug/comments/:commentId
   */
  public async deleteComment(req: AuthenticatedRequest, res: Response): Promise<void> {
    const user = req.currentUser;
    if (!user) {
      sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
        message: "Faça login para continuar.",
      });
      return;
    }

    const idOrSlug = String(req.params.idOrSlug || "").trim();
    const commentId = String(req.params.commentId || "").trim();

    const post = await postRepository.findByIdOrSlug(idOrSlug);
    if (!post) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Artigo não encontrado.",
      });
      return;
    }

    const existingComment = await commentRepository.findById(post.id, commentId);
    if (!existingComment) {
      sendError(res, ErrorCode.NOT_FOUND, req.path, {
        message: "Comentário não encontrado.",
      });
      return;
    }

    const canDelete =
      isCreatorUser(user.id) || existingComment.authorId === user.id;

    if (!canDelete) {
      sendError(res, ErrorCode.FORBIDDEN, req.path, {
        message: "Você só pode excluir seus próprios comentários.",
      });
      return;
    }

    const result = await commentRepository.delete(post.id, commentId);
    sendSuccess(res, {
      deleted: true,
      commentId,
      commentsCount: result?.commentsCount ?? Math.max(0, post.commentsCount - 1),
    });
  }
}

export const commentController = new CommentController();
