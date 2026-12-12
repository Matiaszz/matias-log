export function getPostPath(post: {
  slug: string;
  authorId?: string;
  author?: { id?: string };
}): string {
  const authorId = post.author?.id || post.authorId;
  if (authorId) {
    return `/post/${encodeURIComponent(authorId)}/${encodeURIComponent(post.slug)}`;
  }
  return `/post/${encodeURIComponent(post.slug)}`;
}
