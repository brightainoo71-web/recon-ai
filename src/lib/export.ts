import { Invoice } from './types';

function toCSVRow(invoice: Invoice, item: Invoice['line_items'][number]): string {
  return [
    `"${invoice.invoice_number.replace(/"/g, '""')}"`,
    `"${invoice.vendor_name.replace(/"/g, '""')}"`,
    invoice.invoice_date,
    invoice.due_date || '',
    invoice.po_number || '',
    `"${(item.sku || '').replace(/"/g, '""')}"`,
    `"${item.description.replace(/"/g, '""')}"`,
    item.quantity,
    item.unit_price.toFixed(2),
    item.total_price.toFixed(2),
    invoice.subtotal.toFixed(2),
    invoice.tax_amount.toFixed(2),
    invoice.shipping_amount.toFixed(2),
    invoice.total_amount.toFixed(2),
    invoice.status
  ].join(',');
}

const CSV_HEADERS = [
  'Invoice Number',
  'Vendor Name',
  'Invoice Date',
  'Due Date',
  'PO Number',
  'Line SKU',
  'Line Description',
  'Quantity',
  'Unit Price',
  'Line Total',
  'Invoice Subtotal',
  'Invoice Tax',
  'Invoice Shipping',
  'Invoice Grand Total',
  'Reconciliation Status'
].join(',');

export function exportInvoiceToCSV(invoice: Invoice): string {
  const rows = invoice.line_items.map(item => toCSVRow(invoice, item));
  return [CSV_HEADERS, ...rows].join('\n');
}

export function exportBatchInvoicesToCSV(invoices: Invoice[]): string {
  const rows = invoices.flatMap(inv => inv.line_items.map(item => toCSVRow(inv, item)));
  return [CSV_HEADERS, ...rows].join('\n');
}

export function exportInvoiceToQuickBooksJSON(invoice: Invoice) {
  return {
    DocNumber: invoice.invoice_number,
    TxnDate: invoice.invoice_date,
    DueDate: invoice.due_date || undefined,
    VendorRef: {
      name: invoice.vendor_name
    },
    CurrencyRef: {
      value: invoice.currency || 'USD'
    },
    Line: invoice.line_items.map(item => ({
      DetailType: 'ItemBasedExpenseLineDetail',
      Amount: Number(item.total_price.toFixed(2)),
      ItemBasedExpenseLineDetail: {
        ItemRef: {
          name: item.sku || item.description
        },
        UnitPrice: Number(item.unit_price.toFixed(2)),
        Qty: item.quantity
      },
      Description: item.description
    })),
    TotalAmt: Number(invoice.total_amount.toFixed(2)),
    PrivateNote: `Reconciled via ReconAI against PO ${invoice.po_number || 'N/A'} (${invoice.status})`
  };
}

export function exportBatchQuickBooksJSON(invoices: Invoice[]) {
  return {
    BatchItemRequest: invoices.map((inv, idx) => ({
      bId: `bill_${idx + 1}`,
      operation: 'create',
      Bill: exportInvoiceToQuickBooksJSON(inv)
    }))
  };
}
