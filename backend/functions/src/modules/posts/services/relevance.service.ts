import { PostEntity } from "../domain/post.entity";
import { normalizeText, stripMarkdown } from "./search-index.service";

/**
 * Generates an editorial URL slug from a post title.
 */
export function generateSlug(title: string): string {
  const base = normalizeText(title)
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 72);

  return base || `artigo-${Date.now()}`;
}

/**
 * Estimates reading time in minutes (minimum 1 minute) at ~210 WPM.
 */
export function calculateReadingTime(markdownContent: string): number {
  const plain = stripMarkdown(markdownContent);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(1, Math.ceil(words / 210));
}

/**
 * Generates a clean plain-text excerpt when none is explicitly provided.
 */
export function buildExcerpt(content: string, subtitle?: string, customExcerpt?: string): string {
  if (customExcerpt && customExcerpt.trim().length > 0) {
    return customExcerpt.trim().slice(0, 260);
  }
  if (subtitle && subtitle.trim().length >= 36) {
    return subtitle.trim().slice(0, 260);
  }

  const plain = stripMarkdown(content);
  if (plain.length <= 210) return plain;

  const sliced = plain.slice(0, 210);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 120 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

/**
 * Calculates a time-decayed engagement relevance score for recommendations & sorting.
 * Higher likes, comments, views, and featured status boost the score while
 * gentle time decay keeps fresher strong articles competitive.
 */
export function calculateRelevanceScore(params: {
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  featured: boolean;
  publishedAt: string | null;
}): number {
  const likes = Math.max(0, params.likesCount || 0);
  const comments = Math.max(0, params.commentsCount || 0);
  const views = Math.max(0, params.viewsCount || 0);
  const featuredBonus = params.featured ? 12 : 0;

  const engagement = likes * 3.5 + comments * 5.0 + views * 0.15 + featuredBonus;

  const publishedMs = params.publishedAt ? Date.parse(params.publishedAt) : Date.now();
  const ageDays = Math.max(0, (Date.now() - publishedMs) / (1000 * 60 * 60 * 24));

  // Gentle gravity so evergreen popular posts remain relevant while newer active posts rise
  const decay = Math.pow(ageDays / 14 + 1.5, 1.15);
  const rawScore = ((engagement + 4) / decay) * 10;

  return Number(rawScore.toFixed(4));
}

/**
 * Calculates contextual relatedness between a reference post and a candidate post,
 * combining content similarity (category, tags, title/body keywords) and relevanceScore.
 */
export function calculateRelatedScore(source: PostEntity, candidate: PostEntity): number {
  let similarity = 0;

  // Same category
  if (normalizeText(source.category) === normalizeText(candidate.category)) {
    similarity += 26;
  }

  // Shared tags (Jaccard + overlap weight)
  const sourceTags = new Set(source.tags.map((t) => normalizeText(t)));
  const candidateTags = new Set(candidate.tags.map((t) => normalizeText(t)));

  let sharedTags = 0;
  for (const tag of candidateTags) {
    if (sourceTags.has(tag)) sharedTags++;
  }

  if (sharedTags > 0) {
    const unionSize = new Set([...sourceTags, ...candidateTags]).size || 1;
    similarity += sharedTags * 14 + (sharedTags / unionSize) * 20;
  }

  // Shared indexed title/excerpt keywords
  const sourceKeywords = new Set([
    ...(source.searchIndex?.titleTokens || []),
    ...(source.searchIndex?.excerptTokens || []),
  ]);
  const candidateKeywords = new Set([
    ...(candidate.searchIndex?.titleTokens || []),
    ...(candidate.searchIndex?.excerptTokens || []),
  ]);

  let sharedKeywords = 0;
  for (const kw of candidateKeywords) {
    if (sourceKeywords.has(kw)) sharedKeywords++;
  }

  similarity += Math.min(24, sharedKeywords * 4);

  // Blend content similarity with baseline editorial relevance
  const relevanceWeight = Math.min(25, (candidate.relevanceScore || 0) * 0.35);
  return Number((similarity + relevanceWeight).toFixed(4));
}
