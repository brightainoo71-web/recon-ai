'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  FileSpreadsheet,
  ShieldCheck,
  FileCheck,
  SlidersHorizontal,
  RotateCcw,
  KeyRound,
  X,
} from 'lucide-react';
import { useRecon } from '@/context/ReconContext';

export function Navbar() {
  const pathname = usePathname();
  const { settings, updateSettings, resetDemoData, invoices } = useRecon();
  const [showSettings, setShowSettings] = useState(false);
  const [toleranceInput, setToleranceInput] = useState(String(settings.priceToleranceDollar));
  const [allowPartial, setAllowPartial] = useState(settings.allowPartialQuantity);
  const [apiKeyInput, setApiKeyInput] = useState(settings.geminiApiKey || '');

  const flaggedCount = invoices.filter(i => i.status === 'FLAGGED').length;

  const openSettings = () => {
    setToleranceInput(String(settings.priceToleranceDollar));
    setAllowPartial(settings.allowPartialQuantity);
    setApiKeyInput(settings.geminiApiKey || '');
    setShowSettings(true);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTol = Math.max(0, Number(toleranceInput) || 0);
    updateSettings({
      priceToleranceDollar: parsedTol,
      allowPartialQuantity: allowPartial,
      geminiApiKey: apiKeyInput.trim(),
    });
    setShowSettings(false);
  };

  const handleReset = () => {
    resetDemoData();
    setShowSettings(false);
  };

  const isDashboard = pathname === '/' || pathname.startsWith('/reconcile');
  const isPOs = pathname.startsWith('/pos');

  return (
    <>
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-40">
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2 sm:px-6 lg:flex lg:h-16 lg:gap-6 lg:px-8 lg:py-0">
          <Link href="/" className="group flex min-h-11 min-w-0 items-center gap-2.5 justify-self-start">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white shadow-lg shadow-indigo-500/20 transition-transform group-hover:scale-105">
              <ShieldCheck className="w-5 h-5 text-indigo-100" />
            </div>
            <div>
              <div className="font-bold text-lg tracking-tight flex items-center gap-2">
                ReconAI
                <span className="hidden rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-400 sm:inline">
                  AP Automation
                </span>
              </div>
              <p className="hidden text-[11px] leading-none text-slate-400 sm:block">
                Verify Vendor Bills Before You Pay
              </p>
            </div>
          </Link>

          <nav aria-label="Main navigation" className="col-span-2 row-start-2 grid grid-cols-2 items-center gap-1 lg:mr-auto lg:flex">
            <Link
              href="/"
              aria-current={pathname === '/' ? 'page' : undefined}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors lg:px-3 ${
                isDashboard
                  ? 'bg-slate-800 text-white border border-slate-700/80'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <FileCheck className="w-4 h-4 shrink-0 text-indigo-400" />
              <span className="hidden lg:inline">Invoices &amp; Studio</span>
              <span className="lg:hidden">Invoices</span>
              {flaggedCount > 0 && (
                <span className="text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.2 rounded-full">
                  {flaggedCount}
                </span>
              )}
            </Link>
            <Link
              href="/pos"
              aria-current={isPOs ? 'page' : undefined}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors lg:px-3 ${
                isPOs
                  ? 'bg-slate-800 text-white border border-slate-700/80'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-400" />
              <span className="hidden lg:inline">Approved Orders (PO Vault)</span>
              <span className="lg:hidden">PO Vault</span>
            </Link>
          </nav>

          <button
            type="button"
            onClick={openSettings}
            className="col-start-2 row-start-1 flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
            title="Configure Tolerance Rules & AI Extraction"
            aria-haspopup="dialog"
          >
            <span className="hidden h-2 w-2 rounded-full bg-emerald-400 motion-safe:animate-pulse lg:block" />
            <span className="lg:hidden">Settings</span>
            <span className="hidden lg:inline">
              Tolerance &plusmn;${settings.priceToleranceDollar.toFixed(2)}
            </span>
            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
          </button>
        </div>
      </header>

      {showSettings && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recon-settings-title"
            onKeyDown={e => {
              if (e.key === 'Escape') setShowSettings(false);
            }}
            className="w-full max-w-lg max-h-[calc(100dvh-1.5rem)] space-y-5 overflow-y-auto overscroll-contain rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-6"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 id="recon-settings-title" className="flex items-center gap-2 text-base font-bold text-white">
                  <SlidersHorizontal className="w-4 h-4 shrink-0 text-indigo-400" />
                  Reconciliation Rules &amp; Extraction Settings
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Adjust matching strictness and optional AI OCR settings. Changes re-evaluate all invoices immediately.
                </p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
                className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label htmlFor="price-tolerance" className="block text-xs font-semibold text-slate-200 mb-1">
                  Unit Price Overcharge Tolerance (USD)
                </label>
                <p className="text-[11px] text-slate-400 mb-2">
                  Invoices billing more than PO price + tolerance are automatically flagged.
                </p>
                <input
                  id="price-tolerance"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={toleranceInput}
                  onChange={e => setToleranceInput(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-base text-white focus:border-indigo-500 focus:outline-none sm:text-sm"
                />
              </div>

              <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPartial}
                  onChange={e => setAllowPartial(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-900 text-indigo-600"
                />
                <div>
                  <div className="text-xs font-semibold text-white">
                    Allow Partial Shipments Without Warning
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    When unchecked, billing fewer items than ordered on the PO adds a partial-shipment warning.
                  </div>
                </div>
              </label>

              <div>
                <label htmlFor="gemini-api-key" className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 mb-1">
                  <KeyRound className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                  Optional Gemini API Key (For Scanned PDF / Photo OCR)
                </label>
                <p className="text-[11px] text-slate-400 mb-2">
                  Not required for testing text PDFs, JSON, CSV, or demos. Stored only in your browser&apos;s localStorage.
                </p>
                <input
                  id="gemini-api-key"
                  type="password"
                  placeholder="AIza... (optional)"
                  value={apiKeyInput}
                  onChange={e => setApiKeyInput(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-base text-white focus:border-indigo-500 focus:outline-none sm:text-sm"
                />
              </div>

              <div className="flex flex-col gap-2 border-t border-slate-800 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex min-h-11 items-center justify-center gap-1.5 self-start rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-red-800/60 hover:bg-red-950/60 hover:text-red-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Demo Data
                </button>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="min-h-11 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    Save &amp; Re-Verify
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
