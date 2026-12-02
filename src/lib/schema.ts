import { z } from 'zod';

/**
 * Strict JSON schema enforced on extracted vendor invoices (from Gemini AI or local parser)
 * before handing off to the deterministic reconciliation engine.
 */
export const ExtractedLineItemSchema = z.object({
  sku: z.string().optional().nullable().transform(val => val || undefined),
  description: z.string().min(1, 'Line item description is required'),
  quantity: z.coerce.number().nonnegative(),
  unit_price: z.coerce.number().nonnegative(),
  total_price: z.coerce.number().nonnegative().optional(),
}).transform(item => ({
  ...item,
  total_price: item.total_price !== undefined
    ? Number(item.total_price.toFixed(2))
    : Number((item.quantity * item.unit_price).toFixed(2)),
}));

export const ExtractedInvoiceSchema = z.object({
  invoice_number: z.string().min(1).default(() => `INV-${Math.floor(1000 + Math.random() * 9000)}`),
  vendor_name: z.string().min(1, 'Vendor name is required'),
  invoice_date: z.string().min(1).default(() => new Date().toISOString().split('T')[0]),
  due_date: z.string().optional().nullable().transform(val => val || undefined),
  po_number: z.string().optional().nullable().transform(val => val || undefined),
  currency: z.string().default('USD'),
  subtotal: z.coerce.number().nonnegative().optional(),
  tax_amount: z.coerce.number().nonnegative().default(0),
  shipping_amount: z.coerce.number().nonnegative().default(0),
  total_amount: z.coerce.number().nonnegative().optional(),
  line_items: z.array(ExtractedLineItemSchema).min(1, 'At least one line item is required'),
}).transform(inv => {
  const computedSubtotal = Number(
    inv.line_items.reduce((sum, item) => sum + item.total_price, 0).toFixed(2)
  );
  const subtotal = inv.subtotal !== undefined ? Number(inv.subtotal.toFixed(2)) : computedSubtotal;
  const total_amount = inv.total_amount !== undefined
    ? Number(inv.total_amount.toFixed(2))
    : Number((subtotal + inv.tax_amount + inv.shipping_amount).toFixed(2));

  return {
    ...inv,
    subtotal,
    total_amount,
  };
});

export type ExtractedInvoiceInput = z.infer<typeof ExtractedInvoiceSchema>;
