export type DocumentStatus = 'PENDING' | 'AUTO_APPROVED' | 'FLAGGED' | 'SYNCED';

export interface LineItem {
  id?: string;
  sku?: string;
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  vendor_name: string;
  created_at: string;
  status: 'OPEN' | 'FULFILLED' | 'CANCELLED';
  total_amount: number;
  items: LineItem[];
}

export type DiscrepancyType =
  | 'PRICE_MISMATCH'
  | 'QUANTITY_MISMATCH'
  | 'UNKNOWN_ITEM'
  | 'MATH_ERROR'
  | 'PO_NOT_FOUND';

export type DiscrepancySeverity = 'WARNING' | 'BLOCKING';

export interface Discrepancy {
  id: string;
  type: DiscrepancyType;
  severity: DiscrepancySeverity;
  message: string;
  expected?: string | number;
  actual?: string | number;
  line_index?: number;
  po_item?: LineItem;
}

export interface ReconciliationResult {
  status: DocumentStatus;
  discrepancies: Discrepancy[];
  total_variance: number;
  matched_po?: PurchaseOrder;
}

export interface InvoiceSnapshot {
  po_number?: string;
  subtotal: number;
  tax_amount: number;
  shipping_amount: number;
  total_amount: number;
  line_items: LineItem[];
}

export interface Invoice {
  id: string;
  invoice_number: string;
  vendor_name: string;
  invoice_date: string;
  due_date?: string;
  po_number?: string;
  currency: string;
  subtotal: number;
  tax_amount: number;
  shipping_amount: number;
  total_amount: number;
  line_items: LineItem[];
  status: DocumentStatus;
  file_name: string;
  file_url?: string;
  file_type?: string;
  extraction_source?: 'demo' | 'gemini_ai' | 'local_parser' | 'manual';
  notes?: string;
  approved_at?: string;
  created_at: string;
  original_snapshot?: InvoiceSnapshot;
  reconciliation?: ReconciliationResult;
}

export interface ReconSettings {
  priceToleranceDollar: number;
  allowPartialQuantity: boolean;
  geminiApiKey?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  invoice_id?: string;
  po_id?: string;
  action: string;
  details: string;
}
