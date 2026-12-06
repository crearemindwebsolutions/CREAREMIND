import React from "react";

const URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;

/**
 * Splits plain text into text segments and clickable external anchor elements.
 */
export function renderTextWithLinks(
  text: string,
  linkClassName = "text-[#1951fc] underline underline-offset-2 hover:opacity-80 break-all"
): React.ReactNode[] {
  if (!text) return [];
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(URL_REGEX)) {
    const rawUrl = match[0];
    const start = match.index ?? 0;

    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }

    // Separate trailing punctuation (e.g., '.', ',', ')') from the clickable URL
    const cleanMatch = rawUrl.match(/^(.*?)([.,!?;:)\]]+)?$/);
    const urlPart = cleanMatch?.[1] || rawUrl;
    const trailing = cleanMatch?.[2] || "";
    const href = urlPart.startsWith("http://") || urlPart.startsWith("https://")
      ? urlPart
      : `https://${urlPart}`;

    parts.push(
      <a
        key={`${start}-${urlPart}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={linkClassName}
      >
        {urlPart}
      </a>
    );

    if (trailing) {
      parts.push(trailing);
    }

    lastIndex = start + rawUrl.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}
