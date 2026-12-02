'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileSpreadsheet,
  Plus,
  ArrowLeft,
  Trash2,
  CheckCircle2,
  Pencil,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Ban,
  X,
} from 'lucide-react';
import { PurchaseOrder, LineItem, Invoice } from '@/lib/types';
import { useRecon } from '@/context/ReconContext';

const ORDER_FIELD_CLASS = 'min-h-11 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-base text-white focus:border-indigo-500 focus:outline-none sm:text-sm';
const ITEM_FIELD_CLASS = 'min-h-11 w-full rounded border border-slate-800 bg-slate-900 px-2 py-2 text-base text-white focus:border-indigo-500 focus:outline-none sm:text-sm';

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const {
    purchaseOrders,
    invoices,
    addPurchaseOrder,
    updatePurchaseOrder,
    deletePurchaseOrder,
    addInvoice,
  } = useRecon();

  const [showModal, setShowModal] = useState(false);
  const [editingPO, setEditingPO] = useState<PurchaseOrder | null>(null);

  // PO form state
  const [poNumber, setPoNumber] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [status, setStatus] = useState<PurchaseOrder['status']>('OPEN');
  const [items, setItems] = useState<LineItem[]>([
    { sku: '', description: '', quantity: 1, unit_price: 0, total_price: 0 },
  ]);

  const openCreateModal = () => {
    setEditingPO(null);
    setPoNumber(`PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`);
    setVendorName('');
    setStatus('OPEN');
    setItems([{ sku: '', description: '', quantity: 1, unit_price: 0, total_price: 0 }]);
    setShowModal(true);
  };

  const openEditModal = (po: PurchaseOrder) => {
    setEditingPO(po);
    setPoNumber(po.po_number);
    setVendorName(po.vendor_name);
    setStatus(po.status);
    setItems(po.items.map(i => ({ ...i })));
    setShowModal(true);
  };

  const handleAddItemRow = () => {
    setItems(prev => [
      ...prev,
      { sku: '', description: '', quantity: 1, unit_price: 0, total_price: 0 },
    ]);
  };

  const handleItemChange = (index: number, field: keyof LineItem, value: string | number) => {
    setItems(prev => {
      const updated = [...prev];
      const item = { ...updated[index], [field]: value };

      if (field === 'quantity' || field === 'unit_price') {
        const q = Number(field === 'quantity' ? value : item.quantity) || 0;
        const p = Number(field === 'unit_price' ? value : item.unit_price) || 0;
        item.total_price = Number((q * p).toFixed(2));
      }
      updated[index] = item;
      return updated;
    });
  };

  const handleRemoveRow = (index: number) => {
    if (items.length > 1) {
      setItems(prev => prev.filter((_, i) => i !== index));
    }
  };

  const handleSavePO = (e: React.FormEvent) => {
    e.preventDefault();
    if (!poNumber.trim() || !vendorName.trim()) return;

    const normalizedItems = items.map(item => {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unit_price) || 0;
      return {
        sku: item.sku?.trim() || undefined,
        description: item.description.trim(),
        quantity: qty,
        unit_price: price,
        total_price: Number((qty * price).toFixed(2)),
      };
    });

    const totalAmount = Number(
      normalizedItems.reduce((sum, item) => sum + item.total_price, 0).toFixed(2)
    );

    if (editingPO) {
      updatePurchaseOrder(editingPO.id, {
        ...editingPO,
        po_number: poNumber.trim().toUpperCase(),
        vendor_name: vendorName.trim(),
        status,
        total_amount: totalAmount,
        items: normalizedItems,
      });
    } else {
      const newPO: PurchaseOrder = {
        id: `po-${Date.now()}`,
        po_number: poNumber.trim().toUpperCase(),
        vendor_name: vendorName.trim(),
        created_at: new Date().toISOString(),
        status,
        total_amount: totalAmount,
        items: normalizedItems,
      };
      addPurchaseOrder(newPO);
    }

    setShowModal(false);
  };

  const handleGenerateTestInvoice = (po: PurchaseOrder, mode: 'clean' | 'overcharged') => {
    const lineItems: LineItem[] = po.items.map((item, idx) => {
      if (mode === 'overcharged' && idx === 0) {
        const bumpedPrice = Number((item.unit_price + 3.5).toFixed(2));
        return {
          ...item,
          unit_price: bumpedPrice,
          total_price: Number((item.quantity * bumpedPrice).toFixed(2)),
        };
      }
      return { ...item };
    });

    if (mode === 'overcharged') {
      lineItems.push({
        sku: 'EXTRA-FEE-99',
        description: 'Unapproved Rush Handling Surcharge',
        quantity: 1,
        unit_price: 85.0,
        total_price: 85.0,
      });
    }

    const subtotal = Number(lineItems.reduce((s, i) => s + i.total_price, 0).toFixed(2));
    const testInvoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoice_number: `INV-${mode === 'clean' ? 'OK' : 'ERR'}-${Math.floor(1000 + Math.random() * 9000)}`,
      vendor_name: po.vendor_name,
      invoice_date: new Date().toISOString().split('T')[0],
      po_number: po.po_number,
      currency: 'USD',
      subtotal,
      tax_amount: 0,
      shipping_amount: 0,
      total_amount: subtotal,
      line_items: lineItems,
      status: 'PENDING',
      file_name: `${po.po_number.toLowerCase()}_${mode}.pdf`,
      extraction_source: 'demo',
      created_at: new Date().toISOString(),
    };

    const saved = addInvoice(testInvoice);
    router.push(`/reconcile/${saved.id}`);
  };

  return (
    <div className="min-w-0 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link href="/" className="flex min-h-11 items-center gap-1 transition-colors hover:text-white sm:min-h-0">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Purchase Order Vault
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            The source of truth: authorized vendor agreements, quantities, and unit prices that incoming invoices must match.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Purchase Order
        </button>
      </div>

      {/* PO Cards */}
      <div className="space-y-6">
        {purchaseOrders.map(po => {
          const linkedInvoices = invoices.filter(
            inv => (inv.po_number || '').trim().toLowerCase() === po.po_number.trim().toLowerCase()
          );

          return (
            <div
              key={po.id}
              className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm"
            >
              {/* Header info */}
              <div className="flex flex-col justify-between gap-4 border-b border-slate-800 bg-slate-950/60 p-4 sm:p-5 lg:flex-row lg:items-center">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-base font-bold text-white [overflow-wrap:anywhere]">
                        {po.po_number}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 border ${
                          po.status === 'CANCELLED'
                            ? 'bg-red-500/10 text-red-400 border-red-500/20'
                            : po.status === 'FULFILLED'
                            ? 'bg-sky-500/10 text-sky-300 border-sky-500/20'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        }`}
                      >
                        {po.status === 'CANCELLED' ? (
                          <Ban className="w-3 h-3" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {po.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400 [overflow-wrap:anywhere]">
                      Vendor: <strong className="text-slate-200">{po.vendor_name}</strong>
                    </div>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end">
                  <div className="text-left [overflow-wrap:anywhere] lg:mr-2 lg:text-right">
                    <div className="text-[11px] text-slate-400">Approved PO Budget</div>
                    <div className="text-xl font-bold text-emerald-400 font-mono">
                      ${po.total_amount.toFixed(2)}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                    <button
                      onClick={() => handleGenerateTestInvoice(po, 'clean')}
                      title="Generate a matching invoice and inspect it in Studio"
                      className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-600/20 px-2 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30 sm:px-2.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      Test Match
                    </button>
                    <button
                      onClick={() => handleGenerateTestInvoice(po, 'overcharged')}
                      title="Generate an overbilled invoice against this PO and inspect in Studio"
                      className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-amber-500/30 bg-amber-600/20 px-2 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-600/30 sm:px-2.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Test Overcharge
                    </button>
                    <button
                      onClick={() => openEditModal(po)}
                      title="Edit Purchase Order"
                      aria-label={`Edit purchase order ${po.po_number}`}
                      className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 p-2 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span className="sm:sr-only">Edit</span>
                    </button>
                    <button
                      onClick={() => deletePurchaseOrder(po.id)}
                      title="Delete Purchase Order"
                      aria-label={`Delete purchase order ${po.po_number}`}
                      className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 p-2 text-xs font-medium text-slate-300 hover:bg-red-950/60 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="sm:sr-only">Delete</span>
                    </button>
                  </div>
                </div>
              </div>

              <ul aria-label="Authorized line items" className="divide-y divide-slate-800 px-4 sm:px-5 md:hidden">
                {po.items.map((item, idx) => (
                  <li key={idx} className="space-y-2 py-3 [overflow-wrap:anywhere]">
                    <div>
                      <p className="text-sm font-semibold text-white">{item.description}</p>
                      <p className="font-mono text-xs text-indigo-300">{item.sku || 'N/A'}</p>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <dt className="text-slate-400">Qty</dt>
                        <dd className="mt-0.5 font-mono text-slate-200">{item.quantity}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Unit price</dt>
                        <dd className="mt-0.5 font-mono text-slate-200">${item.unit_price.toFixed(2)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Line budget</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-white">${item.total_price.toFixed(2)}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/30 text-slate-400 uppercase tracking-wider border-b border-slate-800/60">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">SKU / Code</th>
                      <th className="px-5 py-2.5 font-semibold">Description</th>
                      <th className="px-5 py-2.5 font-semibold text-right">Approved Qty</th>
                      <th className="px-5 py-2.5 font-semibold text-right">Approved Unit Price</th>
                      <th className="px-5 py-2.5 font-semibold text-right">Line Budget</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40 text-slate-300">
                    {po.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/30 transition-colors">
                        <td className="px-5 py-3 font-mono text-indigo-300">
                          {item.sku || 'N/A'}
                        </td>
                        <td className="px-5 py-3 font-medium text-white">{item.description}</td>
                        <td className="px-5 py-3 text-right font-mono">{item.quantity}</td>
                        <td className="px-5 py-3 text-right font-mono">
                          ${item.unit_price.toFixed(2)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-white">
                          ${item.total_price.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Linked Invoices Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 bg-slate-950/40 px-4 py-3 text-xs sm:px-5">
                <span className="text-slate-400 font-medium">
                  Matched Invoices ({linkedInvoices.length}):
                </span>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {linkedInvoices.length === 0 ? (
                    <span className="text-slate-500 italic">
                      No invoices billed against this PO yet. Click &ldquo;Test Match&rdquo; or &ldquo;Test Overcharge&rdquo; above to try it.
                    </span>
                  ) : (
                    linkedInvoices.map(inv => (
                      <Link
                        key={inv.id}
                        href={`/reconcile/${inv.id}`}
                        className={`inline-flex min-h-11 min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors md:min-h-0 md:text-[11px] ${
                          inv.status === 'FLAGGED'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                            : inv.status === 'SYNCED'
                            ? 'bg-sky-500/10 border-sky-500/30 text-sky-300 hover:bg-sky-500/20'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                        }`}
                      >
                        <span className="font-mono [overflow-wrap:anywhere]">{inv.invoice_number}</span>
                        <span className="[overflow-wrap:anywhere]">(${inv.total_amount.toFixed(2)})</span>
                        <ArrowRight className="w-3 h-3 shrink-0" />
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {purchaseOrders.length === 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center text-slate-400 text-sm">
            No Purchase Orders in the vault yet. Click &ldquo;Add Purchase Order&rdquo; to create one.
          </div>
        )}
      </div>

      {/* Add / Edit PO Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="purchase-order-form-title"
            onKeyDown={e => {
              if (e.key === 'Escape') setShowModal(false);
            }}
            className="w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] space-y-4 overflow-y-auto overscroll-contain rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:space-y-6 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <h3 id="purchase-order-form-title" className="flex min-w-0 items-center gap-2 text-lg font-bold text-white [overflow-wrap:anywhere]">
                <FileSpreadsheet className="w-5 h-5 shrink-0 text-emerald-400" />
                {editingPO ? `Edit ${editingPO.po_number}` : 'Add New Purchase Order'}
              </h3>
              <button
                type="button"
                autoFocus
                onClick={() => setShowModal(false)}
                aria-label="Close purchase order form"
                className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePO} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block min-w-0 space-y-1 text-xs font-semibold text-slate-300">
                  <span className="block">PO Number *</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PO-2026-9900"
                    value={poNumber}
                    onChange={e => setPoNumber(e.target.value)}
                    className={`${ORDER_FIELD_CLASS} font-mono font-normal`}
                  />
                </label>

                <label className="block min-w-0 space-y-1 text-xs font-semibold text-slate-300">
                  <span className="block">Vendor Name *</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Apex Industrial Supply Co."
                    value={vendorName}
                    onChange={e => setVendorName(e.target.value)}
                    className={`${ORDER_FIELD_CLASS} font-normal`}
                  />
                </label>

                <label className="block min-w-0 space-y-1 text-xs font-semibold text-slate-300">
                  <span className="block">PO Status</span>
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as PurchaseOrder['status'])}
                    className={`${ORDER_FIELD_CLASS} font-normal`}
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="FULFILLED">FULFILLED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </label>
              </div>

              {/* Items row editor */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-300">
                    Authorized Line Items
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddItemRow}
                    className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Row
                  </button>
                </div>

                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-2 items-end gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs md:grid-cols-12"
                    >
                      <label className="col-span-2 min-w-0 space-y-1 text-slate-300 md:col-span-3">
                        <span className="block">SKU</span>
                        <input
                          type="text"
                          placeholder="SKU"
                          value={item.sku || ''}
                          onChange={e => handleItemChange(idx, 'sku', e.target.value)}
                          className={`${ITEM_FIELD_CLASS} font-mono`}
                        />
                      </label>
                      <label className="col-span-2 min-w-0 space-y-1 text-slate-300 md:col-span-4">
                        <span className="block">Description</span>
                        <input
                          type="text"
                          required
                          placeholder="Description"
                          value={item.description}
                          onChange={e => handleItemChange(idx, 'description', e.target.value)}
                          className={ITEM_FIELD_CLASS}
                        />
                      </label>
                      <label className="min-w-0 space-y-1 text-slate-300 md:col-span-2">
                        <span className="block">Qty</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="1"
                          required
                          placeholder="Qty"
                          value={item.quantity}
                          onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                          className={`${ITEM_FIELD_CLASS} text-right font-mono`}
                        />
                      </label>
                      <label className="min-w-0 space-y-1 text-slate-300 md:col-span-2">
                        <span className="block">Unit price</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          required
                          placeholder="Price"
                          value={item.unit_price}
                          onChange={e => handleItemChange(idx, 'unit_price', e.target.value)}
                          className={`${ITEM_FIELD_CLASS} text-right font-mono`}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        disabled={items.length <= 1}
                        aria-label={`Remove line item ${idx + 1}`}
                        className="col-span-2 grid min-h-11 min-w-11 place-items-center justify-self-end rounded-lg text-slate-500 hover:bg-red-950/40 hover:text-red-400 disabled:opacity-30 md:col-span-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total calculation & Buttons */}
              <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm [overflow-wrap:anywhere]">
                  <span className="text-slate-400">Total PO Value: </span>
                  <strong className="text-emerald-400 font-mono text-base">
                    ${items.reduce((sum, item) => sum + item.total_price, 0).toFixed(2)}
                  </strong>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="min-h-11 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-11 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    {editingPO ? 'Save Changes' : 'Save to Vault'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
