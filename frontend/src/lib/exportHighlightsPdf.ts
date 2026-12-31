"use client";

import type { ReaderHighlight } from "@/components/reader/readerUtils";

export interface ExportHighlightGroup {
  bookId: string;
  title: string;
  author: string;
  format: string;
  highlights: ReaderHighlight[];
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r/g, "").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        // Handle very long unbroken words (e.g. CJK or URLs)
        if (ctx.measureText(words[i]).width > maxWidth) {
          let chunk = "";
          for (const ch of words[i]) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = words[i];
        }
      }
    }
    lines.push(current);
  }
  return lines;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildPdfFromJpegPages(
  pages: Array<{ bytes: Uint8Array; widthPx: number; heightPx: number }>
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [0]; // 1-based object offsets

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  // A4 in PDF points (72 dpi)
  const pagePtW = 595.28;
  const pagePtH = 841.89;

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const pageCount = pages.length;
  // Object IDs:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..N-1):
  //   pageObj = 3 + i*3
  //   contentObj = 4 + i*3
  //   imageObj = 5 + i*3
  const pageIds: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageIds.push(3 + i * 3);
  }

  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  offsets[2] = offset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>\nendobj\n`
  );

  for (let i = 0; i < pageCount; i++) {
    const p = pages[i];
    const pageId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const imageId = 5 + i * 3;

    offsets[pageId] = offset;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pagePtW} ${pagePtH}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    const contentStream = `q\n${pagePtW} 0 0 ${pagePtH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[contentId] = offset;
    pushStr(
      `${contentId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
    );

    offsets[imageId] = offset;
    pushStr(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`
    );
    pushBytes(p.bytes);
    pushStr("\nendstream\nendobj\n");
  }

  const xrefOffset = offset;
  const totalObjs = 2 + pageCount * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjs; id++) {
    const off = String(offsets[id] ?? 0).padStart(10, "0");
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const blobParts: BlobPart[] = chunks.map((c) => {
    const copy = new Uint8Array(c.byteLength);
    copy.set(c);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: "application/pdf" });
}

export function downloadHighlightsPdf(
  groups: ExportHighlightGroup[],
  title: string,
  filename: string
) {
  if (groups.length === 0 || typeof document === "undefined") return;

  const pageW = 1240;
  const pageH = 1754;
  const marginX = 68;
  const marginTop = 68;
  const marginBottom = 64;
  const contentW = pageW - marginX * 2;

  const pages: Array<{ bytes: Uint8Array; widthPx: number; heightPx: number }> = [];

  const newCanvas = () => {
    const canvas = document.createElement("canvas");
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, pageW, pageH);
    return { canvas, ctx };
  };

  let { canvas, ctx } = newCanvas();
  let y = marginTop;

  const flushPage = () => {
    ctx.fillStyle = "#78716C";
    ctx.font = "18px system-ui, sans-serif";
    ctx.fillText(`Sankalp Reader · Page ${pages.length + 1}`, marginX, pageH - 32);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    pages.push({ bytes: dataUrlToBytes(dataUrl), widthPx: pageW, heightPx: pageH });
    const next = newCanvas();
    canvas = next.canvas;
    ctx = next.ctx;
    y = marginTop;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - marginBottom) {
      flushPage();
    }
  };

  // Document Header
  ctx.fillStyle = "#1C1917";
  ctx.font = "bold 32px Georgia, serif";
  const headerLines = wrapTextLines(ctx, title, contentW);
  for (const line of headerLines) {
    ctx.fillText(line, marginX, y);
    y += 38;
  }
  ctx.fillStyle = "#57534E";
  ctx.font = "19px system-ui, sans-serif";
  ctx.fillText(
    `Exported from Sankalp Reader · ${new Date().toLocaleDateString()}`,
    marginX,
    y
  );
  y += 18;
  ctx.strokeStyle = "#D6D3D1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX, y);
  ctx.lineTo(pageW - marginX, y);
  ctx.stroke();
  y += 28;

  for (const group of groups) {
    ensureSpace(84);
    ctx.fillStyle = "#14532D";
    ctx.font = "bold 25px Georgia, serif";
    for (const line of wrapTextLines(ctx, group.title, contentW)) {
      ensureSpace(32);
      ctx.fillText(line, marginX, y);
      y += 30;
    }

    ctx.fillStyle = "#57534E";
    ctx.font = "18px system-ui, sans-serif";
    ctx.fillText(
      `${group.author} · ${group.format.toUpperCase()} · ${group.highlights.length} highlight${
        group.highlights.length === 1 ? "" : "s"
      }`,
      marginX,
      y
    );
    y += 22;

    for (const hl of group.highlights) {
      const loc =
        group.format === "pdf"
          ? `P.${Math.max(1, hl.paragraphIndex)}`
          : `S.${hl.paragraphIndex + 1}`;
      const cleanQuote = hl.text.replace(/\s+/g, " ").trim();
      ctx.font = "20px Georgia, system-ui, sans-serif";
      const quoteLines = wrapTextLines(ctx, `[${loc}] “${cleanQuote}”`, contentW - 28);
      ctx.font = "18px system-ui, sans-serif";
      const noteLines = hl.note ? wrapTextLines(ctx, `Note: ${hl.note}`, contentW - 28) : [];
      const cardH = 14 + quoteLines.length * 26 + (noteLines.length > 0 ? noteLines.length * 22 + 6 : 0) + 10;

      ensureSpace(cardH + 8);

      // Direct text row with thin left accent line (no background box)
      ctx.fillStyle = hl.colorHex ?? "#D4A359";
      ctx.fillRect(marginX, y + 6, 4, cardH - 12);

      let innerY = y + 26;
      ctx.fillStyle = "#1C1917";
      ctx.font = "20px Georgia, system-ui, sans-serif";
      for (const ql of quoteLines) {
        ctx.fillText(ql, marginX + 18, innerY);
        innerY += 26;
      }

      if (noteLines.length > 0) {
        innerY += 4;
        ctx.fillStyle = "#44403C";
        ctx.font = "18px system-ui, sans-serif";
        for (const nl of noteLines) {
          ctx.fillText(nl, marginX + 18, innerY);
          innerY += 22;
        }
      }

      y += cardH + 8;
    }

    y += 14;
  }

  // Finalize last page
  ctx.fillStyle = "#78716C";
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText(`Sankalp Reader · Page ${pages.length + 1}`, marginX, pageH - 42);
  pages.push({
    bytes: dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.92)),
    widthPx: pageW,
    heightPx: pageH,
  });

  const pdfBlob = buildPdfFromJpegPages(pages);
  const url = URL.createObjectURL(pdfBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
