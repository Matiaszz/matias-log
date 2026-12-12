"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

interface MarkdownContentProps {
  content: string;
}

function isSafeUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="my-7 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] overflow-hidden">
      <div className="px-4 py-2 border-b border-white/[0.06] bg-[#060608] flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-400">
          {language || "código"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400">Copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 sm:p-5 overflow-x-auto text-[13px] leading-relaxed font-mono text-neutral-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Safely renders inline Markdown (code, links, bold, italic, strikethrough) as React nodes.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(`[^`]+`|\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*]+)\*|_([^_]+)_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const full = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (full.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="font-mono text-[0.87em] px-1.5 py-0.5 rounded-[2px] bg-[#0c0c0f] border border-[#1c1c1f] text-neutral-100"
        >
          {full.slice(1, -1)}
        </code>
      );
    } else if (full.startsWith("[")) {
      const label = match[2];
      const href = match[3];
      if (isSafeUrl(href)) {
        nodes.push(
          <a
            key={key}
            href={href.trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-white underline decoration-[#9F1239] underline-offset-4 hover:text-[#E11D48] transition-colors"
          >
            {label}
          </a>
        );
      } else {
        nodes.push(label);
      }
    } else if (full.startsWith("**") || full.startsWith("__")) {
      const strongText = match[4] || match[5];
      nodes.push(
        <strong key={key} className="font-semibold text-white">
          {strongText}
        </strong>
      );
    } else if (full.startsWith("~~")) {
      nodes.push(
        <del key={key} className="text-neutral-500 line-through">
          {match[6]}
        </del>
      );
    } else {
      const emText = match[7] || match[8];
      nodes.push(
        <em key={key} className="italic text-neutral-200">
          {emText}
        </em>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced Code Block
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <CodeBlock
          key={`code-${i}`}
          language={language}
          code={codeLines.join("\n")}
        />
      );
      continue;
    }

    // Horizontal Rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(
        <hr key={`hr-${i}`} className="my-10 border-t border-[#1c1c1f]" />
      );
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingKey = `h-${i}`;
      if (level <= 2) {
        blocks.push(
          <h2
            key={headingKey}
            className="display-section text-2xl sm:text-3xl font-bold text-white mt-12 mb-4"
          >
            {renderInline(text, headingKey)}
          </h2>
        );
      } else if (level === 3) {
        blocks.push(
          <h3
            key={headingKey}
            className="text-xl sm:text-2xl font-semibold text-white tracking-tight mt-9 mb-3"
          >
            {renderInline(text, headingKey)}
          </h3>
        );
      } else {
        blocks.push(
          <h4
            key={headingKey}
            className="text-lg font-semibold text-neutral-100 mt-7 mb-2"
          >
            {renderInline(text, headingKey)}
          </h4>
        );
      }
      i++;
      continue;
    }

    // Standalone Image ![alt](url)
    const imageMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imageMatch && isSafeUrl(imageMatch[2])) {
      const alt = imageMatch[1];
      const src = imageMatch[2].trim();
      blocks.push(
        <figure key={`img-${i}`} className="my-8 space-y-2.5">
          <div className="rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={alt || "Imagem do artigo"} className="w-full h-auto block" />
          </div>
          {alt && (
            <figcaption className="font-mono text-[11px] text-neutral-500">
              {alt}
            </figcaption>
          )}
        </figure>
      );
      i++;
      continue;
    }

    // Blockquote (Full 1px hairline border — no thick side stripe)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={`quote-${i}`}
          className="my-7 p-5 sm:p-6 rounded-[2px] border border-[#1c1c1f] bg-[#0a0a0c] text-neutral-200 italic space-y-2"
        >
          <span
            aria-hidden="true"
            className="block font-mono text-lg leading-none text-accent not-italic"
          >
            “
          </span>
          <p className="text-base sm:text-lg leading-relaxed">
            {renderInline(quoteLines.join(" "), `q-${i}`)}
          </p>
        </blockquote>
      );
      continue;
    }

    // Unordered List
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-6 space-y-2.5 pl-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 text-base sm:text-[17px] text-neutral-300 leading-relaxed"
            >
              <span
                aria-hidden="true"
                className="text-accent font-mono text-sm mt-1 shrink-0"
              >
                —
              </span>
              <span>{renderInline(item, `uli-${i}-${idx}`)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered List
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-6 space-y-2.5 pl-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 text-base sm:text-[17px] text-neutral-300 leading-relaxed"
            >
              <span className="font-mono text-xs text-accent mt-1.5 shrink-0 min-w-[1.5rem]">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span>{renderInline(item, `oli-${i}-${idx}`)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Standard Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith(">") &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className="my-5 text-base sm:text-[17px] text-neutral-300 leading-[1.8]"
      >
        {renderInline(paraLines.join(" "), `p-${i}`)}
      </p>
    );
  }

  return <div className="editorial-prose">{blocks}</div>;
}
