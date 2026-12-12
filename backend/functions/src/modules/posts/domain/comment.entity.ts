import { UserRole } from "../../users/domain/user-role.enum";

export interface CommentAuthorSnapshot {
  id: string;
  firstName: string;
  lastName: string;
  photoUrl: string;
  occupation: string;
  company: string;
  role: UserRole;
}

export interface CommentEntity {
  id: string;
  postId: string;
  authorId: string;
  author: CommentAuthorSnapshot;
  content: string;
  createdAt: string;
  updatedAt: string;
}
