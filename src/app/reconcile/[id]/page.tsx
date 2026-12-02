'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Download,
  FileText,
  ShieldCheck,
  ExternalLink,
  Check,
  RefreshCw,
  Trash2,
  Plus,
  RotateCcw,
  Wrench,
  Copy,
  Eye,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { LineItem, Discrepancy } from '@/lib/types';
import { useRecon } from '@/context/ReconContext';
import { exportInvoiceToCSV, exportInvoiceToQuickBooksJSON } from '@/lib/export';

export default function ReconcileStudioPage() {
  const params = useParams();
  const router = useRouter();
  const invoiceId = params.id as string;

  const {
    invoices,
    purchaseOrders,
    hydrated,
    updateInvoice,
    resetInvoiceToOriginal,
    approveAndSyncInvoice,
  } = useRecon();

  const invoice = invoices.find(i => i.id === invoiceId) || null;
  const nextFlaggedInvoice = invoices.find(
    i => i.id !== invoiceId && i.status === 'FLAGGED'
  );

  const [isSavedToast, setIsSavedToast] = useState(false);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [showOverridePrompt, setShowOverridePrompt] = useState(false);
  const [overrideNote, setOverrideNote] = useState('');
  const [showPoItems, setShowPoItems] = useState(true);
  const [previewTab, setPreviewTab] = useState<'file' | 'structured'>('structured');
  const [mobilePanel, setMobilePanel] = useState<'editor' | 'source'>('editor');
  const [showMobileIssues, setShowMobileIssues] = useState(false);
  const [showMobileDetails, setShowMobileDetails] = useState(false);

  useEffect(() => {
    setMobilePanel('editor');
    setShowMobileIssues(false);
    setShowMobileDetails(false);
  }, [invoiceId]);

  useEffect(() => {
    if (invoice?.file_url) {
      setPreviewTab('file');
    } else {
      setPreviewTab('structured');
    }
  }, [invoice?.id, invoice?.file_url]);

  if (!hydrated && !invoice) {
    return (
      <div className="py-20 text-center text-slate-400">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-400 mb-3" />
        Loading Reconciliation Studio...
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="py-20 text-center space-y-4">
        <div className="text-lg font-bold text-white">Invoice not found</div>
        <p className="text-sm text-slate-400">
          This invoice may have been removed or cleared from local session storage.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
      </div>
    );
  }

  const matchedPO = invoice.reconciliation?.matched_po || null;
  const discrepancies = invoice.reconciliation?.discrepancies || [];
  const blockingDiscrepancies = discrepancies.filter(d => d.severity === 'BLOCKING');
  const isApprovedOrSynced = invoice.status === 'AUTO_APPROVED' || invoice.status === 'SYNCED';

  const originalDoc = invoice.original_snapshot || {
    po_number: invoice.po_number,
    subtotal: invoice.subtotal,
    tax_amount: invoice.tax_amount,
    shipping_amount: invoice.shipping_amount,
    total_amount: invoice.total_amount,
    line_items: invoice.line_items,
  };

  const savingsCaught = Number((originalDoc.total_amount - invoice.total_amount).toFixed(2));
  const hasEdits =
    Math.abs(originalDoc.total_amount - invoice.total_amount) > 0.009 ||
    originalDoc.line_items.length !== invoice.line_items.length ||
    (originalDoc.po_number || '') !== (invoice.po_number || '');

  const recomputeTotals = (
    lines: LineItem[],
    tax = invoice.tax_amount,
    shipping = invoice.shipping_amount
  ) => {
    const subtotal = Number(lines.reduce((sum, itm) => sum + itm.total_price, 0).toFixed(2));
    const total = Number((subtotal + tax + shipping).toFixed(2));
    return { subtotal, total };
  };

  // Line item editing
  const handleLineItemChange = (index: number, field: keyof LineItem, value: string | number) => {
    updateInvoice(invoice.id, prev => {
      const updatedLines = [...prev.line_items];
      const current = { ...updatedLines[index] };

      if (field === 'quantity' || field === 'unit_price') {
        const numVal = Number(value);
        const safeNum = Number.isFinite(numVal) ? numVal : 0;
        if (field === 'quantity') current.quantity = safeNum;
        if (field === 'unit_price') current.unit_price = safeNum;
        current.total_price = Number((current.quantity * current.unit_price).toFixed(2));
      } else if (field === 'sku') {
        current.sku = String(value);
      } else if (field === 'description') {
        current.description = String(value);
      }

      updatedLines[index] = current;
      const { subtotal, total } = recomputeTotals(
        updatedLines,
        prev.tax_amount,
        prev.shipping_amount
      );
      return {
        ...prev,
        line_items: updatedLines,
        subtotal,
        total_amount: total,
      };
    });
  };

  const handleAddLineItem = () => {
    updateInvoice(invoice.id, prev => {
      const updatedLines = [
        ...prev.line_items,
        { sku: '', description: 'New Line Item', quantity: 1, unit_price: 0, total_price: 0 },
      ];
      const { subtotal, total } = recomputeTotals(
        updatedLines,
        prev.tax_amount,
        prev.shipping_amount
      );
      return {
        ...prev,
        line_items: updatedLines,
        subtotal,
        total_amount: total,
      };
    });
  };

  const handleRemoveLineItem = (index: number) => {
    updateInvoice(invoice.id, prev => {
      const updatedLines = prev.line_items.filter((_, idx) => idx !== index);
      const { subtotal, total } = recomputeTotals(
        updatedLines,
        prev.tax_amount,
        prev.shipping_amount
      );
      return {
        ...prev,
        line_items: updatedLines,
        subtotal,
        total_amount: total,
      };
    });
  };

  const handleHeaderFieldChange = (
    field: 'po_number' | 'vendor_name' | 'tax_amount' | 'shipping_amount',
    value: string
  ) => {
    updateInvoice(invoice.id, prev => {
      if (field === 'tax_amount' || field === 'shipping_amount') {
        const num = Math.max(0, Number(value) || 0);
        const nextTax = field === 'tax_amount' ? num : prev.tax_amount;
        const nextShip = field === 'shipping_amount' ? num : prev.shipping_amount;
        const { subtotal, total } = recomputeTotals(prev.line_items, nextTax, nextShip);
        return {
          ...prev,
          tax_amount: nextTax,
          shipping_amount: nextShip,
          subtotal,
          total_amount: total,
        };
      }
      return {
        ...prev,
        [field]: value,
      };
    });
  };

  // 1-Click Fix helpers for discrepancies
  const handleQuickFix = (d: Discrepancy) => {
    if (d.type === 'MATH_ERROR') {
      updateInvoice(invoice.id, prev => {
        const fixedLines = prev.line_items.map(item => ({
          ...item,
          total_price: Number((item.quantity * item.unit_price).toFixed(2)),
        }));
        const { subtotal, total } = recomputeTotals(fixedLines, prev.tax_amount, prev.shipping_amount);
        return { ...prev, line_items: fixedLines, subtotal, total_amount: total };
      });
      return;
    }

    if (d.line_index === undefined) return;

    if (d.type === 'PRICE_MISMATCH' && d.po_item) {
      handleLineItemChange(d.line_index, 'unit_price', d.po_item.unit_price);
    } else if (d.type === 'QUANTITY_MISMATCH' && d.po_item) {
      handleLineItemChange(d.line_index, 'quantity', d.po_item.quantity);
    } else if (d.type === 'UNKNOWN_ITEM') {
      handleRemoveLineItem(d.line_index);
    }
  };

  const handleApproveAndSync = () => {
    if (blockingDiscrepancies.length > 0 && invoice.status !== 'SYNCED') {
      setShowOverridePrompt(true);
      return;
    }
    approveAndSyncInvoice(invoice.id);
    setIsSavedToast(true);
    setTimeout(() => setIsSavedToast(false), 3500);
  };

  const handleConfirmOverride = (e: React.FormEvent) => {
    e.preventDefault();
    approveAndSyncInvoice(invoice.id, overrideNote.trim() || 'Manager discrepancy override');
    setShowOverridePrompt(false);
    setOverrideNote('');
    setIsSavedToast(true);
    setTimeout(() => setIsSavedToast(false), 3500);
  };

  const handleDownloadCSV = () => {
    const csv = exportInvoiceToCSV(invoice);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${invoice.invoice_number}_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(exportInvoiceToQuickBooksJSON(invoice), null, 2)
      );
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="min-w-0 space-y-4 lg:space-y-6">
      {/* Saved Toast */}
      {isSavedToast && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-50 flex flex-wrap items-center gap-2.5 rounded-xl border border-emerald-400/40 bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-xl sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-md">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="min-w-0 flex-1 break-words">
            {invoice.invoice_number} approved and synced to accounting ledger!
          </span>
          {nextFlaggedInvoice && (
            <button
              onClick={() => router.push(`/reconcile/${nextFlaggedInvoice.id}`)}
              className="flex min-h-11 shrink-0 items-center gap-1 text-emerald-100 underline hover:text-white lg:min-h-0"
            >
              Next Flagged <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Top Breadcrumb & Action Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
        <div className="flex min-w-0 items-start gap-3 lg:items-center lg:gap-4">
          <Link
            href="/"
            aria-label="Back to dashboard"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white lg:h-8 lg:w-8"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-white tracking-tight">
                {invoice.invoice_number}
              </h1>
              {invoice.status === 'SYNCED' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Synced to Accounting
                </span>
              ) : isApprovedOrSynced ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified &amp; Matched
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {discrepancies.length} Discrepanc{discrepancies.length === 1 ? 'y' : 'ies'} Found
                </span>
              )}

              {savingsCaught > 0.01 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Overcharge Removed: ${savingsCaught.toFixed(2)} Saved
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Vendor: <strong className="text-slate-200">{invoice.vendor_name}</strong> &bull; PO Ref:{' '}
              <strong className="text-indigo-400 font-mono">{invoice.po_number || 'None'}</strong>
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          {hasEdits && (
            <button
              onClick={() => resetInvoiceToOriginal(invoice.id)}
              className="px-3 py-1.5 min-h-11 lg:min-h-0 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium border border-slate-700/80 flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert to Vendor Bill
            </button>
          )}

          <button
            onClick={handleDownloadCSV}
            className="px-3 py-1.5 min-h-11 lg:min-h-0 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium border border-slate-700/80 flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          <button
            onClick={() => setShowJsonModal(true)}
            className="px-3 py-1.5 min-h-11 lg:min-h-0 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-white text-xs font-medium border border-slate-700/80 flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            QuickBooks JSON
          </button>

          <button
            onClick={handleApproveAndSync}
            className={`px-4 py-1.5 min-h-11 lg:min-h-0 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shadow-md ${
              invoice.status === 'SYNCED'
                ? 'bg-slate-800 text-sky-300 border border-sky-500/30'
                : blockingDiscrepancies.length > 0
                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/20'
            }`}
          >
            {invoice.status === 'SYNCED' ? (
              <>
                <Check className="w-4 h-4" /> Synced to Accounting
              </>
            ) : blockingDiscrepancies.length > 0 ? (
              <>
                <AlertTriangle className="w-4 h-4" /> Override &amp; Force Sync
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" /> Approve &amp; Sync Bill
              </>
            )}
          </button>
        </div>
      </div>

      <div role="group" aria-label="Invoice review view" className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1 lg:hidden">
        <button
          type="button"
          aria-controls="invoice-editor"
          aria-pressed={mobilePanel === 'editor'}
          onClick={() => setMobilePanel('editor')}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-center text-sm font-semibold ${
            mobilePanel === 'editor' ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
        >
          Edit invoice
        </button>
        <button
          type="button"
          aria-controls="invoice-source"
          aria-pressed={mobilePanel === 'source'}
          onClick={() => setMobilePanel('source')}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-center text-sm font-semibold ${
            mobilePanel === 'source' ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
        >
          Original invoice
        </button>
      </div>

      {/* Discrepancy Alert Banner with 1-Click Fix buttons */}
      {discrepancies.length > 0 && (
        <div className={`rounded-xl border border-amber-800/60 bg-amber-950/40 text-xs ${
          mobilePanel === 'source' ? 'hidden lg:block' : ''
        }`}>
          <button
            type="button"
            aria-expanded={showMobileIssues}
            aria-controls="invoice-issues"
            onClick={() => setShowMobileIssues(open => !open)}
            className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-semibold text-amber-300 lg:hidden"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">
              {discrepancies.length} {discrepancies.length === 1 ? 'discrepancy' : 'discrepancies'} to review
            </span>
            {showMobileIssues ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <div id="invoice-issues" className={`space-y-3 p-4 pt-0 lg:block lg:pt-4 ${showMobileIssues ? '' : 'hidden'}`}>
            <div className="hidden flex-col justify-between gap-2 sm:flex-row sm:items-center lg:flex">
              <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Reconciliation Engine flagged {discrepancies.length} issue(s) between Vendor Bill &amp; Approved PO
              </div>
              <span className="text-[11px] text-amber-300/80">
                Use quick-fix buttons below or edit the grid manually to match the PO.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {discrepancies.map((d, i) => {
                const canQuickFix =
                  d.type === 'MATH_ERROR' ||
                  d.type === 'UNKNOWN_ITEM' ||
                  ((d.type === 'PRICE_MISMATCH' || d.type === 'QUANTITY_MISMATCH') &&
                    d.po_item &&
                    d.severity === 'BLOCKING');

                return (
                  <div
                    key={d.id || i}
                    className="flex min-w-0 flex-col justify-between gap-2 rounded-lg border border-amber-700/30 bg-amber-900/20 p-3 text-amber-200 [overflow-wrap:anywhere]"
                  >
                    <div>
                      <div className="font-semibold">{d.message}</div>
                      {d.expected !== undefined && (
                        <div className="text-[11px] text-amber-400/90 mt-1">
                          PO Approved: <strong>{d.expected}</strong> &bull; Vendor Billed:{' '}
                          <strong>{d.actual}</strong>
                        </div>
                      )}
                    </div>

                    {canQuickFix && (
                      <div className="pt-1">
                        <button
                          onClick={() => handleQuickFix(d)}
                          className="px-2.5 py-1 min-h-11 lg:min-h-0 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Wrench className="w-3 h-3" />
                          {d.type === 'PRICE_MISMATCH' && d.po_item
                            ? `Fix Unit Price to $${d.po_item.unit_price.toFixed(2)}`
                            : d.type === 'QUANTITY_MISMATCH' && d.po_item
                            ? `Cap Qty to ${d.po_item.quantity}`
                            : d.type === 'UNKNOWN_ITEM'
                            ? 'Remove Unapproved Item'
                            : 'Recalculate Math Totals'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Split Screen Container */}
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-6">
        {/* LEFT COLUMN (5 cols): Original Immutable Vendor Invoice */}
        <section id="invoice-source" aria-label="Original vendor invoice" className={`min-w-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-sm lg:col-span-5 lg:flex ${mobilePanel === 'source' ? 'flex' : 'hidden'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 p-3.5 text-xs text-slate-400">
            <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-200 [overflow-wrap:anywhere]">
              <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              Original Vendor Bill: {invoice.file_name}
            </span>

            {invoice.file_url ? (
              <div role="group" aria-label="Invoice preview format" className="flex flex-wrap items-center gap-1 rounded border border-slate-800 bg-slate-900 p-0.5 text-xs lg:text-[10px]">
                <button
                  type="button"
                  aria-pressed={previewTab === 'file'}
                  onClick={() => setPreviewTab('file')}
                  className={`flex min-h-11 items-center gap-1 rounded px-2 py-0.5 font-medium lg:min-h-0 ${
                    previewTab === 'file' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                  }`}
                >
                  <Eye className="w-3 h-3" /> File
                </button>
                <button
                  type="button"
                  aria-pressed={previewTab === 'structured'}
                  onClick={() => setPreviewTab('structured')}
                  className={`min-h-11 rounded px-2 py-0.5 font-medium lg:min-h-0 ${
                    previewTab === 'structured' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Receipt View
                </button>
              </div>
            ) : (
              <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-400 font-mono shrink-0">
                Vendor Claim (Locked)
              </span>
            )}
          </div>

          {previewTab === 'file' && invoice.file_url ? (
            <div className="flex flex-col items-center justify-center gap-2 bg-slate-950/90 p-2 lg:min-h-[540px]">
              {invoice.file_type?.startsWith('image/') ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={invoice.file_url}
                  alt={invoice.file_name}
                  className="max-h-[600px] w-auto max-w-full rounded object-contain"
                />
              ) : (
                <iframe
                  src={invoice.file_url}
                  title={invoice.file_name}
                  className="h-[60dvh] min-h-72 w-full rounded bg-white lg:h-[580px]"
                />
              )}
              <a
                href={invoice.file_url}
                download={invoice.file_name}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 lg:hidden"
              >
                <Download className="h-4 w-4" aria-hidden="true" /> Download original
              </a>
            </div>
          ) : (
            <div className="flex min-w-0 items-center justify-center bg-slate-950/80 p-2 sm:p-4 lg:min-h-[540px] lg:p-6">
              <div className="min-w-0 w-full space-y-4 rounded-lg border border-slate-200 bg-white p-3 font-sans text-xs text-slate-900 shadow-xl [overflow-wrap:anywhere] sm:p-5 lg:space-y-5 lg:p-6">
                {/* Document Header */}
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-black text-slate-900 tracking-tight uppercase">
                      {invoice.vendor_name}
                    </h2>
                    <p className="text-[10px] text-slate-500">100 Logistics Way, Industrial Park</p>
                    <p className="text-[10px] text-slate-500">
                      billing@{invoice.vendor_name.toLowerCase().replace(/[^a-z]/g, '') || 'vendor'}.com
                    </p>
                  </div>
                  <div className="min-w-0 max-w-[45%] text-right">
                    <div className="text-lg font-black text-indigo-600 lg:text-xl">INVOICE</div>
                    <div className="font-mono text-[11px] font-bold text-slate-700">
                      {invoice.invoice_number}
                    </div>
                    <div className="text-[10px] text-slate-500">Date: {invoice.invoice_date}</div>
                  </div>
                </div>

                {/* Bill To & PO */}
                <div className="grid grid-cols-2 gap-2 rounded border border-slate-100 bg-slate-50 p-2.5 text-[11px] sm:gap-4">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Bill To:
                    </div>
                    <div className="font-semibold text-slate-800">Your Company Inc.</div>
                    <div className="text-slate-500">Accounts Payable Dept</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      PO Reference:
                    </div>
                    <div className="font-mono font-bold text-indigo-700 text-xs">
                      {originalDoc.po_number || 'N/A'}
                    </div>
                  </div>
                </div>

                {/* Original Paper Line Items Table */}
                <table className="w-full table-fixed text-left text-[11px]">
                  <colgroup>
                    <col className="w-[42%]" />
                    <col className="w-[12%]" />
                    <col className="w-[22%]" />
                    <col className="w-[24%]" />
                  </colgroup>
                  <thead className="border-b border-slate-300 text-slate-500 font-bold uppercase text-[9px]">
                    <tr>
                      <th scope="col" className="py-1">Description</th>
                      <th scope="col" className="py-1 text-center">Qty</th>
                      <th scope="col" className="py-1 text-right">Price</th>
                      <th scope="col" className="py-1 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {originalDoc.line_items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 pr-1 font-medium text-slate-800">
                          {item.description}
                          {item.sku && (
                            <span className="block text-[9px] text-slate-400 font-mono">
                              SKU: {item.sku}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 text-center text-slate-700 font-mono">
                          {item.quantity}
                        </td>
                        <td className="py-1.5 text-right text-slate-700 font-mono">
                          ${item.unit_price.toFixed(2)}
                        </td>
                        <td className="py-1.5 text-right font-bold text-slate-900 font-mono">
                          ${item.total_price.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Original Paper Totals */}
                <div className="border-t border-slate-200 pt-3 flex justify-end">
                  <div className="w-44 space-y-1 text-right text-[11px]">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal:</span>
                      <span className="font-mono font-semibold">
                        ${originalDoc.subtotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Tax:</span>
                      <span className="font-mono">${originalDoc.tax_amount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Shipping:</span>
                      <span className="font-mono">${originalDoc.shipping_amount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-black text-slate-900 border-t border-slate-300 pt-1">
                      <span>Billed Total:</span>
                      <span className="font-mono text-indigo-700">
                        ${originalDoc.total_amount.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN (7 cols): Matched PO + Interactive Editable Verification Grid */}
        <section id="invoice-editor" aria-label="Editable invoice" className={`min-w-0 flex-col gap-4 lg:col-span-7 lg:flex ${mobilePanel === 'editor' ? 'flex' : 'hidden'}`}>
          <button
            type="button"
            aria-expanded={showMobileDetails}
            aria-controls="invoice-details"
            onClick={() => setShowMobileDetails(open => !open)}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 text-left text-sm font-semibold text-slate-200 lg:hidden"
          >
            <span className="flex-1">Invoice details &amp; purchase order</span>
            {showMobileDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <div id="invoice-details" className={`space-y-4 lg:block ${showMobileDetails ? '' : 'hidden'}`}>
            {/* Matched PO Reference & Line Items Comparison */}
            {matchedPO ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center font-bold shrink-0">
                      ✓
                    </div>
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <div className="text-xs font-semibold text-white">
                        Matched to PO Vault:{' '}
                        <span className="font-mono text-emerald-400">{matchedPO.po_number}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Approved PO Budget: <strong>${matchedPO.total_amount.toFixed(2)}</strong> (
                        {matchedPO.items.length} approved line{matchedPO.items.length === 1 ? '' : 's'})
                      </div>
                    </div>
                  </div>

                  <div className="ml-auto flex max-w-full items-center gap-3">
                    <div className="text-right">
                      <span className="text-[11px] text-slate-400">Variance vs PO: </span>
                      <span
                        className={`text-xs font-mono font-bold ${
                          Math.abs(invoice.total_amount - matchedPO.total_amount) > 0.05
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {invoice.total_amount > matchedPO.total_amount ? '+' : ''}$
                        {(invoice.total_amount - matchedPO.total_amount).toFixed(2)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPoItems(v => !v)}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 lg:h-7 lg:w-7"
                      aria-label="Approved purchase order items"
                      aria-expanded={showPoItems}
                      aria-controls="approved-order-items"
                    >
                      {showPoItems ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {showPoItems && (
                  <div id="approved-order-items" className="border-t border-slate-800 bg-slate-950/60 px-4 py-3">
                    <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-2">
                      What Your Company Ordered ({matchedPO.po_number})
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {matchedPO.items.map((poItm, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col justify-between gap-1 rounded border border-slate-800/80 bg-slate-900/80 px-2.5 py-1.5 text-slate-300 sm:flex-row sm:items-center sm:gap-2"
                        >
                          <div className="min-w-0 [overflow-wrap:anywhere]">
                            {poItm.sku && (
                              <span className="font-mono text-indigo-300 mr-2">{poItm.sku}</span>
                            )}
                            <span>{poItm.description}</span>
                          </div>
                          <div className="font-mono text-[11px] text-emerald-400">
                            {poItm.quantity} &times; ${poItm.unit_price.toFixed(2)} = $
                            {poItm.total_price.toFixed(2)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-amber-950/30 border border-amber-800/40 p-4 rounded-xl text-xs text-amber-300 [overflow-wrap:anywhere]">
                No matching Purchase Order found in your vault for &ldquo;
                {invoice.po_number || 'blank'}&rdquo;. Select or type a valid PO number below or{' '}
                <Link href="/pos" className="underline text-amber-200 font-semibold">
                  create one in the PO Vault
                </Link>
                .
              </div>
            )}

            {/* Header Metadata Controls */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 text-xs sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0 xl:col-span-2">
                <label htmlFor="invoice-vendor" className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                  Vendor Name
                </label>
                <input
                  type="text"
                  id="invoice-vendor"
                  value={invoice.vendor_name}
                  onChange={e => handleHeaderFieldChange('vendor_name', e.target.value)}
                  className="min-h-11 w-full rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-base text-white lg:min-h-0 lg:text-xs"
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="invoice-purchase-order" className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                  PO Reference
                </label>
                <input
                  type="text"
                  id="invoice-purchase-order"
                  list="vault-po-options"
                  value={invoice.po_number || ''}
                  onChange={e => handleHeaderFieldChange('po_number', e.target.value)}
                  placeholder="PO-2024-..."
                  className="min-h-11 w-full rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-base text-indigo-300 lg:min-h-0 lg:text-xs"
                />
                <datalist id="vault-po-options">
                  {purchaseOrders.map(po => (
                    <option key={po.id} value={po.po_number}>
                      {po.vendor_name} (${po.total_amount.toFixed(2)})
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:col-span-2 xl:col-span-1">
                <div>
                  <label htmlFor="invoice-tax" className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Tax ($)
                  </label>
                  <input
                    type="number"
                    id="invoice-tax"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={invoice.tax_amount}
                    onChange={e => handleHeaderFieldChange('tax_amount', e.target.value)}
                    className="min-h-11 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1.5 text-right font-mono text-base text-white lg:min-h-0 lg:text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="invoice-shipping" className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Ship ($)
                  </label>
                  <input
                    type="number"
                    id="invoice-shipping"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={invoice.shipping_amount}
                    onChange={e => handleHeaderFieldChange('shipping_amount', e.target.value)}
                    className="min-h-11 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1.5 text-right font-mono text-base text-white lg:min-h-0 lg:text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Line-Item Verification Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 bg-slate-950/60 p-3 sm:items-center sm:p-4">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">
                  Verified Line Items (Editable Payable)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Edit quantities, prices, SKUs, or remove unauthorized charges before approving payment.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddLineItem}
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-slate-700 lg:min-h-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add Line
              </button>
            </div>

            <div className="space-y-3 p-3 sm:p-4">
              {invoice.line_items.map((item, idx) => {
                const lineDiscrepancies = discrepancies.filter(d => d.line_index === idx);
                const hasError = lineDiscrepancies.some(d => d.severity === 'BLOCKING');
                const hasWarning = lineDiscrepancies.some(d => d.severity === 'WARNING');

                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg border transition-colors ${
                      hasError
                        ? 'bg-amber-950/20 border-amber-700/60'
                        : hasWarning
                        ? 'bg-sky-950/20 border-sky-700/50'
                        : 'bg-slate-950 border-slate-800'
                    }`}
                  >
                    <div className="grid grid-cols-2 items-end gap-x-2 gap-y-3 text-xs sm:grid-cols-12">
                      {/* SKU */}
                      <div className="col-span-2 min-w-0 space-y-1 sm:col-span-4 xl:col-span-2">
                        <label htmlFor={`line-${idx}-sku`} className="text-[10px] uppercase font-bold text-slate-400">SKU</label>
                        <input
                          type="text"
                          id={`line-${idx}-sku`}
                          value={item.sku || ''}
                          onChange={e => handleLineItemChange(idx, 'sku', e.target.value)}
                          placeholder="SKU"
                          className="min-h-11 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-base text-indigo-300 lg:min-h-0 lg:text-xs"
                        />
                      </div>

                      {/* Description */}
                      <div className="col-span-2 min-w-0 space-y-1 sm:col-span-8 xl:col-span-4">
                        <label htmlFor={`line-${idx}-description`} className="text-[10px] uppercase font-bold text-slate-400">
                          Description
                        </label>
                        <input
                          type="text"
                          id={`line-${idx}-description`}
                          value={item.description}
                          onChange={e => handleLineItemChange(idx, 'description', e.target.value)}
                          className="min-h-11 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-base font-medium text-white lg:min-h-0 lg:text-xs"
                        />
                      </div>

                      {/* Quantity */}
                      <div className="min-w-0 space-y-1 sm:col-span-4 xl:col-span-2">
                        <label htmlFor={`line-${idx}-quantity`} className="text-[10px] uppercase font-bold text-slate-400">Qty</label>
                        <input
                          type="number"
                          id={`line-${idx}-quantity`}
                          inputMode="decimal"
                          min="0"
                          value={item.quantity}
                          onChange={e => handleLineItemChange(idx, 'quantity', e.target.value)}
                          className="min-h-11 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-base text-white lg:min-h-0 lg:text-xs"
                        />
                      </div>

                      {/* Unit Price */}
                      <div className="min-w-0 space-y-1 sm:col-span-4 xl:col-span-2">
                        <label htmlFor={`line-${idx}-unit-price`} className="text-[10px] uppercase font-bold text-slate-400">
                          Unit Price
                        </label>
                        <input
                          type="number"
                          id={`line-${idx}-unit-price`}
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={item.unit_price}
                          onChange={e => handleLineItemChange(idx, 'unit_price', e.target.value)}
                          className="min-h-11 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-base text-white lg:min-h-0 lg:text-xs"
                        />
                      </div>

                      {/* Total + Remove */}
                      <div className="col-span-2 flex min-w-0 items-center justify-between gap-1 sm:col-span-4 sm:justify-end xl:col-span-2">
                        <div className="min-w-0 [overflow-wrap:anywhere] sm:text-right">
                          <span className="block text-[10px] uppercase font-bold text-slate-400">
                            Total
                          </span>
                          <div className="font-mono font-bold text-white text-sm pt-0.5">
                            ${item.total_price.toFixed(2)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveLineItem(idx)}
                          aria-label={`Remove line item ${idx + 1}`}
                          title="Remove line item"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-red-950/60 hover:text-red-400 lg:h-7 lg:w-7"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* In-line discrepancy warning badges + 1-click fix */}
                    {lineDiscrepancies.map((ld, lIdx) => (
                      <div
                        key={lIdx}
                        className="mt-2 text-[11px] text-amber-300 bg-amber-900/30 border border-amber-700/30 px-2.5 py-1.5 rounded flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="min-w-0 [overflow-wrap:anywhere]">{ld.message}</span>
                        </div>
                        {(ld.type === 'UNKNOWN_ITEM' || ld.po_item) && (
                          <button
                            onClick={() => handleQuickFix(ld)}
                            className="min-h-11 rounded border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-200 hover:bg-amber-500/30 lg:min-h-0"
                          >
                            {ld.type === 'PRICE_MISMATCH' && ld.po_item
                              ? `Use PO Price ($${ld.po_item.unit_price.toFixed(2)})`
                              : ld.type === 'QUANTITY_MISMATCH' && ld.po_item
                              ? `Match PO Qty (${ld.po_item.quantity})`
                              : 'Remove Item'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            {/* Reconciliation Totals Card */}
            <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex flex-wrap justify-between items-center gap-4 text-xs">
              <div className="min-w-0 space-y-0.5 text-slate-400 [overflow-wrap:anywhere]">
                <div>
                  Original Vendor Bill:{' '}
                  <strong className="text-slate-200 font-mono">
                    ${originalDoc.total_amount.toFixed(2)}
                  </strong>
                </div>
                <div>
                  Subtotal:{' '}
                  <strong className="text-white font-mono">${invoice.subtotal.toFixed(2)}</strong>{' '}
                  &bull; Tax + Shipping:{' '}
                  <strong className="text-white font-mono">
                    ${(invoice.tax_amount + invoice.shipping_amount).toFixed(2)}
                  </strong>
                </div>
              </div>

              <div className="min-w-0 [overflow-wrap:anywhere] sm:text-right">
                <div className="text-xs text-slate-400">Verified Payable Total</div>
                <div className="text-xl font-bold font-mono text-emerald-400">
                  ${invoice.total_amount.toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Override Confirmation Modal (when forcing sync despite blocking flags) */}
      {showOverridePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="override-title"
            onSubmit={handleConfirmOverride}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-amber-700/60 bg-slate-900 p-4 shadow-2xl sm:p-6"
          >
            <h2 id="override-title" className="flex items-center gap-2 text-sm font-bold text-amber-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              Override Remaining Discrepancies?
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              This invoice still has <strong>{blockingDiscrepancies.length}</strong> unresolved blocking discrepancy flag(s). Enter an approval reason if you want to override and sync anyway, or cancel to fix the line items first.
            </p>
            <input
              type="text"
              aria-label="Approval reason"
              required
              value={overrideNote}
              onChange={e => setOverrideNote(e.target.value)}
              placeholder="e.g. Approved freight & price bump by VP Operations"
              className="min-h-11 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-base text-white focus:border-amber-500 focus:outline-none lg:min-h-0 lg:text-xs"
            />
            <div className="flex flex-col justify-end gap-2 pt-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setShowOverridePrompt(false)}
                className="min-h-11 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 lg:min-h-0"
              >
                Cancel &amp; Fix Items
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 lg:min-h-0"
              >
                Confirm Override &amp; Sync
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QuickBooks JSON Preview Modal */}
      {showJsonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="quickbooks-title" className="max-h-[calc(100dvh-2rem)] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <h3 id="quickbooks-title" className="flex items-center gap-2 text-sm font-bold text-white">
                <ExternalLink className="h-4 w-4 shrink-0 text-indigo-400" />
                QuickBooks Online Bill API Payload
              </h3>
              <button
                onClick={() => setShowJsonModal(false)}
                aria-label="Close QuickBooks JSON"
                className="flex h-11 w-11 shrink-0 items-center justify-center text-sm text-slate-400 hover:text-white lg:h-7 lg:w-7"
              >
                ✕
              </button>
            </div>

            <pre className="bg-slate-950 p-4 rounded-lg text-xs font-mono text-emerald-400 overflow-x-auto max-h-80 border border-slate-800">
              {JSON.stringify(exportInvoiceToQuickBooksJSON(invoice), null, 2)}
            </pre>

            <div className="flex justify-end gap-2">
              <button
                onClick={handleCopyJson}
                className="flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 lg:min-h-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedJson ? 'Copied!' : 'Copy JSON'}
              </button>
              <button
                onClick={() => setShowJsonModal(false)}
                className="min-h-11 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 lg:min-h-0"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
