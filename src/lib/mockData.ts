import { PurchaseOrder, Invoice } from './types';

export const INITIAL_PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    id: 'po-001',
    po_number: 'PO-2024-8841',
    vendor_name: 'Apex Industrial Supply Co.',
    created_at: '2024-11-15T09:00:00Z',
    status: 'OPEN',
    total_amount: 1475.00,
    items: [
      {
        sku: 'STL-BRK-50',
        description: 'Reinforced Steel Brackets (Heavy Duty)',
        quantity: 50,
        unit_price: 15.00,
        total_price: 750.00
      },
      {
        sku: 'SAF-HLM-20',
        description: 'ANSI Z89.1 Hard Hats / Helmets',
        quantity: 20,
        unit_price: 25.00,
        total_price: 500.00
      },
      {
        sku: 'GLV-GRIP-10',
        description: 'Cut-Resistant Work Gloves (10-pack)',
        quantity: 10,
        unit_price: 22.50,
        total_price: 225.00
      }
    ]
  },
  {
    id: 'po-002',
    po_number: 'PO-2024-9120',
    vendor_name: 'Vortex Cloud Solutions',
    created_at: '2024-11-18T14:30:00Z',
    status: 'OPEN',
    total_amount: 600.00,
    items: [
      {
        sku: 'LIC-ENT-01',
        description: 'Vortex Enterprise Monthly Seat License',
        quantity: 12,
        unit_price: 50.00,
        total_price: 600.00
      }
    ]
  }
];

export const INITIAL_INVOICES: Invoice[] = [
  {
    id: 'inv-101',
    invoice_number: 'INV-APEX-771',
    vendor_name: 'Apex Industrial Supply Co.',
    invoice_date: '2024-11-19',
    due_date: '2024-12-19',
    po_number: 'PO-2024-8841',
    currency: 'USD',
    subtotal: 1475.00,
    tax_amount: 0.00,
    shipping_amount: 0.00,
    total_amount: 1475.00,
    status: 'AUTO_APPROVED',
    file_name: 'apex_invoice_771.pdf',
    created_at: '2024-11-20T10:15:00Z',
    line_items: [
      {
        sku: 'STL-BRK-50',
        description: 'Reinforced Steel Brackets (Heavy Duty)',
        quantity: 50,
        unit_price: 15.00,
        total_price: 750.00
      },
      {
        sku: 'SAF-HLM-20',
        description: 'ANSI Z89.1 Hard Hats / Helmets',
        quantity: 20,
        unit_price: 25.00,
        total_price: 500.00
      },
      {
        sku: 'GLV-GRIP-10',
        description: 'Cut-Resistant Work Gloves (10-pack)',
        quantity: 10,
        unit_price: 22.50,
        total_price: 225.00
      }
    ]
  },
  {
    id: 'inv-102',
    invoice_number: 'INV-APEX-890',
    vendor_name: 'Apex Industrial Supply Co.',
    invoice_date: '2024-11-20',
    due_date: '2024-12-20',
    po_number: 'PO-2024-8841',
    currency: 'USD',
    subtotal: 1720.00,
    tax_amount: 0.00,
    shipping_amount: 0.00,
    total_amount: 1720.00,
    status: 'FLAGGED',
    file_name: 'apex_invoice_overcharged_890.pdf',
    created_at: '2024-11-20T11:45:00Z',
    line_items: [
      {
        sku: 'STL-BRK-50',
        description: 'Reinforced Steel Brackets (Heavy Duty)',
        quantity: 50,
        unit_price: 18.50, // Overcharge! PO was 15.00
        total_price: 925.00
      },
      {
        sku: 'SAF-HLM-20',
        description: 'ANSI Z89.1 Hard Hats / Helmets',
        quantity: 20,
        unit_price: 25.00,
        total_price: 500.00
      },
      {
        sku: 'TOOL-DRL-05',
        description: 'Cordless Rotary Drill 18V (Unapproved)', // Unapproved item!
        quantity: 1,
        unit_price: 295.00,
        total_price: 295.00
      }
    ]
  },
  {
    id: 'inv-103',
    invoice_number: 'INV-VORTEX-404',
    vendor_name: 'Vortex Cloud Solutions',
    invoice_date: '2024-11-20',
    due_date: '2024-12-05',
    po_number: 'PO-2024-9120',
    currency: 'USD',
    subtotal: 750.00,
    tax_amount: 0.00,
    shipping_amount: 0.00,
    total_amount: 750.00,
    status: 'FLAGGED',
    file_name: 'vortex_seats_overbilled.pdf',
    created_at: '2024-11-20T12:00:00Z',
    line_items: [
      {
        sku: 'LIC-ENT-01',
        description: 'Vortex Enterprise Monthly Seat License',
        quantity: 15, // Quantity mismatch! PO only approved 12
        unit_price: 50.00,
        total_price: 750.00
      }
    ]
  }
];
