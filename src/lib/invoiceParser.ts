import { ExtractedInvoiceSchema, ExtractedInvoiceInput } from './schema';
import { LineItem } from './types';

function parseMoney(raw: string): number {
  const cleaned = raw.replace(/[$,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

/**
 * Deterministic invoice text parser for structured/semi-structured invoices
 * (handles text extracted from PDFs, CSVs, TXT files, or pasted invoice text).
 */
export function parseInvoiceText(text: string, fallbackFileName = 'uploaded_invoice.txt'): ExtractedInvoiceInput {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  // Try JSON first
  if (text.trim().startsWith('{')) {
    const parsedJson = JSON.parse(text);
    return ExtractedInvoiceSchema.parse(parsedJson);
  }

  let invoice_number = '';
  let vendor_name = '';
  let invoice_date = new Date().toISOString().split('T')[0];
  let due_date: string | undefined;
  let po_number: string | undefined;
  let tax_amount = 0;
  let shipping_amount = 0;
  let subtotal: number | undefined;
  let total_amount: number | undefined;

  const lineItems: LineItem[] = [];

  for (const line of lines) {
    // Key-value metadata extraction
    const invMatch = line.match(/^(?:invoice\s*(?:#|no\.?|number)?)\s*[:#-]\s*([A-Za-z0-9_-]+)/i);
    if (invMatch && !invoice_number) {
      invoice_number = invMatch[1].trim();
      continue;
    }

    const poMatch = line.match(/(?:p\.?o\.?\s*(?:#|no\.?|number|ref(?:erence)?)?)\s*[:#-]\s*([A-Za-z0-9_-]+)/i);
    if (poMatch && !po_number) {
      po_number = poMatch[1].trim();
      continue;
    }

    const vendorMatch = line.match(/^(?:vendor|from|supplier|billed\s*by)\s*[:]\s*(.+)$/i);
    if (vendorMatch && !vendor_name) {
      vendor_name = vendorMatch[1].trim();
      continue;
    }

    const dateMatch = line.match(/^(?:invoice\s*date|date)\s*[:]\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{2,4})/i);
    if (dateMatch) {
      invoice_date = dateMatch[1].trim();
      continue;
    }

    const dueMatch = line.match(/^(?:due\s*date)\s*[:]\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{2,4})/i);
    if (dueMatch) {
      due_date = dueMatch[1].trim();
      continue;
    }

    const subtotalMatch = line.match(/^subtotal\s*[:]\s*\$?\s*([0-9,]+\.?\d*)/i);
    if (subtotalMatch) {
      subtotal = parseMoney(subtotalMatch[1]);
      continue;
    }

    const taxMatch = line.match(/^tax\s*[:]\s*\$?\s*([0-9,]+\.?\d*)/i);
    if (taxMatch) {
      tax_amount = parseMoney(taxMatch[1]);
      continue;
    }

    const shipMatch = line.match(/^(?:shipping|freight|delivery)\s*[:]\s*\$?\s*([0-9,]+\.?\d*)/i);
    if (shipMatch) {
      shipping_amount = parseMoney(shipMatch[1]);
      continue;
    }

    const totalMatch = line.match(/^(?:grand\s*total|total\s*due|amount\s*due|total)\s*[:]\s*\$?\s*([0-9,]+\.?\d*)/i);
    if (totalMatch) {
      total_amount = parseMoney(totalMatch[1]);
      continue;
    }

    // Pipe / CSV / Tab delimited line items:
    // Supports:
    //  - 5+ cols: SKU | Description | Qty | UnitPrice | Total
    //  - 4 cols: Description | Qty | UnitPrice | Total  OR  SKU | Description | Qty | UnitPrice
    if (line.includes('|') || line.includes('\t') || (line.match(/,/g)?.length ?? 0) >= 3) {
      const splitCsvLine = (rawLine: string) => {
        const res: string[] = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < rawLine.length; i++) {
          const ch = rawLine[i];
          if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === ',' && !inQuotes) {
            res.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        res.push(cur.trim());
        return res.filter(Boolean);
      };
      const parts = (line.includes('|') || line.includes('\t'))
        ? line.split(/\||\t/).map(p => p.trim()).filter(Boolean)
        : splitCsvLine(line);
      const isNum = (s: string) => /^[$]?\s*[0-9,]+(?:\.\d+)?$/.test(s);
      if (parts.length >= 4 && !/^(sku|item|description)/i.test(parts[0])) {
        let sku: string | undefined;
        let desc = '';
        let qty = 0;
        let unitPrice = 0;
        let total = 0;

        if (parts.length >= 5 && isNum(parts[parts.length - 1]) && isNum(parts[parts.length - 2]) && isNum(parts[parts.length - 3])) {
          sku = /^[A-Z0-9_-]{3,}$/i.test(parts[0]) ? parts[0] : undefined;
          desc = (sku ? parts.slice(1, parts.length - 3) : parts.slice(0, parts.length - 3)).join(' ');
          qty = Number(parts[parts.length - 3].replace(/[^0-9.]/g, ''));
          unitPrice = parseMoney(parts[parts.length - 2]);
          total = parseMoney(parts[parts.length - 1]);
        } else if (parts.length === 4 && isNum(parts[1]) && isNum(parts[2]) && isNum(parts[3])) {
          desc = parts[0];
          qty = Number(parts[1].replace(/[^0-9.]/g, ''));
          unitPrice = parseMoney(parts[2]);
          total = parseMoney(parts[3]);
        } else if (parts.length === 4 && isNum(parts[2]) && isNum(parts[3])) {
          sku = /^[A-Z0-9_-]{3,}$/i.test(parts[0]) ? parts[0] : undefined;
          desc = sku ? parts[1] : `${parts[0]} ${parts[1]}`;
          qty = Number(parts[2].replace(/[^0-9.]/g, ''));
          unitPrice = parseMoney(parts[3]);
          total = Number((qty * unitPrice).toFixed(2));
        }

        if (Number.isFinite(qty) && qty > 0 && Number.isFinite(unitPrice)) {
          lineItems.push({
            sku,
            description: desc || 'Line Item',
            quantity: qty,
            unit_price: unitPrice,
            total_price: total
          });
          continue;
        }
      }
    }

    // Flexible line format: [SKU] Description  Qty  $UnitPrice  [$Total]
    // e.g. "STL-BRK-50 | Reinforced Steel Brackets | 50 | $15.00 | $750.00" or "50 x $15.00 Steel Brackets"
    const multMatch = line.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*\$?\s*([0-9,]+\.\d{2})\s+(.+?)(?:\s+\$?([0-9,]+\.\d{2}))?$/i);
    if (multMatch) {
      const qty = Number(multMatch[1]);
      const unitPrice = parseMoney(multMatch[2]);
      const desc = multMatch[3].trim();
      const total = multMatch[4] ? parseMoney(multMatch[4]) : Number((qty * unitPrice).toFixed(2));
      lineItems.push({ description: desc, quantity: qty, unit_price: unitPrice, total_price: total });
      continue;
    }

    // Standard space-separated invoice line ending with Qty $Price [$Total]
    const rowMatch = line.match(/^(?:([A-Z0-9]{2,}(?:-[A-Z0-9]+)+)\s+)?(.+?)\s+(\d+(?:\.\d+)?)\s+\$?\s*([0-9,]+\.\d{2})\s+\$?\s*([0-9,]+\.\d{2})$/);
    if (rowMatch && !/subtotal|total|tax|shipping/i.test(rowMatch[2])) {
      lineItems.push({
        sku: rowMatch[1] || undefined,
        description: rowMatch[2].trim(),
        quantity: Number(rowMatch[3]),
        unit_price: parseMoney(rowMatch[4]),
        total_price: parseMoney(rowMatch[5]),
      });
    }
  }

  // Fallback vendor name from first non-metadata line if not explicitly tagged
  if (!vendor_name) {
    const candidate = lines.find(
      l => !/invoice|bill\s*to|date|po\s*#|subtotal|tax|total|description|sku/i.test(l) && l.length > 2 && l.length < 70
    );
    vendor_name = candidate || 'Uploaded Vendor';
  }

  if (!invoice_number) {
    const inlineInv = text.match(/\bINV[-_A-Z0-9]{3,}\b/i);
    invoice_number = inlineInv ? inlineInv[0].toUpperCase() : `INV-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  if (!po_number) {
    const inlinePo = text.match(/\bPO[-_A-Z0-9]{3,}\b/i);
    if (inlinePo) po_number = inlinePo[0].toUpperCase();
  }

  if (lineItems.length === 0) {
    throw new Error(
      `Could not detect any structured line items in "${fallbackFileName}". Try adding line items in the format "SKU | Description | Qty | $UnitPrice | $Total", uploading a JSON/sample PDF, or configuring a Gemini API key for multimodal OCR.`
    );
  }

  return ExtractedInvoiceSchema.parse({
    invoice_number,
    vendor_name,
    invoice_date,
    due_date,
    po_number,
    currency: 'USD',
    subtotal,
    tax_amount,
    shipping_amount,
    total_amount,
    line_items: lineItems,
  });
}
