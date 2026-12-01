/**
 * Admin CSV Export, Validated CSV Product Import Parser, and PDF Receipt/Invoice Generator
 */

import { jsPDF } from 'jspdf';
import type { Order, SiteSettings } from '../types';

function escapeCsvCell(val: any): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<any>>): void {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * RFC-4180 compliant CSV parser for validated bulk product import.
 */
export function parseCsvText(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const clean = csvText.replace(/^\uFEFF/, '').trim();
  if (!clean) return { headers: [], rows: [] };

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        matrix.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        matrix.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    matrix.push(row);
  }

  if (matrix.length < 2) return { headers: matrix[0] || [], rows: [] };

  const headers = matrix[0].map((h) => h.trim());
  const rows = matrix.slice(1).filter((r) => r.some((c) => c.length > 0)).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

export function generateOrderInvoicePdf(order: Order, settings?: SiteSettings): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const brand = settings?.business_name || 'NotesBazaar';
  const supportEmail = settings?.support_email || 'support@notesbazaar.in';
  const prefix = settings?.invoice_prefix || 'NB-INV';
  const gstin = settings?.tax_gst_number || '';
  const invoiceNo = `${prefix}-${order.id}`;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 92, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(brand, 44, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Digital Educational Notes & Study Materials — Tax / Payment Receipt', 44, 62);
  if (gstin) doc.text(`GSTIN: ${gstin}`, 44, 78);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`RECEIPT #${invoiceNo}`, 551, 44, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Date: ${new Date(order.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 551, 62, { align: 'right' });
  doc.text(`Status: ${String(order.status || '').toUpperCase()}`, 551, 77, { align: 'right' });

  // Billing details
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('BILLED TO', 44, 128);
  doc.text('PAYMENT REFERENCE', 320, 128);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(order.customer_name || order.user_email.split('@')[0] || 'Customer', 44, 146);
  doc.text(order.user_email, 44, 162);
  if (order.uid) doc.text(`Customer ID: ${order.uid}`, 44, 178);

  doc.text(`Order ID: ${order.id}`, 320, 146);
  doc.text(`Payment ID: ${order.payment_id || 'Pending'}`, 320, 162);
  doc.text(`Razorpay Order: ${order.razorpay_order_id || '—'}`, 320, 178);
  doc.text(`Method: ${order.payment_method || 'Razorpay'}`, 320, 194);

  // Table header
  const yStart = 232;
  doc.setFillColor(241, 245, 249);
  doc.rect(44, yStart, 507, 28, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text('DIGITAL PRODUCT DESCRIPTION', 56, yStart + 18);
  doc.text('QTY', 395, yStart + 18);
  doc.text('AMOUNT (INR)', 539, yStart + 18, { align: 'right' });

  // Item row
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(`${order.product_title} (${order.product_id})`, 315);
  doc.text(titleLines, 56, yStart + 48);
  doc.text('1', 402, yStart + 48);
  doc.text(`INR ${Number(order.subtotal ?? order.amount ?? 0).toFixed(2)}`, 539, yStart + 48, { align: 'right' });

  let summaryY = yStart + 58 + titleLines.length * 14;
  doc.setDrawColor(226, 232, 240);
  doc.line(44, summaryY, 551, summaryY);
  summaryY += 22;

  const drawRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11.5 : 10);
    doc.text(label, 340, summaryY);
    doc.text(value, 539, summaryY, { align: 'right' });
    summaryY += 20;
  };

  drawRow('Subtotal', `INR ${Number(order.subtotal ?? order.amount ?? 0).toFixed(2)}`);
  if (Number(order.discount_amount || 0) > 0) {
    drawRow(`Discount (${order.coupon_code || 'Coupon'})`, `- INR ${Number(order.discount_amount).toFixed(2)}`);
  }
  if (Number(order.tip_amount || 0) > 0) {
    drawRow('Creator Support Tip', `INR ${Number(order.tip_amount).toFixed(2)}`);
  }
  doc.line(340, summaryY - 8, 551, summaryY - 8);
  summaryY += 6;
  drawRow('Total Paid', `INR ${Number(order.amount || 0).toFixed(2)}`, true);

  if (order.status === 'refunded') {
    summaryY += 8;
    doc.setTextColor(220, 38, 38);
    doc.setFont('helvetica', 'bold');
    doc.text(`REFUNDED (${String(order.refund_status || 'processed').toUpperCase()}) — Ref: ${order.refund_id || 'N/A'}`, 44, summaryY);
    doc.setTextColor(15, 23, 42);
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Support: ${supportEmail}  •  ${settings?.office_address || 'India'}`, 44, 792);
  doc.text('This is a computer-generated digital receipt from NotesBazaar.', 44, 808);

  doc.save(`NotesBazaar-Receipt-${order.id}.pdf`);
}
