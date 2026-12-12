import { Request, Response, NextFunction } from "express";
import { firebaseAdminAuth } from "../firebaseAdmin";
import { sendError } from "../utils/apiResponse";
import { ErrorCode } from "../types/api.types";
import { UserEntity } from "../../../modules/users/domain/user.entity";
import { isCreatorUser } from "../../../modules/users/domain/user-role.enum";
import { userRepository } from "../../../modules/users/repositories/user.repository";

export interface AuthenticatedRequest extends Request {
  firebaseUid?: string;
  userEmail?: string;
  currentUser?: UserEntity;
}

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
      message: "Faça login para continuar.",
    });
    return;
  }

  const idToken = authHeader.split("Bearer ")[1]?.trim();

  if (!idToken) {
    sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
      message: "Sessão ausente. Faça login novamente.",
    });
    return;
  }

  try {
    const decodedToken = await firebaseAdminAuth.verifyIdToken(idToken);
    req.firebaseUid = decodedToken.uid;
    req.userEmail = decodedToken.email;
    next();
  } catch {
    sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
      message: "Sessão inválida ou expirada.",
    });
  }
}

/**
 * Attaches firebaseUid and currentUser if a valid Bearer token is provided.
 * Never rejects unauthenticated visitors — designed for public blog endpoints
 * that personalize likedByMe or creator draft visibility when signed in.
 */
export async function optionalAuthMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next();
    return;
  }

  const idToken = authHeader.split("Bearer ")[1]?.trim();
  if (!idToken) {
    next();
    return;
  }

  try {
    const decodedToken = await firebaseAdminAuth.verifyIdToken(idToken);
    req.firebaseUid = decodedToken.uid;
    req.userEmail = decodedToken.email;
    const user = await userRepository.findByFirebaseUid(decodedToken.uid);
    if (user) {
      req.currentUser = user;
    }
  } catch {
    // Ignore invalid/expired token on public read routes
  }

  next();
}

/**
 * Ensures the authenticated user has completed registration in Firestore.
 */
export async function requireRegisteredUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.firebaseUid) {
    sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
      message: "Faça login para continuar.",
    });
    return;
  }

  const user = req.currentUser || await userRepository.findByFirebaseUid(req.firebaseUid);

  if (!user) {
    sendError(res, ErrorCode.FORBIDDEN, req.path, {
      message: "Complete seu cadastro antes de interagir com os artigos.",
    });
    return;
  }

  req.currentUser = user;
  next();
}

/**
 * Strictly restricts access to the designated CREATOR account.
 */
export async function requireCreator(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.firebaseUid) {
    sendError(res, ErrorCode.UNAUTHORIZED, req.path, {
      message: "Faça login para continuar.",
    });
    return;
  }

  const user = req.currentUser || await userRepository.findByFirebaseUid(req.firebaseUid);

  if (!user || !isCreatorUser(user.id)) {
    sendError(res, ErrorCode.FORBIDDEN, req.path, {
      message: "Apenas o autor do blog pode realizar esta ação.",
    });
    return;
  }

  req.currentUser = user;
  next();
}
