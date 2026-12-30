export type InkType = "idea" | "quote" | "doubt" | "todo";

export interface PdfHighlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ReaderHighlight {
  id: string;
  paragraphIndex: number;
  text: string;
  ink: InkType;
  colorHex?: string;
  note?: string;
  isFlashcard?: boolean;
  pdfRects?: PdfHighlightRect[];
}

export interface BookSlide {
  index: number;
  items: { index: number; text: string }[];
}

export interface SlideLayoutBudget {
  targetLines: number;
  charsPerLine: number;
}

export interface SearchOccurrence {
  slideIndex: number;
  itemIdx: number;
  paragraphIndex: number;
  charOffset: number;
}

export interface SpeechChunk {
  paragraphIndex: number;
  text: string;
}

export const DEFAULT_SLIDE_BUDGET: SlideLayoutBudget = {
  targetLines: 26,
  charsPerLine: 94,
};

const PARA_GAP_LINES = 0.52;

export const READER_IMAGE_PREFIX = "__SANKALP_IMG__::";

export function encodeReaderImageParagraph(url: string, alt = ""): string {
  return `${READER_IMAGE_PREFIX}${url}::${alt}`;
}

export function parseReaderImageParagraph(
  para: string
): { url: string; alt: string } | null {
  if (!para.startsWith(READER_IMAGE_PREFIX)) return null;
  const rest = para.slice(READER_IMAGE_PREFIX.length);
  const sepIdx = rest.indexOf("::");
  if (sepIdx === -1) {
    return rest ? { url: rest, alt: "" } : null;
  }
  const url = rest.slice(0, sepIdx);
  const alt = rest.slice(sepIdx + 2);
  return url ? { url, alt } : null;
}

export function collectSearchOccurrences(
  query: string,
  isSlides: boolean,
  slides: BookSlide[],
  paragraphs: string[]
): SearchOccurrence[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: SearchOccurrence[] = [];

  const pushMatches = (text: string, slideIndex: number, itemIdx: number, paragraphIndex: number) => {
    if (text.startsWith(READER_IMAGE_PREFIX)) return;
    const lower = text.toLowerCase();
    let pos = 0;
    while (pos < lower.length) {
      const hit = lower.indexOf(q, pos);
      if (hit === -1) break;
      results.push({ slideIndex, itemIdx, paragraphIndex, charOffset: hit });
      pos = hit + q.length;
    }
  };

  if (isSlides) {
    for (const s of slides) {
      for (let itemIdx = 0; itemIdx < s.items.length; itemIdx++) {
        pushMatches(s.items[itemIdx].text, s.index, itemIdx, s.items[itemIdx].index);
      }
    }
  } else {
    for (let idx = 0; idx < paragraphs.length; idx++) {
      pushMatches(paragraphs[idx], 0, idx, idx);
    }
  }

  return results;
}

function estimateVisualLines(text: string, charsPerLine: number): number {
  if (text.startsWith(READER_IMAGE_PREFIX)) return 9;
  const effectiveChars = Math.max(32, charsPerLine);
  return Math.max(1, Math.ceil(text.length / effectiveChars));
}

function splitIntoSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const words = trimmed.split(/\s+/);
  if (words.length <= 4 && /[。！？]/.test(trimmed)) {
    const rawCjk = trimmed.split(/(?<=[。！？])/u).map((s) => s.trim()).filter(Boolean);
    const out: string[] = [];
    for (const seg of rawCjk) {
      if (out.length > 0 && out[out.length - 1].length < 18) {
        out[out.length - 1] += seg;
      } else {
        out.push(seg);
      }
    }
    return out;
  }

  const sentences: string[] = [];
  let current: string[] = [];
  const abbr = /^(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|No|Vol|Fig|Ch|pp|vs|etc|e\.g|i\.e|[A-Z])\.$/i;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    current.push(word);
    const bareWord = word.replace(/["”’')\]]+$/, "");
    const endsSentence = /[.!?।؟]["”’')\]]*$/.test(word) && !abbr.test(bareWord);
    if (endsSentence && current.join(" ").length >= 24) {
      sentences.push(current.join(" "));
      current = [];
    }
  }
  if (current.length > 0) {
    const tail = current.join(" ");
    if (sentences.length > 0 && tail.length < 20) {
      sentences[sentences.length - 1] += " " + tail;
    } else {
      sentences.push(tail);
    }
  }
  return sentences;
}

function measureSlideLines(items: { text: string }[], charsPerLine: number): number {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    if (i > 0) total += PARA_GAP_LINES;
    total += estimateVisualLines(items[i].text, charsPerLine);
  }
  return total;
}

export function paginateParagraphs(
  paragraphs: string[],
  budget: SlideLayoutBudget = DEFAULT_SLIDE_BUDGET,
  chapterStartIndices: number[] = []
): BookSlide[] {
  if (paragraphs.length === 0) {
    return [{ index: 0, items: [] }];
  }

  // Keep short sample books / short notes split across slides so navigation stays interactive
  const totalChars = paragraphs.reduce((sum, p) => sum + p.length, 0);
  if (paragraphs.length <= 4 && totalChars <= 1600) {
    return paragraphs.map((text, idx) => ({
      index: idx,
      items: [{ index: idx, text }],
    }));
  }

  const chapterStarts = new Set(
    chapterStartIndices.filter((n) => Number.isFinite(n) && n > 0 && n < paragraphs.length)
  );
  const { targetLines, charsPerLine } = budget;
  const slides: BookSlide[] = [];
  let buffer: { index: number; text: string }[] = [];
  let usedLines = 0;

  const flush = () => {
    if (buffer.length > 0) {
      slides.push({ index: slides.length, items: buffer });
      buffer = [];
      usedLines = 0;
    }
  };

  for (let i = 0; i < paragraphs.length; i++) {
    // Open each detected chapter on a fresh page/slide
    if (chapterStarts.has(i) && buffer.length > 0) {
      flush();
    }

    const text = paragraphs[i];
    const paraLines = estimateVisualLines(text, charsPerLine);
    const gap = buffer.length > 0 ? PARA_GAP_LINES : 0;

    // Whole paragraph fits comfortably on the current slide
    if (usedLines + gap + paraLines <= targetLines) {
      buffer.push({ index: i, text });
      usedLines += gap + paraLines;
      continue;
    }

    // Current slide is nearly full (>= 94%) and next paragraph fits on its own slide
    if (buffer.length > 0 && usedLines >= targetLines * 0.94 && paraLines <= targetLines) {
      flush();
      buffer.push({ index: i, text });
      usedLines = paraLines;
      continue;
    }

    if (text.startsWith(READER_IMAGE_PREFIX)) {
      if (buffer.length > 0) flush();
      buffer.push({ index: i, text });
      usedLines = paraLines;
      if (usedLines >= targetLines) flush();
      continue;
    }

    // Either current slide still has space to fill or paragraph exceeds one screen:
    // split cleanly at sentence boundaries so text extends comfortably down to the nav bar.
    const sentences = splitIntoSentences(text);
    if (sentences.length <= 1) {
      if (buffer.length > 0) flush();
      buffer.push({ index: i, text });
      usedLines = paraLines;
      if (usedLines >= targetLines) flush();
      continue;
    }

    let chunk: string[] = [];
    let chunkGap = buffer.length > 0 ? PARA_GAP_LINES : 0;

    const commitChunk = () => {
      if (chunk.length === 0) return;
      const chunkText = chunk.join(" ");
      buffer.push({ index: i, text: chunkText });
      usedLines += chunkGap + estimateVisualLines(chunkText, charsPerLine);
      chunk = [];
      chunkGap = 0;
    };

    for (let s = 0; s < sentences.length; s++) {
      const sentence = sentences[s];
      const candidateText = chunk.length > 0 ? `${chunk.join(" ")} ${sentence}` : sentence;
      const candidateLines = estimateVisualLines(candidateText, charsPerLine);

      if (
        usedLines + chunkGap + candidateLines <= targetLines ||
        (buffer.length === 0 && chunk.length === 0)
      ) {
        chunk.push(sentence);
      } else {
        commitChunk();
        flush();
        chunkGap = 0;
        chunk.push(sentence);
      }
    }
    commitChunk();
    if (usedLines >= targetLines) {
      flush();
    }
  }
  flush();

  // Merge a tiny trailing slide onto the previous slide when room permits (never across chapters)
  if (slides.length >= 2) {
    const last = slides[slides.length - 1];
    const prev = slides[slides.length - 2];
    const lastPrev = prev.items[prev.items.length - 1];
    const firstLast = last.items[0];
    const startsNewChapter =
      Boolean(firstLast) &&
      chapterStarts.has(firstLast.index) &&
      lastPrev?.index !== firstLast.index;
    const lastLines = measureSlideLines(last.items, charsPerLine);
    const prevLines = measureSlideLines(prev.items, charsPerLine);
    if (!startsNewChapter && lastLines <= 3 && prevLines + PARA_GAP_LINES + lastLines <= targetLines + 2) {
      if (lastPrev && firstLast && lastPrev.index === firstLast.index) {
        lastPrev.text = `${lastPrev.text} ${firstLast.text}`;
        prev.items.push(...last.items.slice(1));
      } else {
        prev.items.push(...last.items);
      }
      slides.pop();
    }
  }

  return slides;
}

export function findSlideIndexForParagraph(targetParaIdx: number, slideList: BookSlide[]): number {
  if (slideList.length === 0) return 0;
  const exact = slideList.findIndex((s) => s.items.some((it) => it.index === targetParaIdx));
  if (exact !== -1) return exact;
  const after = slideList.findIndex((s) => s.items.some((it) => it.index >= targetParaIdx));
  return after !== -1 ? after : Math.max(0, slideList.length - 1);
}

export function getTopVisibleParagraphIndex(articleEl: HTMLElement | null): number {
  if (!articleEl) return 0;
  const articleTop = articleEl.getBoundingClientRect().top + 20;
  const paras = articleEl.querySelectorAll<HTMLElement>('[id^="para-"]');
  for (let i = 0; i < paras.length; i++) {
    const el = paras[i];
    if (el.getBoundingClientRect().bottom >= articleTop) {
      const parsed = Number.parseInt(el.id.replace("para-", ""), 10);
      return Number.isNaN(parsed) ? 0 : parsed;
    }
  }
  return 0;
}

export const INK_OPTIONS: { type: InkType; label: string; color: string }[] = [
  { type: "idea", label: "Idea", color: "#F2C14E" },
  { type: "quote", label: "Quote", color: "#7DB7E8" },
  { type: "doubt", label: "Doubt", color: "#E88A8A" },
  { type: "todo", label: "To-do", color: "#8CC59A" },
];

export const PALETTE_COLORS: { hex: string; label: string; ink: InkType }[] = [
  // Row 1: WordPad vivid highlight markers
  { hex: "#FDE047", label: "Yellow", ink: "idea" },
  { hex: "#4ADE80", label: "Bright Green", ink: "todo" },
  { hex: "#22D3EE", label: "Turquoise", ink: "quote" },
  { hex: "#F472B6", label: "Pink", ink: "doubt" },
  { hex: "#60A5FA", label: "Sky Blue", ink: "quote" },
  { hex: "#FB923C", label: "Orange", ink: "idea" },
  // Row 2: Classic study desk pastel inks
  { hex: "#F2C14E", label: "Amber Gold", ink: "idea" },
  { hex: "#8CC59A", label: "Sage Green", ink: "todo" },
  { hex: "#7DB7E8", label: "Soft Azure", ink: "quote" },
  { hex: "#E88A8A", label: "Coral Rose", ink: "doubt" },
  { hex: "#C084FC", label: "Lavender", ink: "idea" },
  { hex: "#FDBA74", label: "Warm Peach", ink: "doubt" },
  // Row 3: Deep Paint shades
  { hex: "#EF4444", label: "Red", ink: "doubt" },
  { hex: "#10B981", label: "Emerald", ink: "todo" },
  { hex: "#2563EB", label: "Cobalt Blue", ink: "quote" },
  { hex: "#9333EA", label: "Purple", ink: "quote" },
  { hex: "#D97706", label: "Bronze", ink: "idea" },
  { hex: "#94A3B8", label: "Cool Slate", ink: "doubt" },
];

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(242, 193, 78, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const SPEECH_RATE_STORAGE_KEY = "sankalp-reader-tts-rate-v1";
export const SPEECH_VOICE_STORAGE_KEY = "sankalp-reader-tts-voice-v1";
export const SPEECH_AUTOTURN_STORAGE_KEY = "sankalp-reader-tts-autoturn-v1";
export const FONT_SIZE_STORAGE_KEY = "sankalp-reader-font-size-v1";
export const FONT_SIZE_PRESETS = [12, 14, 16, 18, 20] as const;
export const SPEECH_SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 2] as const;

function splitTextIntoSentences(raw: string): string[] {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const rawSentences = clean.split(/(?<=[.!?।؟])\s+|(?<=[。！？])\s*/u);
  const out: string[] = [];

  for (const seg of rawSentences) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    if (trimmed.length <= 210) {
      out.push(trimmed);
      continue;
    }
    let remaining = trimmed;
    while (remaining.length > 210) {
      let cut = remaining.lastIndexOf(", ", 200);
      if (cut < 70) cut = remaining.lastIndexOf("; ", 200);
      if (cut < 70) cut = remaining.lastIndexOf(" ", 200);
      if (cut < 40) cut = 200;
      const head = remaining.slice(0, cut + 1).trim();
      if (head) out.push(head);
      remaining = remaining.slice(cut + 1).trim();
    }
    if (remaining) out.push(remaining);
  }
  return out;
}

export function buildSpeechChunks(
  items: { paragraphIndex: number; text: string }[]
): SpeechChunk[] {
  const chunks: SpeechChunk[] = [];
  for (const item of items) {
    if (item.text.startsWith(READER_IMAGE_PREFIX)) continue;
    const sentences = splitTextIntoSentences(item.text);
    for (const sentence of sentences) {
      chunks.push({ paragraphIndex: item.paragraphIndex, text: sentence });
    }
  }
  return chunks;
}

export function formatSpeechRate(rate: number): string {
  return Number.isInteger(rate) ? `${rate}.0×` : `${Number(rate.toFixed(2))}×`;
}

// Offset +0.50 so displayed 1.0x speaks at 1.5x, 1.25x speaks at 1.75x, etc.
export function toActualSpeechRate(displayRate: number): number {
  return Math.min(3, Math.max(0.5, Number((displayRate + 0.5).toFixed(2))));
}

export function detectBookLanguage(paragraphs: string[], declaredLang?: string): string {
  let sample = "";
  for (const para of paragraphs) {
    if (para.startsWith(READER_IMAGE_PREFIX)) continue;
    sample += " " + para;
    if (sample.length >= 2500) break;
  }

  if (/[\u3040-\u30ff]/.test(sample)) return "ja";
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(sample)) return "ko";
  if (/[\u0900-\u097f]/.test(sample)) return "hi";
  if (/[\u0a80-\u0aff]/.test(sample)) return "gu";
  if (/[\u0980-\u09ff]/.test(sample)) return "bn";
  if (/[\u0b80-\u0bff]/.test(sample)) return "ta";
  if (/[\u0c00-\u0c7f]/.test(sample)) return "te";
  if (/[\u0600-\u06ff]/.test(sample)) return "ar";
  if (/[\u0400-\u04ff]/.test(sample)) return "ru";
  if (/[\u4e00-\u9fff]/.test(sample)) return "zh";

  const cleanDeclared = declaredLang?.trim().toLowerCase().replace("_", "-");
  if (cleanDeclared) {
    return cleanDeclared.split("-")[0] || "en";
  }
  return "en";
}

export function pickDefaultVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  bookLang: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const primary = bookLang.toLowerCase().split("-")[0];
  const matching = voices.filter(
    (v) => v.lang.toLowerCase().split("-")[0] === primary
  );
  if (matching.length === 0) return null;
  return (
    matching.find((v) => v.default) ??
    matching.find((v) => v.localService) ??
    matching[0]
  );
}

export function sortVoicesForLanguage(
  voices: SpeechSynthesisVoice[],
  bookLang: string
): SpeechSynthesisVoice[] {
  const primary = bookLang.toLowerCase().split("-")[0];
  return [...voices].sort((a, b) => {
    const aMatch = a.lang.toLowerCase().split("-")[0] === primary ? 0 : 1;
    const bMatch = b.lang.toLowerCase().split("-")[0] === primary ? 0 : 1;
    if (aMatch !== bMatch) return aMatch - bMatch;
    return a.name.localeCompare(b.name);
  });
}
