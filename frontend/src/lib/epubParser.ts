import {
  encodeReaderImageParagraph,
  READER_IMAGE_PREFIX,
} from "@/components/reader/readerUtils";

export interface ParsedChapter {
  title: string;
  paragraphIndex: number;
}

export interface ParsedEpubResult {
  title?: string;
  author?: string;
  language?: string;
  paragraphs: string[];
  chapters: ParsedChapter[];
  coverDataUrl?: string;
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function readUint16LE(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function readUint32LE(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function parseZipDirectory(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8");

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from end
  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (readUint32LE(view, i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid EPUB archive (ZIP directory not found).");
  }

  const entryCount = readUint16LE(view, eocdOffset + 10);
  const cdOffset = readUint32LE(view, eocdOffset + 16);

  const entries = new Map<string, ZipEntry>();
  let cursor = cdOffset;
  for (let i = 0; i < entryCount && cursor + 46 <= bytes.length; i++) {
    if (readUint32LE(view, cursor) !== 0x02014b50) break;
    const method = readUint16LE(view, cursor + 10);
    const compressedSize = readUint32LE(view, cursor + 20);
    const nameLen = readUint16LE(view, cursor + 28);
    const extraLen = readUint16LE(view, cursor + 30);
    const commentLen = readUint16LE(view, cursor + 32);
    const localHeaderOffset = readUint32LE(view, cursor + 42);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    entries.set(name, { name, method, compressedSize, localHeaderOffset });
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

async function extractZipEntryBytes(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = entry.localHeaderOffset;
  if (readUint32LE(view, offset) !== 0x04034b50) {
    throw new Error(`Corrupt EPUB entry: ${entry.name}`);
  }
  const nameLen = readUint16LE(view, offset + 26);
  const extraLen = readUint16LE(view, offset + 28);
  const dataStart = offset + 30 + nameLen + extraLen;
  const compressed = bytes.slice(dataStart, dataStart + entry.compressedSize);

  if (entry.method === 0) {
    return compressed;
  }
  if (entry.method === 8) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Browser does not support DecompressionStream for EPUB reading.");
    }
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new Error(`Unsupported EPUB compression method (${entry.method}).`);
}

function resolveRelativePath(baseFilePath: string, targetHref: string): string {
  const cleanHref = decodeURIComponent(targetHref.split("#")[0]);
  if (!baseFilePath.includes("/")) return cleanHref;
  const baseParts = baseFilePath.split("/");
  baseParts.pop();
  for (const part of cleanHref.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") baseParts.pop();
    else baseParts.push(part);
  }
  return baseParts.join("/");
}

async function createCoverThumbnailFromBytes(bytes: Uint8Array, mime: string): Promise<string | undefined> {
  if (typeof document === "undefined") return undefined;
  const blobUrl = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = blobUrl;
    });
    const maxW = 240;
    const scale = Math.min(1, maxW / Math.max(1, img.width));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function inferImageMimeType(path: string, manifestByPath: Map<string, string>): string {
  const fromManifest = manifestByPath.get(path);
  if (fromManifest && fromManifest.startsWith("image/")) return fromManifest;
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/jpeg";
}

export async function parseEpubBlob(blob: Blob): Promise<ParsedEpubResult> {
  const buffer = await blob.arrayBuffer();
  const zipBytes = new Uint8Array(buffer);
  const entries = parseZipDirectory(zipBytes);
  const decoder = new TextDecoder("utf-8");

  const containerEntry = entries.get("META-INF/container.xml");
  if (!containerEntry) {
    throw new Error("Invalid EPUB: missing META-INF/container.xml.");
  }
  const containerXml = decoder.decode(await extractZipEntryBytes(zipBytes, containerEntry));
  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(containerXml, "application/xml");
  const opfPath = containerDoc.querySelector("rootfile")?.getAttribute("full-path");
  if (!opfPath || !entries.has(opfPath)) {
    throw new Error("Invalid EPUB: package OPF manifest not found.");
  }

  const opfXml = decoder.decode(await extractZipEntryBytes(zipBytes, entries.get(opfPath)!));
  const opfDoc = parser.parseFromString(opfXml, "application/xml");

  const title = opfDoc.getElementsByTagName("dc:title")[0]?.textContent?.trim() || undefined;
  const author = opfDoc.getElementsByTagName("dc:creator")[0]?.textContent?.trim() || undefined;
  const language = opfDoc.getElementsByTagName("dc:language")[0]?.textContent?.trim() || undefined;

  const manifestMap = new Map<string, { href: string; mediaType: string; properties: string }>();
  const manifestByPath = new Map<string, string>();
  for (const item of Array.from(opfDoc.querySelectorAll("manifest > item"))) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    if (!id || !href) continue;
    const mediaType = item.getAttribute("media-type") ?? "";
    manifestMap.set(id, {
      href,
      mediaType,
      properties: item.getAttribute("properties") ?? "",
    });
    manifestByPath.set(resolveRelativePath(opfPath, href), mediaType);
  }

  // Extract optional cover image thumbnail + full-res cover page URL
  let coverDataUrl: string | undefined;
  let coverBlobUrl: string | undefined;
  const imageUrlCache = new Map<string, string>();
  const coverMetaId = opfDoc.querySelector('metadata meta[name="cover"]')?.getAttribute("content");
  let coverItem: { href: string; mediaType: string } | null = null;
  for (const [id, item] of manifestMap.entries()) {
    if (item.properties.includes("cover-image") || (coverMetaId && id === coverMetaId)) {
      if (item.mediaType.startsWith("image/")) {
        coverItem = item;
        break;
      }
    }
  }
  if (!coverItem) {
    for (const [id, item] of manifestMap.entries()) {
      if (
        item.mediaType.startsWith("image/") &&
        (id.toLowerCase().includes("cover") || item.href.toLowerCase().includes("cover"))
      ) {
        coverItem = item;
        break;
      }
    }
  }
  if (coverItem) {
    const resolved = resolveRelativePath(opfPath, coverItem.href);
    const entry = entries.get(resolved);
    if (entry) {
      const imgBytes = await extractZipEntryBytes(zipBytes, entry);
      coverDataUrl = await createCoverThumbnailFromBytes(imgBytes, coverItem.mediaType);
      coverBlobUrl = URL.createObjectURL(
        new Blob([new Uint8Array(imgBytes)], { type: coverItem.mediaType })
      );
      imageUrlCache.set(resolved, coverBlobUrl);
    }
  }

  const paragraphs: string[] = [];
  const chapters: ParsedChapter[] = [];
  const spineRefs = Array.from(opfDoc.querySelectorAll("spine > itemref"));

  for (let idx = 0; idx < spineRefs.length; idx++) {
    const idref = spineRefs[idx].getAttribute("idref");
    if (!idref) continue;
    const manifestItem = manifestMap.get(idref);
    if (!manifestItem) continue;

    const fullPath = resolveRelativePath(opfPath, manifestItem.href);
    const chapterEntry = entries.get(fullPath);
    if (!chapterEntry) continue;

    const htmlText = decoder.decode(await extractZipEntryBytes(zipBytes, chapterEntry));
    const htmlDoc = parser.parseFromString(htmlText, "text/html");

    const headingText = htmlDoc.querySelector("h1, h2, h3")?.textContent?.trim();
    const blocks: string[] = [];
    const nodes = Array.from(
      htmlDoc.querySelectorAll("h1, h2, h3, h4, p, blockquote, li, img, image")
    );

    for (const el of nodes) {
      const tag = el.tagName.toLowerCase();
      if (tag === "img" || tag === "image") {
        const rawSrc =
          el.getAttribute("src") ??
          el.getAttribute("href") ??
          el.getAttribute("xlink:href") ??
          "";
        if (!rawSrc || rawSrc.startsWith("data:") || rawSrc.startsWith("http")) continue;
        const resolvedImgPath = resolveRelativePath(fullPath, rawSrc);
        let blobUrl = imageUrlCache.get(resolvedImgPath);
        if (!blobUrl) {
          const imgEntry = entries.get(resolvedImgPath);
          if (!imgEntry) continue;
          try {
            const imgBytes = await extractZipEntryBytes(zipBytes, imgEntry);
            const mime = inferImageMimeType(resolvedImgPath, manifestByPath);
            blobUrl = URL.createObjectURL(
              new Blob([new Uint8Array(imgBytes)], { type: mime })
            );
            imageUrlCache.set(resolvedImgPath, blobUrl);
          } catch {
            continue;
          }
        }
        const alt = (el.getAttribute("alt") ?? "").replace(/\s+/g, " ").trim();
        blocks.push(encodeReaderImageParagraph(blobUrl, alt));
        continue;
      }

      const text = el.textContent?.replace(/\s+/g, " ").trim() ?? "";
      if (text.length > 0) {
        blocks.push(text);
      }
    }

    if (blocks.length === 0) {
      const bodyText = htmlDoc.body?.textContent?.replace(/\s+/g, " ").trim();
      if (bodyText && bodyText.length > 0) {
        blocks.push(bodyText);
      }
    }

    if (blocks.length > 0) {
      chapters.push({
        title: headingText || `Section ${chapters.length + 1}`,
        paragraphIndex: paragraphs.length,
      });
      paragraphs.push(...blocks);
    }
  }

  if (paragraphs.length === 0) {
    throw new Error("Could not extract readable text from this EPUB (it may be DRM-protected).");
  }

  if (coverBlobUrl && !paragraphs[0]?.startsWith(READER_IMAGE_PREFIX)) {
    const coverToken = encodeReaderImageParagraph(
      coverBlobUrl,
      title ? `${title} — Cover` : "Cover"
    );
    paragraphs.unshift(coverToken);
    for (const ch of chapters) {
      ch.paragraphIndex += 1;
    }
    chapters.unshift({ title: "Cover", paragraphIndex: 0 });
  }

  return { title, author, language, paragraphs, chapters, coverDataUrl };
}
