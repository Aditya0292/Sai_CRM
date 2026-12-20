/**
 * Mahalaxmi Agro Agencies — Boxed PDF Generator (English & Marathi)
 * Matches the 5 reference PDF formats:
 * - Sales Bill (English & Marathi)
 * - Customer Account Statement / Khate Utara (English & Marathi)
 * - Purchase Order (Landscape)
 *
 * Uses HTML5 Canvas 2D (for crisp Unicode Devanagari + English rendering)
 * wrapped into a standard PDF 1.4 JPEG-embedded document, with automatic
 * fallback to SimplePDFBuilder in headless Node/test environments.
 */

import { computeSha256 } from './checksum';
import { SimplePDFBuilder } from './pdfBuilder';
import type {
  BillDocumentSnapshot,
  KhateUtaraDocumentSnapshot,
  PurchaseOrderDocumentSnapshot,
} from './types';
import { formatDate } from '@/lib/dates';

export type DocumentLanguage = 'en' | 'mr';

export const FIRM_EN = {
  name: 'SHRI MAHALAXMI AGRO AGENCIES',
  tagline: 'Premium Cattle Feed Suppliers',
  contact: 'Contact: +91 8767301752',
  shortContact: 'Contact: 8767301752',
  address: 'Kolhapur, Maharashtra',
  forSign: 'For Shri Mahalaxmi Agro Agencies',
  authSign: 'Authorized Signature',
  authSignOpt: 'Authorized Signature (Optional)',
};

export const FIRM_MR = {
  name: 'श्री महालक्ष्मी ॲग्रो एजन्सीज',
  tagline: 'प्रीमियम कॅटल फीड सप्लायर्स',
  contact: 'संपर्क : +91 8767301752',
  address: 'कोल्हापूर, महाराष्ट्र',
  forSign: 'श्री महालक्ष्मी ॲग्रो एजन्सीज करिता',
  authSign: 'अधिकृत स्वाक्षरी',
  authSignOpt: 'अधिकृत स्वाक्षरी (ऐच्छिक)',
};

const FONT_FAMILY =
  '"Noto Sans Devanagari", "Nirmala UI", "Mangal", "Segoe UI", Arial, sans-serif';

function formatRs(paise: number, decimals = 2): string {
  const val = (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return val;
}

const ONES_EN = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS_EN = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsEn(n: number): string {
  if (n < 20) return ONES_EN[n] ?? '';
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS_EN[t]}-${ONES_EN[o]}` : (TENS_EN[t] ?? '');
}

export function amountInWordsEn(paise: number): string {
  const n = Math.round(Math.abs(paise) / 100);
  if (n === 0) return 'Rupees Zero Only.';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${twoDigitsEn(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsEn(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsEn(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES_EN[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsEn(rest));

  return `Rupees ${parts.join(' ')} Only.`;
}

const MARATHI_0_TO_99: readonly string[] = [
  'शून्य',
  'एक',
  'दोन',
  'तीन',
  'चार',
  'पाच',
  'सहा',
  'सात',
  'आठ',
  'नऊ',
  'दहा',
  'अकरा',
  'बारा',
  'तेरा',
  'चौदा',
  'पंधरा',
  'सोळा',
  'सतरा',
  'अठरा',
  'एकोणीस',
  'वीस',
  'एकवीस',
  'बावीस',
  'तेवीस',
  'चोवीस',
  'पंचवीस',
  'सव्वीस',
  'सत्तावीस',
  'अठ्ठावीस',
  'एकोणतीस',
  'तीस',
  'एकतीस',
  'बत्तीस',
  'तेहतीस',
  'चौतीस',
  'पस्तीस',
  'छत्तीस',
  'सदतीस',
  'अडतीस',
  'एकोणचाळीस',
  'चाळीस',
  'एक्केचाळीस',
  'बेचाळीस',
  'त्रेचाळीस',
  'चव्वेचाळीस',
  'पंचेचाळीस',
  'सेहेचाळीस',
  'सत्तेचाळीस',
  'अठ्ठेचाळीस',
  'एकोणपन्नास',
  'पन्नास',
  'एक्कावन्न',
  'बावन्न',
  'त्रेपन्न',
  'चोपन्न',
  'पंचावन्न',
  'छप्पन्न',
  'सत्तावन्न',
  'अठ्ठावन्न',
  'एकोणसाठ',
  'साठ',
  'एकसष्ठ',
  'बासष्ठ',
  'त्रेसष्ठ',
  'चौसष्ठ',
  'पासष्ठ',
  'सहासष्ठ',
  'सदुसष्ठ',
  'अडुसष्ठ',
  'एकोणसत्तर',
  'सत्तर',
  'एक्काहत्तर',
  'बाहत्तर',
  'त्र्याहत्तर',
  'चौऱ्याहत्तर',
  'पंच्याहत्तर',
  'शहात्तर',
  'सत्त्याहत्तर',
  'अठ्ठ्याहत्तर',
  'एकोणऐंशी',
  'ऐंशी',
  'एक्क्याऐंशी',
  'ब्याऐंशी',
  'त्र्याऐंशी',
  'चौऱ्याऐंशी',
  'पंच्याऐंशी',
  'शहाऐंशी',
  'सत्त्याऐंशी',
  'अठ्ठ्याऐंशी',
  'एकोणनव्वद',
  'नव्वद',
  'एक्क्याण्णव',
  'ब्याण्णव',
  'त्र्याण्णव',
  'चौऱ्याण्णव',
  'पंच्याण्णव',
  'शहाण्णव',
  'सत्त्याण्णव',
  'अठ्ठ्याण्णव',
  'नव्व्याण्णव',
];

function twoDigitsMr(n: number): string {
  return MARATHI_0_TO_99[n] ?? String(n);
}

export function amountInWordsMr(paise: number): string {
  const n = Math.round(Math.abs(paise) / 100);
  if (n === 0) return 'रुपये शून्य फक्त.';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${twoDigitsMr(crore)} कोटी`);
  if (lakh > 0) parts.push(`${twoDigitsMr(lakh)} लाख`);
  if (thousand > 0) parts.push(`${twoDigitsMr(thousand)} हजार`);
  if (hundred > 0) {
    parts.push(hundred === 1 ? 'एकशे' : `${twoDigitsMr(hundred)}शे`);
  }
  if (rest > 0) parts.push(twoDigitsMr(rest));

  return `रुपये ${parts.join(' ')} फक्त.`;
}

function buildPdfFromJpegPages(
  pages: Array<{ jpegBytes: Uint8Array; widthPx: number; heightPx: number }>,
  landscape = false,
): Uint8Array {
  // A4 in PDF points: 595.28 x 841.89
  const pageW = landscape ? 841.89 : 595.28;
  const pageH = landscape ? 595.28 : 841.89;

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;

  const enc = new TextEncoder();
  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLength += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLength += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object 1: Catalog, Object 2: Pages
  // Each page uses 3 objects: Page, Contents, Image XObject
  const pageObjIds: number[] = [];
  let nextObjId = 3;
  const objectsText: Array<{ id: number; pre: string; bin?: Uint8Array; post?: string }> =
    [];

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]!;
    const pageId = nextObjId++;
    const contentId = nextObjId++;
    const imgId = nextObjId++;
    pageObjIds.push(pageId);

    const streamStr = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im${i} Do\nQ\n`;

    objectsText.push({
      id: pageId,
      pre: `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    });
    objectsText.push({
      id: contentId,
      pre: `${contentId} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`,
    });
    objectsText.push({
      id: imgId,
      pre: `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`,
      bin: p.jpegBytes,
      post: `\nendstream\nendobj\n`,
    });
  }

  // Emit obj 1 & 2 first
  offsets[1] = byteLength;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = byteLength;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`,
  );

  for (const obj of objectsText) {
    offsets[obj.id] = byteLength;
    pushStr(obj.pre);
    if (obj.bin) pushBytes(obj.bin);
    if (obj.post) pushStr(obj.post);
  }

  const xrefOffset = byteLength;
  const totalObjs = nextObjId;
  let xref = `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
  for (let i = 1; i < totalObjs; i++) {
    const off = offsets[i] ?? 0;
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  pushStr(xref);

  const out = new Uint8Array(byteLength);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function createCanvas(landscape = false): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const w = landscape ? 1684 : 1190;
  const h = landscape ? 1190 : 1684;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#111827';
  ctx.fillStyle = '#111827';
  ctx.lineWidth = 2;
  return { canvas, ctx, w, h };
}

function drawBoxedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options?: {
    size?: number;
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
    maxWidth?: number;
  },
) {
  const size = options?.size ?? 20;
  const weight = options?.bold ? 'bold ' : '';
  ctx.font = `${weight}${size}px ${FONT_FAMILY}`;
  ctx.textAlign = options?.align ?? 'left';
  ctx.textBaseline = 'top';
  if (options?.maxWidth) {
    ctx.fillText(text, x, y, options.maxWidth);
  } else {
    ctx.fillText(text, x, y);
  }
}

/**
 * Generate Mahalaxmi Sales Bill PDF (English or Marathi)
 */
export async function generateMahalaxmiBillPdf(
  snapshot: BillDocumentSnapshot,
  lang: DocumentLanguage = 'en',
): Promise<{ bytes: Uint8Array; checksum: string }> {
  const c = createCanvas(false);
  if (!c) {
    // Headless Node fallback
    const doc = new SimplePDFBuilder({
      title: `Sales Bill - ${snapshot.bill.bill_number}`,
    });
    doc.drawText(FIRM_EN.name, doc.margin, doc.getY(), {
      font: 'Helvetica-Bold',
      size: 16,
    });
    const bytes = doc.buildBytes();
    const checksum = await computeSha256(bytes);
    return { bytes, checksum };
  }

  const { canvas, ctx, w } = c;
  const firm = lang === 'mr' ? FIRM_MR : FIRM_EN;
  const m = 64;
  const cw = w - m * 2;
  let y = 70;

  // Header Box
  ctx.strokeRect(m, y, cw, 165);
  drawBoxedText(ctx, firm.name, w / 2, y + 24, { size: 34, bold: true, align: 'center' });
  drawBoxedText(ctx, firm.tagline, w / 2, y + 74, {
    size: 22,
    bold: true,
    align: 'center',
  });
  drawBoxedText(ctx, firm.contact, w / 2, y + 112, {
    size: 21,
    bold: true,
    align: 'center',
  });
  y += 165;

  // Title Bar
  ctx.strokeRect(m, y, cw, 64);
  const titleText = lang === 'mr' ? 'विक्री बिल' : 'SALES BILL';
  drawBoxedText(ctx, titleText, w / 2, y + 18, { size: 26, bold: true, align: 'center' });
  y += 64;

  // Bill To & Bill Info Split Box
  const splitX = m + cw * 0.6;
  ctx.strokeRect(m, y, splitX - m, 150);
  ctx.strokeRect(splitX, y, m + cw - splitX, 150);

  drawBoxedText(ctx, lang === 'mr' ? 'प्रति,' : 'BILL TO', m + 18, y + 20, {
    size: 19,
    bold: true,
  });
  drawBoxedText(ctx, snapshot.customer.name, m + 18, y + 48, { size: 20, bold: true });
  drawBoxedText(
    ctx,
    `${lang === 'mr' ? 'संपर्क' : 'Contact'}: ${snapshot.customer.display_phone}`,
    m + 18,
    y + 80,
    { size: 18 },
  );
  if (snapshot.customer.area) {
    drawBoxedText(
      ctx,
      `${lang === 'mr' ? 'पत्ता' : 'Address'}: ${snapshot.customer.area}`,
      m + 18,
      y + 110,
      { size: 18 },
    );
  }

  drawBoxedText(
    ctx,
    `${lang === 'mr' ? 'बिल क्र. :' : 'Bill No.:'} ${snapshot.bill.bill_number}`,
    splitX + 18,
    y + 42,
    { size: 19, bold: true },
  );
  drawBoxedText(
    ctx,
    `${lang === 'mr' ? 'दिनांक :' : 'Date:'} ${formatDate(snapshot.bill.bill_date)}`,
    splitX + 18,
    y + 78,
    { size: 19 },
  );
  if (snapshot.bill.due_date) {
    drawBoxedText(
      ctx,
      `${lang === 'mr' ? 'फीड अलर्ट :' : 'Feed Alert:'} ${formatDate(snapshot.bill.due_date)}`,
      splitX + 18,
      y + 112,
      { size: 17 },
    );
  }
  y += 150 + 24;

  // Items Table
  const cols = [
    { w: 90, label: lang === 'mr' ? 'अ. क्र.' : 'Sr. No.', align: 'center' as const },
    {
      w: cw - 90 - 160 - 170 - 190,
      label: lang === 'mr' ? 'मालाचे नाव' : 'Product Description',
      align: 'left' as const,
    },
    {
      w: 160,
      label: lang === 'mr' ? 'नग (पोती)' : 'Qty (Bags)',
      align: 'center' as const,
    },
    { w: 170, label: lang === 'mr' ? 'दर (रु.)' : 'Rate (Rs.)', align: 'right' as const },
    {
      w: 190,
      label: lang === 'mr' ? 'रक्कम (रु.)' : 'Amount (Rs.)',
      align: 'right' as const,
    },
  ];

  // Header Row
  let cx = m;
  for (const col of cols) {
    ctx.strokeRect(cx, y, col.w, 60);
    const tx =
      col.align === 'center'
        ? cx + col.w / 2
        : col.align === 'right'
          ? cx + col.w - 14
          : cx + 14;
    drawBoxedText(ctx, col.label, tx, y + 18, { size: 19, bold: true, align: col.align });
    cx += col.w;
  }
  y += 60;

  let totalQty = 0;
  snapshot.items.forEach((item, idx) => {
    const rowH = 56;
    totalQty += Number(item.quantity);
    let rx = m;
    const vals = [
      String(idx + 1),
      item.product_name,
      String(item.quantity),
      formatRs(item.unit_price_paise),
      formatRs(item.total_paise),
    ];
    cols.forEach((col, cIdx) => {
      ctx.strokeRect(rx, y, col.w, rowH);
      const tx =
        col.align === 'center'
          ? rx + col.w / 2
          : col.align === 'right'
            ? rx + col.w - 14
            : rx + 14;
      drawBoxedText(ctx, vals[cIdx] ?? '', tx, y + 17, {
        size: 18,
        align: col.align,
        maxWidth: col.w - 24,
      });
      rx += col.w;
    });
    y += rowH;
  });

  // Total Row
  const totalRowH = 58;
  let txX = m;
  const totalVals = [
    '',
    lang === 'mr' ? 'एकूण' : 'Total',
    String(totalQty),
    '',
    formatRs(snapshot.totals.total_amount_paise),
  ];
  cols.forEach((col, cIdx) => {
    ctx.strokeRect(txX, y, col.w, totalRowH);
    const tx =
      col.align === 'center'
        ? txX + col.w / 2
        : col.align === 'right'
          ? txX + col.w - 14
          : txX + 14;
    drawBoxedText(ctx, totalVals[cIdx] ?? '', tx, y + 18, {
      size: 19,
      bold: true,
      align: col.align,
    });
    txX += col.w;
  });
  y += totalRowH;

  // Amount in Words + Grand Total Box
  const wordsW = cw * 0.6;
  ctx.strokeRect(m, y, wordsW, 115);
  ctx.strokeRect(m + wordsW, y, cw - wordsW, 115);
  drawBoxedText(ctx, lang === 'mr' ? 'रक्कम अक्षरी' : 'Amount in Words', m + 18, y + 24, {
    size: 18,
    bold: true,
  });
  const words =
    lang === 'mr'
      ? amountInWordsMr(snapshot.totals.total_amount_paise)
      : amountInWordsEn(snapshot.totals.total_amount_paise);
  drawBoxedText(ctx, words, m + 18, y + 56, { size: 18, maxWidth: wordsW - 36 });

  drawBoxedText(
    ctx,
    lang === 'mr' ? 'एकूण देय रक्कम' : 'Grand Total',
    m + cw - 20,
    y + 22,
    { size: 24, bold: true, align: 'right' },
  );
  drawBoxedText(
    ctx,
    `${lang === 'mr' ? 'रु.' : 'Rs.'} ${formatRs(snapshot.totals.total_amount_paise)}`,
    m + cw - 20,
    y + 60,
    { size: 26, bold: true, align: 'right' },
  );
  y += 115;

  // Signature Footer Box
  ctx.strokeRect(m, y, cw, 165);
  drawBoxedText(
    ctx,
    lang === 'mr' ? 'आपल्या व्यवहाराबद्दल धन्यवाद!' : 'Thank you for your business!',
    m + 18,
    y + 72,
    { size: 19 },
  );
  drawBoxedText(ctx, firm.forSign, m + cw - 20, y + 26, {
    size: 19,
    bold: true,
    align: 'right',
  });
  drawBoxedText(ctx, firm.authSign, m + cw - 20, y + 115, {
    size: 18,
    align: 'right',
  });

  const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92));
  const pdfBytes = buildPdfFromJpegPages(
    [{ jpegBytes, widthPx: w, heightPx: c.h }],
    false,
  );
  const checksum = await computeSha256(pdfBytes);
  return { bytes: pdfBytes, checksum };
}

/**
 * Generate Mahalaxmi Customer Account Statement / Khate Utara PDF (English or Marathi)
 */
export async function generateMahalaxmiStatementPdf(
  snapshot: KhateUtaraDocumentSnapshot,
  lang: DocumentLanguage = 'en',
): Promise<{ bytes: Uint8Array; checksum: string }> {
  const c = createCanvas(false);
  if (!c) {
    const doc = new SimplePDFBuilder({ title: `Statement - ${snapshot.customer.name}` });
    doc.drawText(FIRM_EN.name, doc.margin, doc.getY(), {
      font: 'Helvetica-Bold',
      size: 16,
    });
    const bytes = doc.buildBytes();
    const checksum = await computeSha256(bytes);
    return { bytes, checksum };
  }

  const { canvas, ctx, w } = c;
  const firm = lang === 'mr' ? FIRM_MR : FIRM_EN;
  const m = 60;
  const cw = w - m * 2;
  let y = 64;

  // Header Box
  ctx.strokeRect(m, y, cw, 155);
  drawBoxedText(ctx, firm.name, w / 2, y + 20, { size: 32, bold: true, align: 'center' });
  drawBoxedText(ctx, firm.tagline, w / 2, y + 66, {
    size: 21,
    bold: true,
    align: 'center',
  });
  drawBoxedText(ctx, firm.contact, w / 2, y + 102, {
    size: 20,
    bold: true,
    align: 'center',
  });
  y += 155;

  // Title Bar
  ctx.strokeRect(m, y, cw, 58);
  drawBoxedText(
    ctx,
    lang === 'mr' ? 'खाते उतारा' : 'CUSTOMER ACCOUNT STATEMENT',
    w / 2,
    y + 15,
    { size: 24, bold: true, align: 'center' },
  );
  y += 58;

  // Customer & Period Split Box
  const splitX = m + cw * 0.58;
  ctx.strokeRect(m, y, splitX - m, 138);
  ctx.strokeRect(splitX, y, m + cw - splitX, 138);
  drawBoxedText(ctx, lang === 'mr' ? 'प्रति,' : 'To,', m + 16, y + 16, {
    size: 18,
    bold: true,
  });
  drawBoxedText(ctx, snapshot.customer.name, m + 16, y + 44, { size: 19, bold: true });
  drawBoxedText(
    ctx,
    `${lang === 'mr' ? 'संपर्क' : 'Contact'}: ${snapshot.customer.display_phone}`,
    m + 16,
    y + 74,
    { size: 17 },
  );
  if (snapshot.customer.area) {
    drawBoxedText(
      ctx,
      `${lang === 'mr' ? 'पत्ता' : 'Address'}: ${snapshot.customer.area}`,
      m + 16,
      y + 102,
      { size: 17 },
    );
  }

  drawBoxedText(
    ctx,
    lang === 'mr' ? 'खाते उताऱ्याचा कालावधी' : 'Statement Period',
    splitX + 16,
    y + 24,
    { size: 18, bold: true },
  );
  drawBoxedText(
    ctx,
    `${lang === 'mr' ? 'दिनांकापासून :' : 'From Date:'} ${formatDate(snapshot.period.from_date)}`,
    splitX + 16,
    y + 56,
    { size: 17 },
  );
  drawBoxedText(
    ctx,
    `${lang === 'mr' ? 'दिनांकापर्यंत :' : 'To Date:'} ${formatDate(snapshot.period.to_date)}`,
    splitX + 16,
    y + 88,
    { size: 17 },
  );
  y += 138 + 20;

  // Ledger Table (7 columns)
  const cols = [
    { w: 120, label: lang === 'mr' ? 'दिनांक' : 'Date', align: 'left' as const },
    {
      w: cw - 120 - 110 - 120 - 140 - 140 - 150,
      label: lang === 'mr' ? 'तपशील / मालाचे नाव' : 'Particulars / Material',
      align: 'left' as const,
    },
    {
      w: 110,
      label: lang === 'mr' ? 'नग (पोती)' : 'Qty (Bags)',
      align: 'center' as const,
    },
    { w: 120, label: lang === 'mr' ? 'दर (रु.)' : 'Rate (Rs.)', align: 'right' as const },
    {
      w: 140,
      label: lang === 'mr' ? 'बिल रक्कम (रु.)' : 'Bill Amount',
      align: 'right' as const,
    },
    {
      w: 140,
      label: lang === 'mr' ? 'जमा रक्कम (रु.)' : 'Payment',
      align: 'right' as const,
    },
    {
      w: 150,
      label: lang === 'mr' ? 'बाकी रक्कम (रु.)' : 'Balance Due',
      align: 'right' as const,
    },
  ];

  let cx = m;
  for (const col of cols) {
    ctx.strokeRect(cx, y, col.w, 56);
    const tx =
      col.align === 'center'
        ? cx + col.w / 2
        : col.align === 'right'
          ? cx + col.w - 10
          : cx + 10;
    drawBoxedText(ctx, col.label, tx, y + 17, {
      size: 16,
      bold: true,
      align: col.align,
      maxWidth: col.w - 16,
    });
    cx += col.w;
  }
  y += 56;

  // Opening Balance row
  const drawRow = (vals: string[], bold = false) => {
    const rowH = 48;
    let rx = m;
    cols.forEach((col, i) => {
      ctx.strokeRect(rx, y, col.w, rowH);
      const tx =
        col.align === 'center'
          ? rx + col.w / 2
          : col.align === 'right'
            ? rx + col.w - 10
            : rx + 10;
      drawBoxedText(ctx, vals[i] ?? '-', tx, y + 14, {
        size: 16,
        bold,
        align: col.align,
        maxWidth: col.w - 16,
      });
      rx += col.w;
    });
    y += rowH;
  };

  drawRow([
    formatDate(snapshot.period.from_date),
    lang === 'mr' ? 'सुरुवातीची बाकी' : 'Opening Balance',
    '-',
    '-',
    '-',
    '-',
    formatRs(snapshot.opening_balance_paise),
  ]);

  const maxRows = Math.min(snapshot.entries.length, 10);
  for (let i = 0; i < maxRows; i++) {
    const entry = snapshot.entries[i]!;
    const label = entry.voucher_number
      ? `${entry.particulars} (${entry.voucher_number})`
      : entry.particulars;
    drawRow([
      formatDate(entry.date),
      label,
      '-',
      '-',
      entry.debit_paise > 0 ? formatRs(entry.debit_paise) : '-',
      entry.credit_paise > 0 ? formatRs(entry.credit_paise) : '-',
      formatRs(entry.running_balance_paise),
    ]);
  }

  // Total Row
  drawRow(
    [
      '',
      lang === 'mr' ? 'एकूण' : 'Total',
      '-',
      '-',
      formatRs(snapshot.total_debit_paise),
      formatRs(snapshot.total_credit_paise),
      formatRs(snapshot.closing_balance_paise),
    ],
    true,
  );
  y += 22;

  // Account Summary Box
  const sumSplit = m + cw * 0.72;
  const drawSummaryRow = (label: string, val: string, bold = false) => {
    const h = 48;
    ctx.strokeRect(m, y, sumSplit - m, h);
    ctx.strokeRect(sumSplit, y, m + cw - sumSplit, h);
    drawBoxedText(ctx, label, m + 16, y + 14, { size: 18, bold });
    drawBoxedText(ctx, val, m + cw - 16, y + 14, { size: 18, bold, align: 'right' });
    y += h;
  };

  drawSummaryRow(
    lang === 'mr' ? 'खात्याचा सारांश' : 'ACCOUNT SUMMARY',
    lang === 'mr' ? 'रक्कम (रु.)' : 'Amount (Rs.)',
    true,
  );
  drawSummaryRow(
    lang === 'mr' ? 'सुरुवातीची बाकी' : 'Opening Balance',
    formatRs(snapshot.opening_balance_paise),
  );
  drawSummaryRow(
    lang === 'mr' ? 'एकूण खरेदी' : 'Total Purchases',
    formatRs(snapshot.total_debit_paise),
  );
  drawSummaryRow(
    lang === 'mr' ? 'एकूण जमा रक्कम' : 'Total Payments Received',
    formatRs(snapshot.total_credit_paise),
  );
  drawSummaryRow(
    lang === 'mr' ? 'अखेरची एकूण बाकी' : 'Closing Outstanding Balance',
    formatRs(snapshot.closing_balance_paise),
    true,
  );
  y += 20;

  // Amount in Words
  ctx.strokeRect(m, y, cw, 86);
  drawBoxedText(
    ctx,
    lang === 'mr' ? 'बाकी रक्कम अक्षरी :' : 'Outstanding Amount in Words:',
    m + 16,
    y + 14,
    { size: 17, bold: true },
  );
  drawBoxedText(
    ctx,
    lang === 'mr'
      ? amountInWordsMr(snapshot.closing_balance_paise)
      : amountInWordsEn(snapshot.closing_balance_paise),
    m + 16,
    y + 46,
    { size: 18 },
  );
  y += 116;

  // Signature Footer
  drawBoxedText(ctx, firm.forSign, m + cw - 10, y, {
    size: 19,
    bold: true,
    align: 'right',
  });
  drawBoxedText(ctx, firm.authSignOpt, m + cw - 10, y + 54, {
    size: 17,
    align: 'right',
  });

  const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92));
  const pdfBytes = buildPdfFromJpegPages(
    [{ jpegBytes, widthPx: w, heightPx: c.h }],
    false,
  );
  const checksum = await computeSha256(pdfBytes);
  return { bytes: pdfBytes, checksum };
}

/**
 * Generate Mahalaxmi Purchase Order PDF (Landscape matching Mahalaxmi_Purchase_Order.pdf)
 */
export async function generateMahalaxmiPurchaseOrderPdf(
  snapshot: PurchaseOrderDocumentSnapshot,
): Promise<{ bytes: Uint8Array; checksum: string }> {
  const c = createCanvas(true);
  if (!c) {
    const doc = new SimplePDFBuilder({
      title: `Purchase Order - ${snapshot.po.order_number}`,
    });
    doc.drawText(FIRM_EN.name, doc.margin, doc.getY(), {
      font: 'Helvetica-Bold',
      size: 16,
    });
    const bytes = doc.buildBytes();
    const checksum = await computeSha256(bytes);
    return { bytes, checksum };
  }

  const { canvas, ctx, w } = c;
  const m = 56;
  const cw = w - m * 2;
  let y = 52;

  // Outer Frame Header
  ctx.strokeRect(m, y, cw, 54);
  drawBoxedText(ctx, FIRM_EN.name, w / 2, y + 12, {
    size: 30,
    bold: true,
    align: 'center',
  });
  y += 54;

  ctx.strokeRect(m, y, cw, 40);
  drawBoxedText(ctx, FIRM_EN.tagline, w / 2, y + 9, {
    size: 20,
    bold: true,
    align: 'center',
  });
  y += 40;

  ctx.strokeRect(m, y, cw, 40);
  drawBoxedText(ctx, FIRM_EN.contact, w / 2, y + 9, {
    size: 19,
    bold: true,
    align: 'center',
  });
  y += 40;

  ctx.strokeRect(m, y, cw, 46);
  drawBoxedText(ctx, 'PURCHASE ORDER', w / 2, y + 10, {
    size: 24,
    bold: true,
    align: 'center',
  });
  y += 46;

  // FROM & TO Boxes
  const half = cw / 2;
  ctx.strokeRect(m, y, half, 120);
  ctx.strokeRect(m + half, y, half, 120);

  drawBoxedText(ctx, 'FROM (Purchaser)', m + 14, y + 12, { size: 18, bold: true });
  drawBoxedText(ctx, 'Shri Mahalaxmi Agro Agencies', m + 14, y + 40, { size: 17 });
  drawBoxedText(ctx, FIRM_EN.shortContact, m + 14, y + 66, { size: 17 });
  drawBoxedText(ctx, FIRM_EN.address, m + 14, y + 92, { size: 17 });

  drawBoxedText(ctx, 'TO (Supplier)', m + half + 14, y + 12, { size: 18, bold: true });
  drawBoxedText(ctx, snapshot.supplier.name, m + half + 14, y + 40, { size: 17 });
  drawBoxedText(
    ctx,
    `Contact: ${snapshot.supplier.phone ?? '—'}`,
    m + half + 14,
    y + 66,
    { size: 17 },
  );
  drawBoxedText(ctx, snapshot.supplier.address ?? '—', m + half + 14, y + 92, {
    size: 17,
    maxWidth: half - 28,
  });
  y += 120;

  // Order No & Date Bar
  ctx.strokeRect(m, y, half, 44);
  ctx.strokeRect(m + half, y, half, 44);
  drawBoxedText(ctx, `Order No.: ${snapshot.po.order_number}`, m + 14, y + 12, {
    size: 18,
    bold: true,
  });
  drawBoxedText(
    ctx,
    `Date: ${formatDate(snapshot.po.order_date)}`,
    m + half + 14,
    y + 12,
    { size: 18, bold: true },
  );
  y += 44 + 18;

  // 9-Column Table matching Mahalaxmi_Purchase_Order.pdf
  const cols = [
    { w: 72, label: 'Sr. No.', align: 'center' as const },
    { w: 210, label: 'Customer Name', align: 'left' as const },
    { w: 170, label: 'Mobile No.', align: 'left' as const },
    { w: 230, label: 'Material Name', align: 'left' as const },
    { w: 120, label: 'Qty (Bags)', align: 'center' as const },
    { w: 175, label: 'Purchase Rate (Rs.)', align: 'right' as const },
    { w: 175, label: 'Selling Rate (Rs.)', align: 'right' as const },
    { w: 210, label: 'Purchase Amount (Rs.)', align: 'right' as const },
    {
      w: cw - (72 + 210 + 170 + 230 + 120 + 175 + 175 + 210),
      label: 'Selling Amount (Rs.)',
      align: 'right' as const,
    },
  ];

  let cx = m;
  for (const col of cols) {
    ctx.strokeRect(cx, y, col.w, 54);
    const tx =
      col.align === 'center'
        ? cx + col.w / 2
        : col.align === 'right'
          ? cx + col.w - 10
          : cx + 10;
    drawBoxedText(ctx, col.label, tx, y + 16, {
      size: 16,
      bold: true,
      align: col.align,
      maxWidth: col.w - 16,
    });
    cx += col.w;
  }
  y += 54;

  let totalBags = 0;
  let totalPurchasePaise = 0;
  let totalSellingPaise = 0;

  snapshot.items.forEach((item, idx) => {
    const rowH = 48;
    const qty = Number(item.quantity);
    const purRate = item.unit_price_paise ?? 0;
    const purAmt = item.total_paise ?? purRate * qty;
    const sellRate = item.selling_rate_paise ?? purRate;
    const sellAmt = item.selling_total_paise ?? sellRate * qty;

    totalBags += qty;
    totalPurchasePaise += purAmt;
    totalSellingPaise += sellAmt;

    const vals = [
      String(idx + 1),
      item.customer_name || item.customer_reference || '—',
      item.customer_mobile || '—',
      item.product_name,
      String(qty),
      formatRs(purRate, 0),
      formatRs(sellRate, 0),
      formatRs(purAmt, 0),
      formatRs(sellAmt, 0),
    ];

    let rx = m;
    cols.forEach((col, i) => {
      ctx.strokeRect(rx, y, col.w, rowH);
      const tx =
        col.align === 'center'
          ? rx + col.w / 2
          : col.align === 'right'
            ? rx + col.w - 10
            : rx + 10;
      drawBoxedText(ctx, vals[i] ?? '', tx, y + 14, {
        size: 16,
        align: col.align,
        maxWidth: col.w - 16,
      });
      rx += col.w;
    });
    y += rowH;
  });

  // TOTAL Row
  const totVals = [
    '',
    'TOTAL',
    '',
    '',
    String(totalBags),
    '',
    '',
    formatRs(totalPurchasePaise, 0),
    formatRs(totalSellingPaise, 0),
  ];
  let txX = m;
  cols.forEach((col, i) => {
    ctx.strokeRect(txX, y, col.w, 50);
    const tx =
      col.align === 'center'
        ? txX + col.w / 2
        : col.align === 'right'
          ? txX + col.w - 10
          : txX + 10;
    drawBoxedText(ctx, totVals[i] ?? '', tx, y + 15, {
      size: 17,
      bold: true,
      align: col.align,
    });
    txX += col.w;
  });
  y += 50 + 20;

  // Bottom Totals Summary Box
  ctx.strokeRect(m, y, half, 54);
  ctx.strokeRect(m + half, y, half, 54);
  drawBoxedText(
    ctx,
    `Total Purchase Amount: Rs. ${formatRs(totalPurchasePaise, 0)}`,
    m + 14,
    y + 16,
    { size: 19, bold: true },
  );
  drawBoxedText(
    ctx,
    `Total Selling Amount: Rs. ${formatRs(totalSellingPaise, 0)}`,
    m + half + 14,
    y + 16,
    { size: 19, bold: true },
  );
  y += 54 + 28;

  // Signature Footer
  drawBoxedText(ctx, FIRM_EN.forSign, m + cw - 10, y, {
    size: 18,
    bold: true,
    align: 'right',
  });
  drawBoxedText(ctx, FIRM_EN.authSign, m + cw - 10, y + 48, {
    size: 17,
    align: 'right',
  });

  const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92));
  const pdfBytes = buildPdfFromJpegPages(
    [{ jpegBytes, widthPx: w, heightPx: c.h }],
    true,
  );
  const checksum = await computeSha256(pdfBytes);
  return { bytes: pdfBytes, checksum };
}

/**
 * Trigger browser PDF download and optionally share / open WhatsApp with formatted message.
 */
export function downloadPdfFile(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function sharePdfOnWhatsApp(options: {
  phone?: string | null;
  message: string;
  pdfBytes: Uint8Array;
  filename: string;
}): Promise<void> {
  const file = new File([options.pdfBytes.buffer as ArrayBuffer], options.filename, {
    type: 'application/pdf',
  });

  // Always download PDF so user has it ready to attach if Web Share isn't available
  if (
    typeof navigator !== 'undefined' &&
    'canShare' in navigator &&
    typeof navigator.share === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        text: options.message,
        title: options.filename,
      });
      return;
    } catch {
      // Fallback to download + wa.me link
    }
  }

  downloadPdfFile(options.pdfBytes, options.filename);
  const digits = (options.phone ?? '').replace(/\D/g, '').slice(-10);
  const waTarget = digits.length === 10 ? `https://wa.me/91${digits}` : 'https://wa.me/';
  const waUrl = `${waTarget}?text=${encodeURIComponent(options.message)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
}
