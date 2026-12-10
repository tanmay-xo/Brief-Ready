export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const ACCEPTED_DOCUMENT_TYPES = [
  ".txt",
  ".md",
  ".markdown",
  ".docx",
  ".pdf",
  ".rtf",
  ".csv",
  ".tsv",
  ".json",
  ".html",
  ".htm",
  ".log",
  "text/plain",
  "text/markdown",
  "text/csv",
  "text/html",
  "application/pdf",
  "application/rtf",
  "text/rtf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
].join(",");

export const SUPPORTED_FORMATS_LABEL = ".txt, .md, .docx, .pdf, .rtf, .csv, .html";

export interface ExtractedDocument {
  fileName: string;
  text: string;
  format: string;
  charCount: number;
}

export function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractTextFromHtml(html: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    doc.querySelectorAll("script, style, noscript, svg").forEach((el) => el.remove());

    // Preserve line breaks around block elements before reading textContent
    doc.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
    doc.querySelectorAll("p, div, li, h1, h2, h3, h4, h5, h6, tr").forEach((block) => {
      block.append("\n");
    });

    return normalizeExtractedText(doc.body?.textContent ?? "");
  } catch {
    return normalizeExtractedText(html.replace(/<[^>]+>/g, " "));
  }
}

function extractTextFromRtf(rtf: string): string {
  let text = rtf;
  // Drop common metadata / header groups
  text = text.replace(
    /\{\\\*?(?:fonttbl|colortbl|stylesheet|info|pict|object|header|footer|listtable|listoverridetable)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi,
    " "
  );
  // Decode hex escapes like \'e9
  text = text.replace(/\\'([0-9a-fA-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );
  // Decode Unicode escapes like \u8217?
  text = text.replace(/\\u(-?\d+)\??/g, (_, code: string) => {
    const n = parseInt(code, 10);
    return String.fromCharCode(n < 0 ? n + 65536 : n);
  });
  // Preserve structural breaks & tabs
  text = text.replace(/\\(?:par|line)\b\s?/gi, "\n");
  text = text.replace(/\\tab\b\s?/gi, " ");
  text = text.replace(/\\~|\\_/g, " ");
  text = text.replace(/\\([{}\\])/g, "$1");
  // Remove remaining RTF control words and braces
  text = text.replace(/\\[a-zA-Z]+-?\d* ?/g, "");
  text = text.replace(/[{}]/g, "");
  return normalizeExtractedText(text);
}

async function extractTextFromDocx(file: File): Promise<string> {
  const mammothModule = await import("mammoth");
  const mammoth = mammothModule.default ?? mammothModule;
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return normalizeExtractedText(result.value ?? "");
}

async function extractTextFromPdf(file: File): Promise<string> {
  const [pdfjsLib, workerUrlModule] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrlModule.default;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  const maxPages = Math.min(pdf.numPages, 40);
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    let pageOut = "";
    let lastY: number | null = null;

    for (const item of content.items) {
      if (!("str" in item)) continue;
      const str = item.str;
      if (!str) continue;

      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        pageOut += "\n";
      } else if (pageOut.length > 0 && !pageOut.endsWith("\n") && !pageOut.endsWith(" ")) {
        pageOut += " ";
      }
      pageOut += str;
      if (item.hasEOL) {
        pageOut += "\n";
      }
      if (y !== null) {
        lastY = y;
      }
    }

    const cleaned = normalizeExtractedText(pageOut);
    if (cleaned) pageTexts.push(cleaned);
  }

  return normalizeExtractedText(pageTexts.join("\n\n"));
}

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx === -1) return "";
  return fileName.slice(idx + 1).toLowerCase();
}

export async function extractTextFromFile(file: File): Promise<ExtractedDocument> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty.`);
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error(`"${file.name}" is over 10 MB. Please use a smaller file or paste the text.`);
  }

  const ext = getExtension(file.name);
  const mime = (file.type || "").toLowerCase();

  if (ext === "doc" && mime !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    throw new Error(
      `"${file.name}" uses the legacy .doc format. Save it as .docx, .pdf, or .txt — or copy and paste its text directly.`
    );
  }

  let text = "";
  let format = ext ? `.${ext}` : "text";

  if (
    ext === "docx" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    format = ".docx";
    text = await extractTextFromDocx(file);
  } else if (ext === "pdf" || mime === "application/pdf") {
    format = ".pdf";
    text = await extractTextFromPdf(file);
  } else if (ext === "rtf" || mime === "application/rtf" || mime === "text/rtf") {
    format = ".rtf";
    text = extractTextFromRtf(await file.text());
  } else if (ext === "html" || ext === "htm" || mime === "text/html") {
    format = ".html";
    text = extractTextFromHtml(await file.text());
  } else if (
    ["txt", "md", "markdown", "csv", "tsv", "json", "log", "yaml", "yml", "xml"].includes(ext) ||
    mime.startsWith("text/") ||
    mime === "application/json"
  ) {
    format = ext ? `.${ext}` : ".txt";
    text = normalizeExtractedText(await file.text());
  } else {
    throw new Error(
      `Unsupported file "${file.name}". Supported formats: ${SUPPORTED_FORMATS_LABEL}.`
    );
  }

  if (!text) {
    throw new Error(
      `No readable text was found in "${file.name}". If it is a scanned PDF or image, copy and paste the text instead.`
    );
  }

  return {
    fileName: file.name,
    text,
    format,
    charCount: text.length,
  };
}

export function mergeImportedText(
  existing: string,
  incoming: string,
  maxChars: number
): { merged: string; truncated: boolean; originalLength: number } {
  const cleanIncoming = normalizeExtractedText(incoming);
  if (!cleanIncoming) {
    return { merged: existing, truncated: false, originalLength: existing.length };
  }

  const trimmedExisting = existing.trimEnd();
  const combined = trimmedExisting ? `${trimmedExisting}\n\n${cleanIncoming}` : cleanIncoming;

  if (combined.length <= maxChars) {
    return { merged: combined, truncated: false, originalLength: combined.length };
  }

  // Trim cleanly at a word boundary near maxChars
  const slice = combined.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  const cleanSlice =
    lastSpace > maxChars - 120 ? slice.slice(0, lastSpace).trimEnd() : slice.trimEnd();

  return {
    merged: cleanSlice,
    truncated: true,
    originalLength: combined.length,
  };
}
