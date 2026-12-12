import { setGlobalOptions } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import express from "express";
import cors from "cors";
import { sendSuccess } from "./shared/infrastructure/utils/apiResponse";
import {
  authMiddleware,
  optionalAuthMiddleware,
  requireCreator,
  requireRegisteredUser,
} from "./shared/infrastructure/middlewares/auth.middleware";
import { userController } from "./modules/users/presentation/user.controller";
import { postController } from "./modules/posts/presentation/post.controller";
import { commentController } from "./modules/posts/presentation/comment.controller";

export * from "./shared/infrastructure/types/api.types";
export * from "./shared/infrastructure/utils/apiResponse";
export * from "./modules/users/domain/occupation.enum";
export * from "./modules/users/domain/user-role.enum";

setGlobalOptions({ maxInstances: 10 });

const app = express();

const allowedOrigins = [
  "https://log.allanmatias.com",
  "https://www.log.allanmatias.com",
  "https://matias-log.vercel.app",
  "https://allanmatias.com",
  "https://www.allanmatias.com",
  "https://allanmatias.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3001",
];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));

app.use(express.json({ limit: "15mb" }));

app.get("/", (_req, res) => {
  sendSuccess(res, { message: "Matias.log API Running" });
});

// User & Auth Routes
app.post("/users/google-login", (req, res) =>
  userController.googleLogin(req, res),
);
app.get("/users/me", authMiddleware, (req, res) =>
  userController.getMe(req, res),
);
app.patch("/users/me", authMiddleware, (req, res) =>
  userController.updateProfile(req, res),
);
app.get("/users/:userId/public", (req, res) =>
  userController.getPublicProfile(req, res),
);

// Blog Posts Routes (Public read + optional auth for likes & creator visibility)
app.get("/posts", optionalAuthMiddleware, (req, res) =>
  postController.listPosts(req, res),
);
app.get("/posts/recommendations", optionalAuthMiddleware, (req, res) =>
  postController.getRecommendations(req, res),
);

// Creator-only Dashboard, Analytics, Media Upload & Post Management
app.get(
  "/posts/creator/dashboard",
  authMiddleware,
  requireCreator,
  (req, res) => postController.getCreatorDashboard(req, res),
);
app.get("/posts/check-slug", authMiddleware, requireCreator, (req, res) =>
  postController.checkSlug(req, res),
);
app.post("/posts/upload-image", authMiddleware, requireCreator, (req, res) =>
  postController.uploadImage(req, res),
);
app.post("/posts/upload-cover", authMiddleware, requireCreator, (req, res) =>
  postController.uploadImage(req, res),
);
app.post("/posts", authMiddleware, requireCreator, (req, res) =>
  postController.createPost(req, res),
);
app.get("/posts/:id/analytics", authMiddleware, requireCreator, (req, res) =>
  postController.getPostAnalytics(req, res),
);
app.patch("/posts/:id/status", authMiddleware, requireCreator, (req, res) =>
  postController.setPostStatus(req, res),
);
app.patch("/posts/:id", authMiddleware, requireCreator, (req, res) =>
  postController.updatePost(req, res),
);
app.delete("/posts/:id", authMiddleware, requireCreator, (req, res) =>
  postController.deletePost(req, res),
);

// Individual Post & Interactions (canonical authorId + slug routes & legacy idOrSlug routes)
app.get(
  "/posts/by-author/:authorId/:slug/recommendations",
  optionalAuthMiddleware,
  (req, res) => postController.getPostRecommendationsByAuthorAndSlug(req, res),
);
app.get(
  "/posts/by-author/:authorId/:slug",
  optionalAuthMiddleware,
  (req, res) => postController.getPostByAuthorAndSlug(req, res),
);
app.get(
  "/posts/:idOrSlug/recommendations",
  optionalAuthMiddleware,
  (req, res) => postController.getPostRecommendations(req, res),
);
app.post(
  "/posts/:idOrSlug/like",
  authMiddleware,
  requireRegisteredUser,
  (req, res) => postController.toggleLike(req, res),
);
app.post("/posts/:idOrSlug/view", optionalAuthMiddleware, (req, res) =>
  postController.recordView(req, res),
);
app.get("/posts/:idOrSlug/comments", optionalAuthMiddleware, (req, res) =>
  commentController.listComments(req, res),
);
app.post(
  "/posts/:idOrSlug/comments",
  authMiddleware,
  requireRegisteredUser,
  (req, res) => commentController.createComment(req, res),
);
app.delete(
  "/posts/:idOrSlug/comments/:commentId",
  authMiddleware,
  requireRegisteredUser,
  (req, res) => commentController.deleteComment(req, res),
);
app.get("/posts/:idOrSlug", optionalAuthMiddleware, (req, res) =>
  postController.getPost(req, res),
);

export const api = onRequest(
  { invoker: "public", cors: allowedOrigins },
  app,
);
