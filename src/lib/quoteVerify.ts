/**
 * Normalizes text consistently for deterministic quote verification:
 * - converts curly double/single quotes to straight quotes
 * - lowercases
 * - collapses all whitespace and line breaks into single spaces
 * - trims leading and trailing whitespace
 */
export function normalizeForQuoteMatch(input: string): string {
  return input
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Verifies whether a quote exists verbatim (modulo whitespace, line breaks,
 * case, and curly/straight quote marks) inside the original message.
 */
export function verifyQuote(original: string, quote: string): boolean {
  const normOriginal = normalizeForQuoteMatch(original);
  const normQuote = normalizeForQuoteMatch(quote);
  if (!normOriginal || !normQuote) {
    return false;
  }
  return normOriginal.includes(normQuote);
}

export interface QuoteRange {
  start: number;
  end: number;
}

/**
 * Maps a verified quote back to its exact character range [start, end)
 * in the un-normalized original text for evidence highlighting.
 */
export function findQuoteRange(original: string, quote: string): QuoteRange | null {
  const normQuote = normalizeForQuoteMatch(quote);
  if (!original || !normQuote) {
    return null;
  }

  const normChars: string[] = [];
  const origStartIdx: number[] = [];
  const origEndIdx: number[] = [];

  let inWhitespace = true; // suppresses leading whitespace
  let pendingSpaceStart = -1;
  let pendingSpaceEnd = -1;

  for (let i = 0; i < original.length; i++) {
    const ch = original[i];
    if (/\s/.test(ch)) {
      if (!inWhitespace) {
        if (pendingSpaceStart === -1) {
          pendingSpaceStart = i;
        }
        pendingSpaceEnd = i + 1;
      }
      continue;
    }

    if (!inWhitespace && pendingSpaceStart !== -1) {
      normChars.push(" ");
      origStartIdx.push(pendingSpaceStart);
      origEndIdx.push(pendingSpaceEnd);
      pendingSpaceStart = -1;
      pendingSpaceEnd = -1;
    }

    inWhitespace = false;
    const normalizedChar = ch
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .toLowerCase();

    for (let k = 0; k < normalizedChar.length; k++) {
      normChars.push(normalizedChar[k]);
      origStartIdx.push(i);
      origEndIdx.push(i + 1);
    }
  }

  const normOriginal = normChars.join("");
  const matchIdx = normOriginal.indexOf(normQuote);
  if (matchIdx === -1) {
    return null;
  }

  const start = origStartIdx[matchIdx];
  const end = origEndIdx[matchIdx + normQuote.length - 1];
  if (typeof start !== "number" || typeof end !== "number" || end <= start) {
    return null;
  }

  return { start, end };
}
