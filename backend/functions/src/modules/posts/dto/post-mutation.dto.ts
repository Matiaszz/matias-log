import { PostStatus } from "../domain/post.entity";

export interface CreatePostDto {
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

export interface UpdatePostDto {
  title?: string;
  subtitle?: string;
  excerpt?: string;
  content?: string;
  coverImageUrl?: string;
  bannerImageUrl?: string;
  category?: string;
  tags?: string[];
  status?: PostStatus;
  featured?: boolean;
}
