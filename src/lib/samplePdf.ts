export interface SampleInvoicePdfConfig {
  invoice_number: string;
  vendor_name: string;
  invoice_date: string;
  po_number: string;
  items: Array<{
    sku: string;
    description: string;
    quantity: number;
    unit_price: number;
    total_price: number;
  }>;
  subtotal: number;
  tax_amount: number;
  shipping_amount: number;
  total_amount: number;
}

function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

/**
 * Generates a valid PDF 1.4 document with clean selectable text streams
 * so users can download realistic sample vendor invoices and test drag-and-drop PDF upload.
 */
export function generateSampleInvoicePdfBlob(config: SampleInvoicePdfConfig): Blob {
  const cmds: string[] = [];
  let y = 740;

  const drawText = (text: string, x: number, yPos: number, font: 'F1' | 'F2' = 'F1', size = 10) => {
    cmds.push(`BT /${font} ${size} Tf ${x} ${yPos} Td (${escapePdfText(text)}) Tj ET`);
  };

  drawText(config.vendor_name.toUpperCase(), 50, y, 'F2', 16);
  drawText('VENDOR INVOICE', 420, y, 'F2', 14);
  y -= 20;
  drawText('100 Logistics Way, Industrial Park', 50, y, 'F1', 9);
  drawText(`Invoice: ${config.invoice_number}`, 420, y, 'F2', 10);
  y -= 14;
  drawText(`Vendor: ${config.vendor_name}`, 50, y, 'F1', 9);
  drawText(`Date: ${config.invoice_date}`, 420, y, 'F1', 9);
  y -= 14;
  drawText(`PO Reference: ${config.po_number}`, 420, y, 'F2', 10);

  y -= 28;
  cmds.push(`0.85 0.85 0.85 RG 1 w 50 ${y + 8} m 560 ${y + 8} l S`);
  drawText('Bill To: Your Company Inc. - Accounts Payable Dept', 50, y - 6, 'F1', 10);

  y -= 34;
  drawText('SKU | Description | Qty | Unit Price | Total', 50, y, 'F2', 9);
  y -= 8;
  cmds.push(`0.7 0.7 0.7 RG 1 w 50 ${y} m 560 ${y} l S`);
  y -= 16;

  for (const item of config.items) {
    const rowLine = `${item.sku} | ${item.description} | ${item.quantity} | $${item.unit_price.toFixed(2)} | $${item.total_price.toFixed(2)}`;
    drawText(rowLine, 50, y, 'F1', 9);
    y -= 18;
  }

  y -= 14;
  cmds.push(`0.7 0.7 0.7 RG 1 w 340 ${y + 8} m 560 ${y + 8} l S`);
  y -= 8;
  drawText(`Subtotal: $${config.subtotal.toFixed(2)}`, 400, y, 'F1', 10);
  y -= 15;
  drawText(`Tax: $${config.tax_amount.toFixed(2)}`, 400, y, 'F1', 10);
  y -= 15;
  drawText(`Shipping: $${config.shipping_amount.toFixed(2)}`, 400, y, 'F1', 10);
  y -= 18;
  drawText(`Total: $${config.total_amount.toFixed(2)}`, 400, y, 'F2', 12);

  const streamContent = cmds.join('\n');
  const encoder = new TextEncoder();
  const streamByteLen = encoder.encode(streamContent).length;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }

  const xrefStart = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([encoder.encode(pdf)], { type: 'application/pdf' });
}

export const SAMPLE_CLEAN_PDF_CONFIG: SampleInvoicePdfConfig = {
  invoice_number: 'INV-APEX-9921',
  vendor_name: 'Apex Industrial Supply Co.',
  invoice_date: new Date().toISOString().split('T')[0],
  po_number: 'PO-2024-8841',
  items: [
    { sku: 'STL-BRK-50', description: 'Reinforced Steel Brackets (Heavy Duty)', quantity: 50, unit_price: 15.00, total_price: 750.00 },
    { sku: 'SAF-HLM-20', description: 'ANSI Z89.1 Hard Hats / Helmets', quantity: 20, unit_price: 25.00, total_price: 500.00 },
    { sku: 'GLV-GRIP-10', description: 'Cut-Resistant Work Gloves (10-pack)', quantity: 10, unit_price: 22.50, total_price: 225.00 },
  ],
  subtotal: 1475.00,
  tax_amount: 0.00,
  shipping_amount: 0.00,
  total_amount: 1475.00,
};

export const SAMPLE_OVERCHARGED_PDF_CONFIG: SampleInvoicePdfConfig = {
  invoice_number: 'INV-APEX-OVER-9922',
  vendor_name: 'Apex Industrial Supply Co.',
  invoice_date: new Date().toISOString().split('T')[0],
  po_number: 'PO-2024-8841',
  items: [
    { sku: 'STL-BRK-50', description: 'Reinforced Steel Brackets (Heavy Duty)', quantity: 50, unit_price: 19.00, total_price: 950.00 },
    { sku: 'SAF-HLM-20', description: 'ANSI Z89.1 Hard Hats / Helmets', quantity: 25, unit_price: 25.00, total_price: 625.00 },
    { sku: 'TOOL-DRL-05', description: 'Cordless Rotary Drill 18V (Unapproved)', quantity: 1, unit_price: 295.00, total_price: 295.00 },
  ],
  subtotal: 1870.00,
  tax_amount: 0.00,
  shipping_amount: 0.00,
  total_amount: 1870.00,
};
