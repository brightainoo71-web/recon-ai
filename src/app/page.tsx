'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  UploadCloud,
  CheckCircle2,
  ArrowRight,
  Download,
  FileText,
  DollarSign,
  Sparkles,
  Trash2,
  Search,
  FileDown,
  ClipboardPaste,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  CheckCheck,
  ShieldAlert,
  Clock,
  FileCode2,
} from 'lucide-react';
import { Invoice } from '@/lib/types';
import { useRecon } from '@/context/ReconContext';
import {
  exportInvoiceToCSV,
  exportBatchInvoicesToCSV,
  exportBatchQuickBooksJSON,
} from '@/lib/export';
import {
  generateSampleInvoicePdfBlob,
  SAMPLE_CLEAN_PDF_CONFIG,
  SAMPLE_OVERCHARGED_PDF_CONFIG,
} from '@/lib/samplePdf';

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  return new Promise(resolve => {
    if (file.size > 1_500_000) {
      resolve(URL.createObjectURL(file));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

const SAMPLE_PASTE_TEXT = `Vendor: Apex Industrial Supply Co.
Invoice: INV-PASTE-504
Date: ${new Date().toISOString().split('T')[0]}
PO Reference: PO-2024-8841

SKU | Description | Qty | Unit Price | Total
STL-BRK-50 | Reinforced Steel Brackets (Heavy Duty) | 50 | $17.25 | $862.50
SAF-HLM-20 | ANSI Z89.1 Hard Hats / Helmets | 20 | $25.00 | $500.00
GLV-GRIP-10 | Cut-Resistant Work Gloves (10-pack) | 10 | $22.50 | $225.00

Subtotal: $1587.50
Tax: $0.00
Shipping: $0.00
Total: $1587.50`;

export default function DashboardPage() {
  const router = useRouter();
  const { invoices, purchaseOrders, settings, auditEvents, addInvoice, deleteInvoice } = useRecon();

  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingManualFile, setPendingManualFile] = useState<{
    file: File;
    dataUrl?: string;
  } | null>(null);

  const [uploadMode, setUploadMode] = useState<'file' | 'paste'>('file');
  const [pastedText, setPastedText] = useState(SAMPLE_PASTE_TEXT);

  const [activeTab, setActiveTab] = useState<'all' | 'flagged' | 'approved' | 'synced'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showGuide, setShowGuide] = useState(true);
  const [showBatchJson, setShowBatchJson] = useState(false);

  // Metrics
  const totalCount = invoices.length;
  const approvedOrSyncedCount = invoices.filter(
    i => i.status === 'AUTO_APPROVED' || i.status === 'SYNCED'
  ).length;
  const syncedCount = invoices.filter(i => i.status === 'SYNCED').length;
  const flaggedCount = invoices.filter(i => i.status === 'FLAGGED').length;
  const totalDollarVolume = invoices.reduce((acc, curr) => acc + curr.total_amount, 0);
  const autoApprovalRate =
    totalCount > 0 ? Math.round((approvedOrSyncedCount / totalCount) * 100) : 0;

  // Overcharges caught or currently flagged across invoices
  const totalVarianceAtRisk = invoices.reduce((acc, inv) => {
    const matchedPO = inv.reconciliation?.matched_po;
    if (!matchedPO) return acc;
    const origTotal = inv.original_snapshot?.total_amount ?? inv.total_amount;
    const diff = origTotal - matchedPO.total_amount;
    return diff > 0 ? acc + diff : acc;
  }, 0);

  // Filtered invoices
  const filteredInvoices = invoices.filter(inv => {
    if (activeTab === 'flagged' && inv.status !== 'FLAGGED') return false;
    if (activeTab === 'approved' && inv.status !== 'AUTO_APPROVED' && inv.status !== 'SYNCED') {
      return false;
    }
    if (activeTab === 'synced' && inv.status !== 'SYNCED') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.vendor_name.toLowerCase().includes(q) ||
        (inv.po_number || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleFileExtraction = async (file: File) => {
    setIsUploading(true);
    setUploadError(null);
    setPendingManualFile(null);

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const formData = new FormData();
      formData.append('file', file);

      const headers: Record<string, string> = {};
      if (settings.geminiApiKey) {
        headers['x-gemini-api-key'] = settings.geminiApiKey;
      }

      const res = await fetch('/api/extract', {
        method: 'POST',
        headers,
        body: formData,
      });

      const payload = await res.json();
      if (!res.ok) {
        if (payload.requiresAiOrManual) {
          setPendingManualFile({ file, dataUrl });
        }
        throw new Error(payload.error || 'Failed to parse uploaded invoice.');
      }

      const extracted = payload.invoice;
      const newInvoice: Invoice = {
        id: `inv-${Date.now()}`,
        invoice_number: extracted.invoice_number,
        vendor_name: extracted.vendor_name,
        invoice_date: extracted.invoice_date,
        due_date: extracted.due_date,
        po_number: extracted.po_number,
        currency: extracted.currency || 'USD',
        subtotal: extracted.subtotal,
        tax_amount: extracted.tax_amount,
        shipping_amount: extracted.shipping_amount,
        total_amount: extracted.total_amount,
        line_items: extracted.line_items,
        status: 'PENDING',
        file_name: file.name,
        file_url: dataUrl,
        file_type: file.type,
        extraction_source: payload.source || 'local_parser',
        created_at: new Date().toISOString(),
      };

      const saved = addInvoice(newInvoice);
      router.push(`/reconcile/${saved.id}`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenManualWithFile = () => {
    if (!pendingManualFile) return;
    const { file, dataUrl } = pendingManualFile;
    const newInvoice: Invoice = {
      id: `inv-${Date.now()}`,
      invoice_number: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
      vendor_name: 'Vendor From Uploaded Document',
      invoice_date: new Date().toISOString().split('T')[0],
      po_number: purchaseOrders[0]?.po_number || '',
      currency: 'USD',
      subtotal: 0,
      tax_amount: 0,
      shipping_amount: 0,
      total_amount: 0,
      line_items: [
        {
          sku: '',
          description: 'Enter line item from document preview',
          quantity: 1,
          unit_price: 0,
          total_price: 0,
        },
      ],
      status: 'PENDING',
      file_name: file.name,
      file_url: dataUrl,
      file_type: file.type,
      extraction_source: 'manual',
      created_at: new Date().toISOString(),
    };
    const saved = addInvoice(newInvoice);
    setPendingManualFile(null);
    setUploadError(null);
    router.push(`/reconcile/${saved.id}`);
  };

  const handlePasteExtraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastedText.trim()) return;
    setIsUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append('rawText', pastedText);

      const headers: Record<string, string> = {};
      if (settings.geminiApiKey) {
        headers['x-gemini-api-key'] = settings.geminiApiKey;
      }

      const res = await fetch('/api/extract', {
        method: 'POST',
        headers,
        body: formData,
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Could not extract pasted invoice text.');
      }

      const extracted = payload.invoice;
      const newInvoice: Invoice = {
        id: `inv-${Date.now()}`,
        invoice_number: extracted.invoice_number,
        vendor_name: extracted.vendor_name,
        invoice_date: extracted.invoice_date,
        due_date: extracted.due_date,
        po_number: extracted.po_number,
        currency: extracted.currency || 'USD',
        subtotal: extracted.subtotal,
        tax_amount: extracted.tax_amount,
        shipping_amount: extracted.shipping_amount,
        total_amount: extracted.total_amount,
        line_items: extracted.line_items,
        status: 'PENDING',
        file_name: `${extracted.invoice_number.toLowerCase()}.txt`,
        extraction_source: payload.source || 'local_parser',
        created_at: new Date().toISOString(),
      };

      addInvoice(newInvoice);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setIsUploading(false);
    }
  };

  // Handle instant demo upload
  const handleQuickUpload = (type: 'match' | 'mismatch') => {
    setIsUploading(true);
    setUploadError(null);
    setTimeout(() => {
      const newId = `inv-${Date.now()}`;
      let newInvoice: Invoice;

      if (type === 'match') {
        newInvoice = {
          id: newId,
          invoice_number: `INV-CLEAN-${Math.floor(1000 + Math.random() * 9000)}`,
          vendor_name: 'Apex Industrial Supply Co.',
          invoice_date: new Date().toISOString().split('T')[0],
          po_number: 'PO-2024-8841',
          currency: 'USD',
          subtotal: 1475.0,
          tax_amount: 0.0,
          shipping_amount: 0.0,
          total_amount: 1475.0,
          status: 'PENDING',
          file_name: 'verified_shipment_invoice.pdf',
          extraction_source: 'demo',
          created_at: new Date().toISOString(),
          line_items: [
            {
              sku: 'STL-BRK-50',
              description: 'Reinforced Steel Brackets (Heavy Duty)',
              quantity: 50,
              unit_price: 15.0,
              total_price: 750.0,
            },
            {
              sku: 'SAF-HLM-20',
              description: 'ANSI Z89.1 Hard Hats / Helmets',
              quantity: 20,
              unit_price: 25.0,
              total_price: 500.0,
            },
            {
              sku: 'GLV-GRIP-10',
              description: 'Cut-Resistant Work Gloves (10-pack)',
              quantity: 10,
              unit_price: 22.5,
              total_price: 225.0,
            },
          ],
        };
      } else {
        newInvoice = {
          id: newId,
          invoice_number: `INV-OVER-${Math.floor(1000 + Math.random() * 9000)}`,
          vendor_name: 'Apex Industrial Supply Co.',
          invoice_date: new Date().toISOString().split('T')[0],
          po_number: 'PO-2024-8841',
          currency: 'USD',
          subtotal: 1650.0,
          tax_amount: 0.0,
          shipping_amount: 0.0,
          total_amount: 1650.0,
          status: 'PENDING',
          file_name: 'vendor_overcharge_audit.pdf',
          extraction_source: 'demo',
          created_at: new Date().toISOString(),
          line_items: [
            {
              sku: 'STL-BRK-50',
              description: 'Reinforced Steel Brackets (Heavy Duty)',
              quantity: 50,
              unit_price: 18.0, // $3 price bump!
              total_price: 900.0,
            },
            {
              sku: 'SAF-HLM-20',
              description: 'ANSI Z89.1 Hard Hats / Helmets',
              quantity: 30, // 10 more than approved!
              unit_price: 25.0,
              total_price: 750.0,
            },
          ],
        };
      }

      addInvoice(newInvoice);
      setIsUploading(false);
    }, 350);
  };

  const handleDownloadSamplePdf = (kind: 'clean' | 'overcharged') => {
    const config = kind === 'clean' ? SAMPLE_CLEAN_PDF_CONFIG : SAMPLE_OVERCHARGED_PDF_CONFIG;
    const blob = generateSampleInvoicePdfBlob(config);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      kind === 'clean' ? 'sample_clean_invoice.pdf' : 'sample_overcharged_invoice.pdf';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const approvedInvoices = invoices.filter(
    i => i.status === 'AUTO_APPROVED' || i.status === 'SYNCED'
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Invoicing &amp; Reconciliation Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Catch vendor overcharges automatically by matching incoming invoices against your approved Purchase Orders.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowGuide(v => !v)}
            aria-expanded={showGuide}
            className="min-h-11 sm:min-h-0 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium transition-colors border border-slate-800 flex items-center gap-1.5"
          >
            <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
            How It Works
            {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <Link
            href="/pos"
            className="min-h-11 sm:min-h-0 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition-colors border border-slate-700/80 flex items-center gap-2"
          >
            <FileText className="w-4 h-4 text-emerald-400" />
            Manage PO Vault ({purchaseOrders.length})
          </Link>
        </div>
      </div>

      {/* Plain-English 4-Step Walkthrough */}
      {showGuide && (
        <div className="bg-slate-900/80 border border-indigo-500/20 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                What You Are Testing: The 4-Step Bill Verification Workflow
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Follow these steps to verify how ReconAI stops companies from overpaying supplier bills.
              </p>
            </div>
            <Link
              href="/reconcile/inv-102"
              className="min-h-11 sm:min-h-0 text-xs font-semibold text-amber-300 hover:text-amber-200 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 shrink-0"
            >
              Try Flagged Demo Now (INV-APEX-890)
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </Link>
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
              <div className="text-emerald-400 font-bold mb-1">1. Approved Order (PO)</div>
              <p className="text-slate-400 leading-relaxed">
                In <Link href="/pos" className="text-emerald-300 underline">PO Vault</Link>, your company records what it agreed to buy (e.g. 50 Brackets @ $15.00).
              </p>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
              <div className="text-indigo-400 font-bold mb-1">2. Vendor Sends Invoice</div>
              <p className="text-slate-400 leading-relaxed">
                Upload a PDF/text invoice below (or download a sample PDF) to extract every line item into structured JSON.
              </p>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
              <div className="text-amber-400 font-bold mb-1">3. Engine Catches Errors</div>
              <p className="text-slate-400 leading-relaxed">
                Clean invoices auto-approve. Overcharges ($18.50 vs $15), extra items, or math bugs get flagged immediately.
              </p>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
              <div className="text-sky-400 font-bold mb-1">4. Fix &amp; Sync to ERP</div>
              <p className="text-slate-400 leading-relaxed">
                Open <strong>Review Studio</strong> to fix discrepancies in 1 click, verify savings, and export to QuickBooks/CSV.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Invoices Processed</span>
            <FileText className="w-4 h-4 shrink-0 text-indigo-400" />
          </div>
          <div className="mt-2 sm:mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-lg sm:text-2xl font-bold text-white">{totalCount}</span>
            <span className="text-xs text-slate-400">({syncedCount} synced to ERP)</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Approval Rate</span>
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          </div>
          <div className="mt-2 sm:mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-lg sm:text-2xl font-bold text-emerald-400">{autoApprovalRate}%</span>
            <span className="text-xs text-slate-400">ready for payout</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Overcharges Caught</span>
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
          </div>
          <div className="mt-2 sm:mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-lg sm:text-2xl font-bold text-amber-400 [overflow-wrap:anywhere]">
              ${totalVarianceAtRisk.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-slate-400">{flaggedCount} flagged</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-1 text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Payable Volume</span>
            <DollarSign className="w-4 h-4 shrink-0 text-sky-400" />
          </div>
          <div className="mt-2 sm:mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-lg sm:text-2xl font-bold text-white [overflow-wrap:anywhere]">
              ${totalDollarVolume.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-slate-400">USD</span>
          </div>
        </div>
      </div>

      {/* Upload & Ingestion Zone */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-bold text-white">Ingest &amp; Reconcile Vendor Invoice</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Drop a real PDF, JSON, CSV, TXT, or image invoice—or download a sample PDF to test drag-and-drop.
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs sm:flex sm:w-auto sm:shrink-0 sm:self-start">
            <button
              onClick={() => setUploadMode('file')}
              aria-pressed={uploadMode === 'file'}
              className={`min-h-11 sm:min-h-0 px-2 sm:px-3 py-1.5 rounded-md font-medium transition-colors flex items-center justify-center gap-1.5 ${
                uploadMode === 'file' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5 shrink-0" />
              Upload File
            </button>
            <button
              onClick={() => setUploadMode('paste')}
              aria-pressed={uploadMode === 'paste'}
              className={`min-h-11 sm:min-h-0 px-2 sm:px-3 py-1.5 rounded-md font-medium transition-colors flex items-center justify-center gap-1.5 ${
                uploadMode === 'paste' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
              Paste Text
            </button>
          </div>
        </div>

        {uploadMode === 'file' ? (
          <div className="space-y-4">
            <label
              onDragOver={e => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={e => {
                e.preventDefault();
                setIsDragging(false);
                const droppedFile = e.dataTransfer.files?.[0];
                if (droppedFile) handleFileExtraction(droppedFile);
              }}
              className={`block border-2 border-dashed rounded-xl p-4 sm:p-7 text-center cursor-pointer transition-all focus-within:border-indigo-400 ${
                isDragging
                  ? 'border-indigo-400 bg-indigo-500/10'
                  : 'border-slate-700 hover:border-indigo-500/60 hover:bg-slate-950/50 bg-slate-950/30'
              }`}
            >
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.json,.txt,.csv"
                aria-label="Choose an invoice file"
                className="sr-only"
                onChange={e => {
                  const selected = e.target.files?.[0];
                  if (selected) handleFileExtraction(selected);
                  e.target.value = '';
                }}
              />
              <span className="w-11 h-11 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto mb-3">
                <UploadCloud className="w-5 h-5" />
              </span>
              <span className="block text-sm font-semibold text-white">
                {isUploading
                  ? 'Extracting line items & checking against PO Vault...'
                  : 'Choose an invoice file'}
              </span>
              <span className="block text-xs text-slate-400 mt-1">
                <span className="hidden sm:inline">You can also drag a file here. </span>
                Supports <span className="text-slate-200">PDF, TXT, CSV, JSON</span> natively, plus{' '}
                <span className="text-slate-200">PNG/JPG/Scanned PDFs</span> when a Gemini API key is configured.
              </span>
            </label>

            {/* Quick simulations + real downloadable sample PDFs */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="basis-full sm:basis-auto text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Sample invoices
                </span>
                <button
                  onClick={() => handleQuickUpload('match')}
                  disabled={isUploading}
                  className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-600 text-white text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Clean Matching Invoice
                </button>
                <button
                  onClick={() => handleQuickUpload('mismatch')}
                  disabled={isUploading}
                  className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-600 text-white text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Overcharge Discrepancy
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="basis-full sm:basis-auto text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Download sample PDFs
                </span>
                <button
                  onClick={() => handleDownloadSamplePdf('clean')}
                  className="min-h-11 sm:min-h-0 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5 text-emerald-400" />
                  Clean PDF
                </button>
                <button
                  onClick={() => handleDownloadSamplePdf('overcharged')}
                  className="min-h-11 sm:min-h-0 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5 text-amber-400" />
                  Overcharged PDF
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePasteExtraction} className="space-y-3">
            <textarea
              rows={8}
              value={pastedText}
              onChange={e => setPastedText(e.target.value)}
              placeholder="Paste raw invoice text or JSON here..."
              aria-label="Invoice text or JSON"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-base sm:text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                Try changing a price or quantity in the sample text above and click Extract &amp; Reconcile.
              </p>
              <button
                type="submit"
                disabled={isUploading}
                className="min-h-11 sm:min-h-0 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isUploading ? 'Extracting...' : 'Extract & Reconcile'}
              </button>
            </div>
          </form>
        )}

        {uploadError && (
          <div className="bg-amber-950/40 border border-amber-800/60 rounded-xl p-3.5 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{uploadError}</span>
            </div>
            {pendingManualFile && (
              <button
                onClick={handleOpenManualWithFile}
                className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shrink-0"
              >
                Open in Studio
              </button>
            )}
          </div>
        )}
      </div>

      {/* Invoices List Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="grid w-full grid-cols-2 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs sm:flex sm:w-auto" role="group" aria-label="Filter invoices by status">
              <button
                onClick={() => setActiveTab('all')}
                aria-pressed={activeTab === 'all'}
                className={`min-h-11 sm:min-h-0 px-2 sm:px-3 py-1.5 rounded-md font-medium transition-colors ${
                  activeTab === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({totalCount})
              </button>
              <button
                onClick={() => setActiveTab('flagged')}
                aria-pressed={activeTab === 'flagged'}
                className={`min-h-11 sm:min-h-0 px-2 sm:px-3 py-1.5 rounded-md font-medium transition-colors ${
                  activeTab === 'flagged' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Flagged ({flaggedCount})
              </button>
              <button
                onClick={() => setActiveTab('approved')}
                aria-pressed={activeTab === 'approved'}
                className={`min-h-11 sm:min-h-0 px-2 sm:px-3 py-1.5 rounded-md font-medium transition-colors ${
                  activeTab === 'approved' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Ready / Approved ({approvedOrSyncedCount})
              </button>
              <button
                onClick={() => setActiveTab('synced')}
                aria-pressed={activeTab === 'synced'}
                className={`min-h-11 sm:min-h-0 px-2 sm:px-3 py-1.5 rounded-md font-medium transition-colors ${
                  activeTab === 'synced' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Synced ({syncedCount})
              </button>
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search invoice, vendor, PO..."
                aria-label="Search invoices"
                className="min-h-11 sm:min-h-0 bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-base sm:text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 w-full"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {approvedInvoices.length > 0 && (
              <>
                <button
                  onClick={() =>
                    triggerDownload(
                      exportBatchInvoicesToCSV(approvedInvoices),
                      `reconai_approved_batch_${new Date().toISOString().split('T')[0]}.csv`,
                      'text/csv;charset=utf-8;'
                    )
                  }
                  className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  Export Approved CSV ({approvedInvoices.length})
                </button>
                <button
                  onClick={() => setShowBatchJson(true)}
                  className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs font-medium border border-slate-700 flex items-center gap-1.5"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  Batch QuickBooks JSON
                </button>
              </>
            )}
          </div>
        </div>

        <div className="lg:overflow-x-auto">
          <table className="block lg:table w-full text-left text-sm" role="table" aria-label="Invoices">
            <thead className="sr-only lg:not-sr-only bg-slate-950/60 text-slate-400 text-xs uppercase tracking-wider border-b border-slate-800" role="rowgroup">
              <tr role="row">
                <th scope="col" className="px-4 xl:px-6 py-3 font-semibold">Invoice &amp; Vendor</th>
                <th scope="col" className="px-4 xl:px-6 py-3 font-semibold">PO Reference</th>
                <th scope="col" className="px-4 xl:px-6 py-3 font-semibold">Billed vs Verified</th>
                <th scope="col" className="px-4 xl:px-6 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 xl:px-6 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="block lg:table-row-group p-3 lg:p-0 space-y-3 lg:space-y-0 lg:divide-y divide-slate-800/80" role="rowgroup">
              {filteredInvoices.map(inv => {
                const isFlagged = inv.status === 'FLAGGED';
                const isSynced = inv.status === 'SYNCED';
                const discrepancies = inv.reconciliation?.discrepancies || [];
                const origTotal = inv.original_snapshot?.total_amount ?? inv.total_amount;
                const savings = Number((origTotal - inv.total_amount).toFixed(2));

                return (
                  <tr key={inv.id} className="grid grid-cols-2 gap-x-3 gap-y-3 p-3 sm:p-4 rounded-xl border border-slate-700/80 bg-slate-950/40 lg:table-row lg:border-0 lg:bg-transparent lg:hover:bg-slate-800/40 transition-colors" role="row">
                    <td className="block col-span-2 min-w-0 lg:table-cell lg:px-4 xl:px-6 lg:py-4 [overflow-wrap:anywhere]" role="cell">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-white">{inv.invoice_number}</span>
                        {inv.extraction_source && inv.extraction_source !== 'demo' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-medium">
                            {inv.extraction_source === 'gemini_ai' ? 'Gemini AI' : inv.extraction_source === 'manual' ? 'Manual' : 'Parsed'}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{inv.vendor_name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Date: {inv.invoice_date} &bull; {inv.file_name}
                      </div>
                    </td>

                    <td className="block min-w-0 lg:table-cell lg:px-4 xl:px-6 lg:py-4 [overflow-wrap:anywhere]" role="cell">
                      <span className="mb-1 block lg:hidden text-xs text-slate-400" aria-hidden="true">Purchase order</span>
                      {inv.po_number ? (
                        <span className="inline-block max-w-full font-mono text-xs bg-slate-800 border border-slate-700 text-indigo-300 px-2.5 py-1 rounded">
                          {inv.po_number}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500 italic">No PO Listed</span>
                      )}
                    </td>

                    <td className="block min-w-0 lg:table-cell lg:px-4 xl:px-6 lg:py-4 [overflow-wrap:anywhere]" role="cell">
                      <span className="mb-1 block lg:hidden text-xs text-slate-400" aria-hidden="true">Total</span>
                      <div className="font-bold text-white font-mono">
                        ${inv.total_amount.toFixed(2)}
                      </div>
                      {savings > 0.01 ? (
                        <div className="text-[11px] text-emerald-400 font-medium">
                          Saved ${savings.toFixed(2)} from ${origTotal.toFixed(2)}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400">
                          {inv.line_items.length} line item{inv.line_items.length === 1 ? '' : 's'}
                        </div>
                      )}
                    </td>

                    <td className="block col-span-2 min-w-0 lg:table-cell lg:px-4 xl:px-6 lg:py-4" role="cell">
                      {isFlagged ? (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {discrepancies.length} Discrepanc{discrepancies.length === 1 ? 'y' : 'ies'}
                          </span>
                          <p className="text-xs lg:text-[11px] text-amber-300/80 [overflow-wrap:anywhere] lg:max-w-xs lg:truncate">
                            {discrepancies[0]?.message}
                          </p>
                        </div>
                      ) : isSynced ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          <CheckCheck className="w-3.5 h-3.5" />
                          Synced to ERP
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Auto-Approved
                        </span>
                      )}
                    </td>

                    <td className="block col-span-2 min-w-0 border-t border-slate-800 pt-3 lg:table-cell lg:border-0 lg:px-4 xl:px-6 lg:py-4 lg:text-right" role="cell">
                      <div className="flex items-center gap-2 lg:inline-flex lg:gap-1.5">
                        <button
                          onClick={() =>
                            triggerDownload(
                              exportInvoiceToCSV(inv),
                              `${inv.invoice_number}_reconciled.csv`,
                              'text/csv;charset=utf-8;'
                            )
                          }
                          title="Download CSV"
                          aria-label={`Download CSV for ${inv.invoice_number}`}
                          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-slate-700 lg:min-h-0 lg:min-w-0 lg:border-0 p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => deleteInvoice(inv.id)}
                          title="Remove Invoice"
                          aria-label={`Remove invoice ${inv.invoice_number}`}
                          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-slate-700 lg:min-h-0 lg:min-w-0 lg:border-0 p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                        <Link
                          href={`/reconcile/${inv.id}`}
                          className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 text-center text-xs font-semibold px-3 py-1.5 rounded-md transition-colors lg:min-h-0 lg:flex-none ${
                            isFlagged
                              ? 'bg-amber-600 hover:bg-amber-500 text-white'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          {isFlagged ? 'Fix in Studio' : 'Review Studio'}
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredInvoices.length === 0 && (
                <tr className="block lg:table-row" role="row">
                  <td colSpan={5} className="block lg:table-cell px-6 py-12 text-center text-slate-400 text-sm" role="cell">
                    No invoices found matching this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Audit Log */}
      {auditEvents.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            Live Reconciliation Audit Trail
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
            {auditEvents.slice(0, 8).map(evt => (
              <div
                key={evt.id}
                className="flex flex-col items-start justify-between gap-1 sm:flex-row sm:items-center sm:gap-4 py-1.5 px-2.5 rounded bg-slate-950/70 border border-slate-800/60"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 sm:flex-nowrap">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-indigo-300 shrink-0">
                    {evt.action}
                  </span>
                  <span className="text-slate-300 [overflow-wrap:anywhere] sm:truncate">{evt.details}</span>
                </div>
                <span className="text-[11px] text-slate-500 font-mono shrink-0">
                  {new Date(evt.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Batch QuickBooks JSON Modal */}
      {showBatchJson && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-4 sm:p-6 shadow-2xl space-y-4" role="dialog" aria-modal="true" aria-labelledby="batch-json-title">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <h3 id="batch-json-title" className="text-sm font-bold text-white flex items-center gap-2">
                <FileCode2 className="w-4 h-4 shrink-0 text-indigo-400" />
                QuickBooks Online Batch Bill API Payload ({approvedInvoices.length} Approved Bills)
              </h3>
              <button
                onClick={() => setShowBatchJson(false)}
                aria-label="Close QuickBooks JSON"
                className="min-h-11 min-w-11 shrink-0 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>
            <pre className="bg-slate-950 p-3 sm:p-4 rounded-lg text-xs font-mono text-emerald-400 overflow-auto max-h-[45dvh] sm:max-h-96 border border-slate-800">
              {JSON.stringify(exportBatchQuickBooksJSON(approvedInvoices), null, 2)}
            </pre>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                onClick={() =>
                  triggerDownload(
                    JSON.stringify(exportBatchQuickBooksJSON(approvedInvoices), null, 2),
                    `quickbooks_batch_${new Date().toISOString().split('T')[0]}.json`,
                    'application/json'
                  )
                }
                className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700"
              >
                Download JSON
              </button>
              <button
                onClick={() => setShowBatchJson(false)}
                className="min-h-11 sm:min-h-0 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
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
