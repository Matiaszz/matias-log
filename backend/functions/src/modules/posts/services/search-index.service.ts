import { PostEntity, PostSearchIndex } from "../domain/post.entity";

const STOP_WORDS = new Set([
  // Portuguese common stopwords
  "a", "as", "o", "os", "um", "uma", "uns", "umas", "de", "da", "do", "das", "dos",
  "em", "no", "na", "nos", "nas", "por", "para", "com", "sem", "sob", "sobre",
  "entre", "ate", "apos", "ante", "contra", "desde", "que", "quem", "qual", "quais",
  "como", "onde", "quando", "porque", "porquanto", "mas", "porem", "todavia", "contudo",
  "ou", "nem", "se", "caso", "como", "mais", "menos", "muito", "muita", "muitos", "muitas",
  "pouco", "pouca", "muito", "ja", "ainda", "tambem", "so", "somente", "apenas",
  "esse", "essa", "esses", "essas", "este", "esta", "estes", "estas", "isso", "isto",
  "aquele", "aquela", "aquilo", "meu", "minha", "seu", "sua", "nosso", "nossa",
  "ele", "ela", "eles", "elas", "nos", "vos", "voce", "voces", "eu", "tu",
  "ser", "estar", "ter", "haver", "fazer", "foi", "era", "sao", "sendo", "sido",
  "tem", "tinha", "for", "seja", "nao", "sim", "ao", "aos", "pelo", "pela", "pelos", "pelas",
  "num", "numa", "dum", "duma", "daqui", "dali", "aqui", "ali", "la",
  // English common stopwords
  "the", "and", "for", "with", "from", "that", "this", "these", "those", "into",
  "onto", "upon", "about", "above", "below", "under", "over", "then", "than",
  "when", "where", "which", "while", "what", "who", "whom", "whose", "why", "how",
  "are", "was", "were", "been", "being", "have", "has", "had", "does", "did",
  "not", "but", "can", "could", "will", "would", "should", "may", "might", "must",
  "your", "our", "their", "its", "his", "her", "you", "they", "them", "she", "him",
]);

const SHORT_TECH_TERMS = new Set([
  "ai", "bi", "cd", "ci", "db", "fp", "go", "io", "ip", "js", "ml", "oo", "os", "pr", "qa", "ts", "ui", "ux",
]);

const MAX_SEARCH_TOKENS = 420;
const MAX_BODY_TERMS_MAP = 220;

/**
 * Normalizes text for accent-insensitive, case-insensitive full-text indexing.
 */
export function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Strips Markdown syntax for clean plain-text indexing and snippets.
 */
export function stripMarkdown(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z0-9_-]*\n?/g, " ").replace(/```/g, " "))
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]{1,3}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Tokenizes normalized text into searchable terms.
 */
export function tokenizeText(input: string, keepStopWords = false): string[] {
  const normalized = normalizeText(input);
  const rawTokens = normalized
    .replace(/[^a-z0-9+#.-]+/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ""))
    .filter(Boolean);

  const tokens: string[] = [];

  for (const token of rawTokens) {
    if (token.length < 2) continue;
    if (token.length === 2 && !SHORT_TECH_TERMS.has(token) && !/^\d+$/.test(token)) continue;
    if (!keepStopWords && STOP_WORDS.has(token)) continue;

    tokens.push(token);

    // Also split compound technical terms like "spring-boot" or "next.js"
    if (token.includes("-") || token.includes(".")) {
      const subParts = token.split(/[.-]+/).filter((part) => {
        if (part.length < 2) return false;
        if (part.length === 2 && !SHORT_TECH_TERMS.has(part)) return false;
        return keepStopWords || !STOP_WORDS.has(part);
      });
      for (const part of subParts) {
        if (part !== token) {
          tokens.push(part);
        }
      }
    }
  }

  return tokens;
}

/**
 * Generates edge n-gram prefixes (min length 2, max 12) for fast prefix lookup in Firestore.
 */
function generatePrefixes(token: string, minLen = 2, maxLen = 12): string[] {
  const prefixes: string[] = [];
  const limit = Math.min(token.length, maxLen);
  for (let len = minLen; len <= limit; len++) {
    prefixes.push(token.slice(0, len));
  }
  return prefixes;
}

/**
 * Builds both the Firestore-indexed `searchTokens` array (for `array-contains-any`)
 * and the weighted `searchIndex` structure (for field-boosted BM25/TF ranking).
 */
export function buildPostSearchData(input: {
  title: string;
  subtitle: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
}): { searchTokens: string[]; searchIndex: PostSearchIndex } {
  const titleTokens = Array.from(new Set(tokenizeText(input.title)));
  const excerptTokens = Array.from(
    new Set(tokenizeText(`${input.subtitle} ${input.excerpt}`))
  );
  const categoryTokens = Array.from(new Set(tokenizeText(input.category)));
  const tagTokens = Array.from(
    new Set(input.tags.flatMap((tag) => tokenizeText(tag)))
  );

  const plainBody = stripMarkdown(input.content);
  const bodyAllTokens = tokenizeText(plainBody);

  const bodyFreqMap: Record<string, number> = {};
  for (const token of bodyAllTokens) {
    bodyFreqMap[token] = (bodyFreqMap[token] || 0) + 1;
  }

  // Keep the most informative body terms sorted by frequency
  const sortedBodyTerms = Object.entries(bodyFreqMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_BODY_TERMS_MAP);

  const bodyTermFreq: Record<string, number> = {};
  for (const [term, freq] of sortedBodyTerms) {
    bodyTermFreq[term] = freq;
  }

  const tokenSet = new Set<string>();

  const addWithPrefixes = (terms: string[], minPrefix: number, maxPrefix: number) => {
    for (const term of terms) {
      if (tokenSet.size >= MAX_SEARCH_TOKENS) break;
      tokenSet.add(term);
      for (const prefix of generatePrefixes(term, minPrefix, maxPrefix)) {
        if (tokenSet.size >= MAX_SEARCH_TOKENS) break;
        tokenSet.add(prefix);
      }
    }
  };

  // High-priority fields get full prefixes
  addWithPrefixes(titleTokens, 2, 12);
  addWithPrefixes(tagTokens, 2, 12);
  addWithPrefixes(categoryTokens, 2, 12);
  addWithPrefixes(excerptTokens, 3, 10);

  // Body keywords: add full tokens + 3..8 prefixes for top 45 terms
  for (let i = 0; i < sortedBodyTerms.length; i++) {
    if (tokenSet.size >= MAX_SEARCH_TOKENS) break;
    const [term] = sortedBodyTerms[i];
    tokenSet.add(term);
    if (i < 45) {
      for (const prefix of generatePrefixes(term, 3, 8)) {
        if (tokenSet.size >= MAX_SEARCH_TOKENS) break;
        tokenSet.add(prefix);
      }
    }
  }

  return {
    searchTokens: Array.from(tokenSet),
    searchIndex: {
      titleTokens,
      excerptTokens,
      tagTokens,
      categoryTokens,
      bodyTermFreq,
      totalBodyTerms: bodyAllTokens.length,
    },
  };
}

/**
 * Extracts normalized query tokens for Firestore `array-contains-any` lookup (max 30 values).
 */
export function buildQueryTokens(rawQuery: string): string[] {
  const primary = tokenizeText(rawQuery, false);
  const tokens = primary.length > 0 ? primary : tokenizeText(rawQuery, true);
  return Array.from(new Set(tokens)).slice(0, 30);
}

/**
 * Simple edit-distance check <= 1 for typo-tolerant fallback matching.
 */
function isWithinEditDistanceOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length < 4 || b.length < 4) return false;

  let i = 0;
  let j = 0;
  let edits = 0;

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (a.length > b.length) {
        i++;
      } else if (b.length > a.length) {
        j++;
      } else {
        i++;
        j++;
      }
    }
  }

  if (i < a.length || j < b.length) {
    edits++;
  }

  return edits <= 1;
}

/**
 * Computes weighted Full-Text Search relevance score for a candidate post.
 */
export function scorePostAgainstQuery(post: PostEntity, rawQuery: string): number {
  const normalizedQuery = normalizeText(rawQuery).trim();
  if (!normalizedQuery) return 0;

  const queryTerms = buildQueryTokens(rawQuery);
  if (queryTerms.length === 0) return 0;

  const index: PostSearchIndex = post.searchIndex || buildPostSearchData(post).searchIndex;

  let score = 0;
  let matchedQueryTerms = 0;

  const normalizedTitle = normalizeText(post.title);
  const normalizedSubtitle = normalizeText(`${post.subtitle} ${post.excerpt}`);

  // Exact phrase bonus
  if (normalizedQuery.length >= 3) {
    if (normalizedTitle.includes(normalizedQuery)) {
      score += 55;
    } else if (normalizedSubtitle.includes(normalizedQuery)) {
      score += 24;
    }
  }

  for (const term of queryTerms) {
    let termScore = 0;

    // 1. Title matches (highest weight)
    if (index.titleTokens.includes(term)) {
      termScore += 22;
    } else if (index.titleTokens.some((t) => t.startsWith(term))) {
      termScore += 13;
    } else if (index.titleTokens.some((t) => isWithinEditDistanceOne(t, term))) {
      termScore += 7;
    }

    // 2. Tags & Category matches
    if (index.tagTokens.includes(term) || index.categoryTokens.includes(term)) {
      termScore += 16;
    } else if (
      index.tagTokens.some((t) => t.startsWith(term)) ||
      index.categoryTokens.some((t) => t.startsWith(term))
    ) {
      termScore += 9;
    }

    // 3. Subtitle / Excerpt matches
    if (index.excerptTokens.includes(term)) {
      termScore += 11;
    } else if (index.excerptTokens.some((t) => t.startsWith(term))) {
      termScore += 6;
    }

    // 4. Body TF-BM25 saturation score
    const exactBodyFreq = index.bodyTermFreq[term] || 0;
    if (exactBodyFreq > 0) {
      const k1 = 1.4;
      const tfSaturation = (exactBodyFreq * (k1 + 1)) / (exactBodyFreq + k1);
      termScore += tfSaturation * 5.5;
    } else {
      const prefixBodyEntry = Object.entries(index.bodyTermFreq).find(([t]) =>
        t.startsWith(term)
      );
      if (prefixBodyEntry) {
        termScore += Math.min(6, prefixBodyEntry[1] * 2);
      } else if (
        termScore === 0 &&
        Object.keys(index.bodyTermFreq).some((t) => isWithinEditDistanceOne(t, term))
      ) {
        termScore += 3;
      }
    }

    if (termScore > 0) {
      matchedQueryTerms++;
      score += termScore;
    }
  }

  if (score === 0) return 0;

  // Query coverage bonus: reward matching all query terms
  const coverage = matchedQueryTerms / queryTerms.length;
  score += coverage * 18;

  // Gentle editorial relevance tie-breaker
  score += Math.min(8, (post.relevanceScore || 0) * 0.08);

  return Number(score.toFixed(4));
}

/**
 * Builds a clean contextual snippet centered on the first matched search term.
 */
export function extractMatchSnippet(post: PostEntity, rawQuery: string): string | undefined {
  const queryTerms = buildQueryTokens(rawQuery);
  if (queryTerms.length === 0) return undefined;

  const plainBody = stripMarkdown(post.content);
  const normalizedBody = normalizeText(plainBody);

  let matchIndex = -1;
  for (const term of queryTerms) {
    const idx = normalizedBody.indexOf(term);
    if (idx !== -1 && (matchIndex === -1 || idx < matchIndex)) {
      matchIndex = idx;
    }
  }

  if (matchIndex === -1) {
    return post.excerpt || undefined;
  }

  const start = Math.max(0, matchIndex - 65);
  const end = Math.min(plainBody.length, matchIndex + 155);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < plainBody.length ? "…" : "";

  return `${prefix}${plainBody.slice(start, end).trim()}${suffix}`;
}
