import { apiFetch } from "@/lib/api";

interface InvoiceOrderDto {
  id: string;
  plan: string;
  currency: string;
  amountInr: number;
  amountUsdCents: number;
  couponCode?: string | null;
  payerEmail: string;
  status: string;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  paidAtUtc?: string | null;
  createdAtUtc: string;
}

interface InvoiceExportResponse {
  generatedAtUtc: string;
  account: {
    id: string;
    email: string;
    fullName: string;
    plan: string;
    createdAtUtc: string;
  };
  invoices: InvoiceOrderDto[];
}

function formatAmount(order: InvoiceOrderDto): string {
  if (order.currency.toUpperCase() === "USD") {
    return `$${(order.amountUsdCents / 100).toFixed(2)} USD`;
  }
  return `₹${order.amountInr.toLocaleString("en-IN")} INR`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatStatus(status: string): string {
  const s = status.trim().toLowerCase();
  if (s === "paid") return "Paid";
  if (s === "awaitingpayment") return "Awaiting Payment";
  if (s === "orderverifiedawaitinggateway") return "Verifying";
  if (s === "failed") return "Failed";
  return status;
}

function formatPlanLabel(plan: string): string {
  const p = plan.trim().toLowerCase();
  if (p === "admin_grant") return "Admin Grant (Premium)";
  if (p === "six_month" || p === "6_month") return "6-Month Pass";
  if (p === "monthly") return "Monthly";
  if (p === "premium") return "Premium";
  return plan.charAt(0).toUpperCase() + plan.slice(1);
}

function loadLogoImage(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/images/sankalp-icon.png";
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

async function renderInvoiceA4Canvas(
  data: InvoiceExportResponse
): Promise<HTMLCanvasElement> {
  // 150 DPI A4 canvas (210mm x 297mm => 1240 x 1754 px)
  const W = 1240;
  const H = 1754;
  const M = 88;
  const CW = W - M * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  // Pure white A4 page background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent bar
  ctx.fillStyle = "#173c2a";
  ctx.fillRect(0, 0, W, 14);

  const logo = await loadLogoImage();
  const { account, invoices, generatedAtUtc } = data;

  // Prefer completed Paid invoices when available; otherwise show available records
  const paidInvoices = invoices.filter((inv) => inv.status.toLowerCase() === "paid");
  const displayInvoices = (paidInvoices.length > 0 ? paidInvoices : invoices).slice(0, 14);

  // Header
  let y = 74;
  if (logo) {
    ctx.drawImage(logo, M, y - 4, 58, 58);
  }
  const brandX = logo ? M + 74 : M;
  ctx.fillStyle = "#173c2a";
  ctx.font = '700 34px Georgia, "Times New Roman", serif';
  ctx.fillText("Sankalp Reader", brandX, y + 26);

  ctx.fillStyle = "#5c6b62";
  ctx.font = '500 18px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("Membership Billing & Invoice Statement", brandX, y + 54);

  ctx.textAlign = "right";
  ctx.fillStyle = "#173c2a";
  ctx.font = '700 28px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("INVOICE", W - M, y + 22);

  ctx.fillStyle = "#5c6b62";
  ctx.font = '500 17px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(`Issued: ${formatDate(generatedAtUtc)}`, W - M, y + 50);
  ctx.textAlign = "left";

  y += 90;
  ctx.strokeStyle = "#dfd8c8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(M, y);
  ctx.lineTo(W - M, y);
  ctx.stroke();

  // Billed To & Subscription Plan summary boxes
  y += 34;
  const boxW = (CW - 28) / 2;
  const boxH = 132;

  drawRoundedRect(ctx, M, y, boxW, boxH, 12);
  ctx.fillStyle = "#faf7f0";
  ctx.fill();
  ctx.strokeStyle = "#e6dfd1";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawRoundedRect(ctx, M + boxW + 28, y, boxW, boxH, 12);
  ctx.fillStyle = "#faf7f0";
  ctx.fill();
  ctx.stroke();

  // Left box: Billed To
  ctx.fillStyle = "#6a776f";
  ctx.font = '700 14px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("BILLED TO", M + 24, y + 34);

  ctx.fillStyle = "#1a241f";
  ctx.font = '700 21px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(truncateText(ctx, account.fullName || "Reader", boxW - 48), M + 24, y + 68);

  ctx.fillStyle = "#5c6b62";
  ctx.font = '400 17px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(truncateText(ctx, account.email, boxW - 48), M + 24, y + 98);

  // Right box: Subscription Plan
  const rx = M + boxW + 28 + 24;
  ctx.fillStyle = "#6a776f";
  ctx.font = '700 14px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("SUBSCRIPTION PLAN", rx, y + 34);

  ctx.fillStyle = "#173c2a";
  ctx.font = '700 21px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(`${formatPlanLabel(account.plan)} Plan`, rx, y + 68);

  ctx.fillStyle = "#5c6b62";
  ctx.font = '400 17px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(`Member since ${formatDate(account.createdAtUtc)}`, rx, y + 98);

  // Table header
  y += boxH + 42;
  const cols = [
    { label: "ORDER ID", x: M + 16, w: 230, align: "left" as const },
    { label: "PAYMENT ID", x: M + 256, w: 230, align: "left" as const },
    { label: "PLAN", x: M + 496, w: 145, align: "left" as const },
    { label: "DATE", x: M + 650, w: 145, align: "left" as const },
    { label: "STATUS", x: M + 805, w: 120, align: "left" as const },
    { label: "AMOUNT", x: W - M - 16, w: 120, align: "right" as const },
  ];

  drawRoundedRect(ctx, M, y, CW, 48, 8);
  ctx.fillStyle = "#173c2a";
  ctx.fill();

  ctx.fillStyle = "#faf7f0";
  ctx.font = '700 14px system-ui, -apple-system, "Segoe UI", sans-serif';
  for (const col of cols) {
    ctx.textAlign = col.align;
    ctx.fillText(col.label, col.x, y + 30);
  }
  ctx.textAlign = "left";
  y += 56;

  // Table rows
  const rows =
    displayInvoices.length > 0
      ? displayInvoices.map((inv) => ({
          orderId: inv.gatewayOrderId || inv.id.slice(0, 8).toUpperCase(),
          paymentId: inv.gatewayPaymentId || "—",
          plan: formatPlanLabel(inv.plan),
          date: formatDate(inv.paidAtUtc || inv.createdAtUtc),
          status: formatStatus(inv.status),
          amount: formatAmount(inv),
          isPaid: inv.status.toLowerCase() === "paid",
        }))
      : [
          {
            orderId: `PLAN-${account.id.slice(0, 8).toUpperCase()}`,
            paymentId: "—",
            plan: formatPlanLabel(account.plan),
            date: formatDate(account.createdAtUtc),
            status: "Active",
            amount: account.plan.toLowerCase() === "premium" ? "Active Plan" : "₹0 INR",
            isPaid: true,
          },
        ];

  const rowH = 58;
  rows.forEach((row, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = "#faf8f4";
      ctx.fillRect(M, y, CW, rowH);
    }

    ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = "#1a241f";
    ctx.textAlign = "left";
    ctx.fillText(truncateText(ctx, row.orderId, cols[0].w), cols[0].x, y + 35);

    ctx.fillStyle = "#4b5951";
    ctx.fillText(truncateText(ctx, row.paymentId, cols[1].w), cols[1].x, y + 35);

    ctx.fillStyle = "#1a241f";
    ctx.fillText(truncateText(ctx, row.plan, cols[2].w), cols[2].x, y + 35);
    ctx.fillText(truncateText(ctx, row.date, cols[3].w), cols[3].x, y + 35);

    ctx.fillStyle = row.isPaid ? "#14804A" : "#8a6216";
    ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(truncateText(ctx, row.status, cols[4].w), cols[4].x, y + 35);

    ctx.fillStyle = "#1a241f";
    ctx.font = '700 16px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = "right";
    ctx.fillText(row.amount, cols[5].x, y + 35);
    ctx.textAlign = "left";

    y += rowH;
    ctx.strokeStyle = "#ece6d9";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(W - M, y);
    ctx.stroke();
  });

  // Total summary box
  const totalInr = paidInvoices
    .filter((i) => i.currency.toUpperCase() !== "USD")
    .reduce((acc, i) => acc + i.amountInr, 0);
  const totalUsdCents = paidInvoices
    .filter((i) => i.currency.toUpperCase() === "USD")
    .reduce((acc, i) => acc + i.amountUsdCents, 0);

  const summaryParts: string[] = [];
  if (totalInr > 0) summaryParts.push(`₹${totalInr.toLocaleString("en-IN")} INR`);
  if (totalUsdCents > 0) summaryParts.push(`$${(totalUsdCents / 100).toFixed(2)} USD`);
  const totalLabel = summaryParts.length > 0 ? summaryParts.join(" + ") : "₹0 INR";

  y += 34;
  const sumW = 390;
  const sumX = W - M - sumW;
  drawRoundedRect(ctx, sumX, y, sumW, 88, 12);
  ctx.fillStyle = "#faf7f0";
  ctx.fill();
  ctx.strokeStyle = "#dfd8c8";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#5c6b62";
  ctx.font = '700 14px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("TOTAL PAID", sumX + 24, y + 34);

  ctx.fillStyle = "#173c2a";
  ctx.font = '700 26px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "right";
  ctx.fillText(totalLabel, W - M - 24, y + 66);
  ctx.textAlign = "left";

  // Bottom A4 Footer
  const footerY = H - 84;
  ctx.strokeStyle = "#dfd8c8";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(M, footerY - 26);
  ctx.lineTo(W - M, footerY - 26);
  ctx.stroke();

  ctx.fillStyle = "#5c6b62";
  ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("Sankalp Reader · Private Reading Desk", M, footerY + 4);

  ctx.textAlign = "right";
  ctx.fillText("Support: sankalpreader03@gmail.com", W - M, footerY + 4);
  ctx.textAlign = "left";

  return canvas;
}

function buildA4PdfFromJpeg(
  jpegBytes: Uint8Array,
  imgWidth: number,
  imgHeight: number
): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr("%PDF-1.4\n");

  const offsets: number[] = [];

  // 1: Catalog
  offsets.push(offset);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  offsets.push(offset);
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page (A4 = 595.28 x 841.89 pt)
  offsets.push(offset);
  pushStr(
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
  );

  // 4: Image XObject
  offsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // 5: Content stream
  const contentStream = "q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n";
  offsets.push(offset);
  pushStr(
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );

  // xref
  const xrefOffset = offset;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, "0")} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const blobParts: BlobPart[] = chunks.map((chunk) => {
    const copy = new Uint8Array(chunk.length);
    copy.set(chunk);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: "application/pdf" });
}

export async function downloadPremiumInvoice(): Promise<void> {
  const data = await apiFetch<InvoiceExportResponse>("/api/account/invoice");
  const canvas = await renderInvoiceA4Canvas(data);

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to encode A4 invoice image."))),
      "image/jpeg",
      0.95
    );
  });

  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBlob = buildA4PdfFromJpeg(jpegBytes, canvas.width, canvas.height);

  const url = URL.createObjectURL(pdfBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sankalp-reader-invoice.pdf";
  a.click();
  URL.revokeObjectURL(url);
}
