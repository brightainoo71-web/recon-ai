'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Invoice,
  PurchaseOrder,
  ReconSettings,
  AuditEvent,
  InvoiceSnapshot,
} from '@/lib/types';
import { INITIAL_INVOICES, INITIAL_PURCHASE_ORDERS } from '@/lib/mockData';
import { reconcileInvoiceWithPO } from '@/lib/reconciliation';

const STORAGE_KEYS = {
  POS: 'reconai_pos_v1',
  INVOICES: 'reconai_invoices_v1',
  SETTINGS: 'reconai_settings_v1',
  AUDIT: 'reconai_audit_v1',
};

const DEFAULT_SETTINGS: ReconSettings = {
  priceToleranceDollar: 0.05,
  allowPartialQuantity: false,
  geminiApiKey: '',
};

function makeSnapshot(inv: Invoice): InvoiceSnapshot {
  return {
    po_number: inv.po_number,
    subtotal: inv.subtotal,
    tax_amount: inv.tax_amount,
    shipping_amount: inv.shipping_amount,
    total_amount: inv.total_amount,
    line_items: inv.line_items.map(item => ({ ...item })),
  };
}

function reconcileInvoicesList(
  invoices: Invoice[],
  pos: PurchaseOrder[],
  settings: ReconSettings
): Invoice[] {
  return invoices.map(inv => {
    const snapshot = inv.original_snapshot || makeSnapshot(inv);
    const result = reconcileInvoiceWithPO(inv, pos, {
      priceToleranceDollar: settings.priceToleranceDollar,
      allowPartialQuantity: settings.allowPartialQuantity,
    });

    const nextStatus =
      inv.status === 'SYNCED' && result.status === 'AUTO_APPROVED'
        ? 'SYNCED'
        : result.status;

    return {
      ...inv,
      original_snapshot: snapshot,
      status: nextStatus,
      reconciliation: {
        ...result,
        status: nextStatus,
      },
    };
  });
}

function safeLocalStorageSet(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // If localStorage quota is exceeded (e.g. large base64 file_url), retry without file_url
    if (key === STORAGE_KEYS.INVOICES && Array.isArray(value)) {
      try {
        const stripped = (value as Invoice[]).map(inv => ({ ...inv, file_url: undefined }));
        localStorage.setItem(key, JSON.stringify(stripped));
      } catch {
        // Ignore if storage unavailable
      }
    }
  }
}

interface ReconContextValue {
  invoices: Invoice[];
  purchaseOrders: PurchaseOrder[];
  settings: ReconSettings;
  auditEvents: AuditEvent[];
  hydrated: boolean;
  addInvoice: (invoice: Invoice) => Invoice;
  updateInvoice: (id: string, updater: (prev: Invoice) => Invoice) => void;
  resetInvoiceToOriginal: (id: string) => void;
  approveAndSyncInvoice: (id: string, note?: string) => void;
  deleteInvoice: (id: string) => void;
  addPurchaseOrder: (po: PurchaseOrder) => void;
  updatePurchaseOrder: (id: string, updated: PurchaseOrder) => void;
  deletePurchaseOrder: (id: string) => void;
  updateSettings: (partial: Partial<ReconSettings>) => void;
  resetDemoData: () => void;
}

const ReconContext = createContext<ReconContextValue | null>(null);

export function ReconProvider({ children }: { children: React.ReactNode }) {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(INITIAL_PURCHASE_ORDERS);
  const [settings, setSettings] = useState<ReconSettings>(DEFAULT_SETTINGS);
  const [invoices, setInvoices] = useState<Invoice[]>(() =>
    reconcileInvoicesList(INITIAL_INVOICES, INITIAL_PURCHASE_ORDERS, DEFAULT_SETTINGS)
  );
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage on mount
  useEffect(() => {
    try {
      const savedPOs = localStorage.getItem(STORAGE_KEYS.POS);
      const savedInvoices = localStorage.getItem(STORAGE_KEYS.INVOICES);
      const savedSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      const savedAudit = localStorage.getItem(STORAGE_KEYS.AUDIT);

      const pos: PurchaseOrder[] = savedPOs ? JSON.parse(savedPOs) : INITIAL_PURCHASE_ORDERS;
      const stg: ReconSettings = savedSettings
        ? { ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) }
        : DEFAULT_SETTINGS;
      const invs: Invoice[] = savedInvoices ? JSON.parse(savedInvoices) : INITIAL_INVOICES;
      const audits: AuditEvent[] = savedAudit ? JSON.parse(savedAudit) : [];

      setPurchaseOrders(pos);
      setSettings(stg);
      setInvoices(reconcileInvoicesList(invs, pos, stg));
      setAuditEvents(audits);
    } catch {
      setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
      setSettings(DEFAULT_SETTINGS);
      setInvoices(
        reconcileInvoicesList(INITIAL_INVOICES, INITIAL_PURCHASE_ORDERS, DEFAULT_SETTINGS)
      );
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    safeLocalStorageSet(STORAGE_KEYS.POS, purchaseOrders);
  }, [purchaseOrders, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    safeLocalStorageSet(STORAGE_KEYS.INVOICES, invoices);
  }, [invoices, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    safeLocalStorageSet(STORAGE_KEYS.SETTINGS, settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    safeLocalStorageSet(STORAGE_KEYS.AUDIT, auditEvents);
  }, [auditEvents, hydrated]);

  const appendAudit = useCallback(
    (action: string, details: string, ids?: { invoice_id?: string; po_id?: string }) => {
      const event: AuditEvent = {
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        action,
        details,
        ...ids,
      };
      setAuditEvents(prev => [event, ...prev].slice(0, 50));
    },
    []
  );

  const addInvoice = useCallback(
    (rawInvoice: Invoice): Invoice => {
      const snapshot = rawInvoice.original_snapshot || makeSnapshot(rawInvoice);
      const result = reconcileInvoiceWithPO(rawInvoice, purchaseOrders, {
        priceToleranceDollar: settings.priceToleranceDollar,
        allowPartialQuantity: settings.allowPartialQuantity,
      });

      const reconciled: Invoice = {
        ...rawInvoice,
        original_snapshot: snapshot,
        status: result.status,
        reconciliation: result,
      };

      setInvoices(prev => [reconciled, ...prev]);
      appendAudit(
        'INVOICE_INGESTED',
        `Ingested ${reconciled.invoice_number} ($${reconciled.total_amount.toFixed(2)}) → ${reconciled.status}`,
        { invoice_id: reconciled.id }
      );
      return reconciled;
    },
    [purchaseOrders, settings, appendAudit]
  );

  const updateInvoice = useCallback(
    (id: string, updater: (prev: Invoice) => Invoice) => {
      setInvoices(prev =>
        prev.map(inv => {
          if (inv.id !== id) return inv;
          const next = updater(inv);
          const result = reconcileInvoiceWithPO(next, purchaseOrders, {
            priceToleranceDollar: settings.priceToleranceDollar,
            allowPartialQuantity: settings.allowPartialQuantity,
          });
          return {
            ...next,
            original_snapshot: next.original_snapshot || makeSnapshot(inv),
            status: result.status,
            reconciliation: result,
          };
        })
      );
    },
    [purchaseOrders, settings]
  );

  const resetInvoiceToOriginal = useCallback(
    (id: string) => {
      setInvoices(prev =>
        prev.map(inv => {
          if (inv.id !== id || !inv.original_snapshot) return inv;
          const restored: Invoice = {
            ...inv,
            po_number: inv.original_snapshot.po_number,
            subtotal: inv.original_snapshot.subtotal,
            tax_amount: inv.original_snapshot.tax_amount,
            shipping_amount: inv.original_snapshot.shipping_amount,
            total_amount: inv.original_snapshot.total_amount,
            line_items: inv.original_snapshot.line_items.map(item => ({ ...item })),
          };
          const result = reconcileInvoiceWithPO(restored, purchaseOrders, {
            priceToleranceDollar: settings.priceToleranceDollar,
            allowPartialQuantity: settings.allowPartialQuantity,
          });
          return {
            ...restored,
            status: result.status,
            reconciliation: result,
          };
        })
      );
      appendAudit('INVOICE_RESET', 'Reverted line-item edits back to original vendor invoice.', {
        invoice_id: id,
      });
    },
    [purchaseOrders, settings, appendAudit]
  );

  const approveAndSyncInvoice = useCallback(
    (id: string, note?: string) => {
      setInvoices(prev =>
        prev.map(inv => {
          if (inv.id !== id) return inv;
          return {
            ...inv,
            status: 'SYNCED',
            notes: note || inv.notes,
            approved_at: new Date().toISOString(),
          };
        })
      );
      appendAudit(
        'INVOICE_SYNCED',
        note ? `Approved & synced (${note})` : 'Approved & synced to accounting ledger.',
        { invoice_id: id }
      );
    },
    [appendAudit]
  );

  const deleteInvoice = useCallback(
    (id: string) => {
      setInvoices(prev => prev.filter(i => i.id !== id));
      appendAudit('INVOICE_DELETED', `Removed invoice ${id}`, { invoice_id: id });
    },
    [appendAudit]
  );

  const addPurchaseOrder = useCallback(
    (po: PurchaseOrder) => {
      setPurchaseOrders(prev => {
        const nextPOs = [po, ...prev];
        setInvoices(currInvs => reconcileInvoicesList(currInvs, nextPOs, settings));
        return nextPOs;
      });
      appendAudit(
        'PO_CREATED',
        `Added ${po.po_number} for ${po.vendor_name} ($${po.total_amount.toFixed(2)})`,
        { po_id: po.id }
      );
    },
    [settings, appendAudit]
  );

  const updatePurchaseOrder = useCallback(
    (id: string, updated: PurchaseOrder) => {
      setPurchaseOrders(prev => {
        const nextPOs = prev.map(po => (po.id === id ? updated : po));
        setInvoices(currInvs => reconcileInvoicesList(currInvs, nextPOs, settings));
        return nextPOs;
      });
      appendAudit('PO_UPDATED', `Updated ${updated.po_number} (${updated.status})`, {
        po_id: id,
      });
    },
    [settings, appendAudit]
  );

  const deletePurchaseOrder = useCallback(
    (id: string) => {
      setPurchaseOrders(prev => {
        const nextPOs = prev.filter(po => po.id !== id);
        setInvoices(currInvs => reconcileInvoicesList(currInvs, nextPOs, settings));
        return nextPOs;
      });
      appendAudit('PO_DELETED', `Deleted PO ${id}`, { po_id: id });
    },
    [settings, appendAudit]
  );

  const updateSettings = useCallback(
    (partial: Partial<ReconSettings>) => {
      setSettings(prev => {
        const next = { ...prev, ...partial };
        setInvoices(currInvs => reconcileInvoicesList(currInvs, purchaseOrders, next));
        return next;
      });
      appendAudit('RULES_UPDATED', 'Updated reconciliation engine tolerance or extraction settings.');
    },
    [purchaseOrders, appendAudit]
  );

  const resetDemoData = useCallback(() => {
    setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
    setSettings(DEFAULT_SETTINGS);
    setInvoices(
      reconcileInvoicesList(INITIAL_INVOICES, INITIAL_PURCHASE_ORDERS, DEFAULT_SETTINGS)
    );
    setAuditEvents([
      {
        id: `evt-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'DEMO_RESET',
        details: 'Restored default Purchase Orders and sample Invoices.',
      },
    ]);
  }, []);

  return (
    <ReconContext.Provider
      value={{
        invoices,
        purchaseOrders,
        settings,
        auditEvents,
        hydrated,
        addInvoice,
        updateInvoice,
        resetInvoiceToOriginal,
        approveAndSyncInvoice,
        deleteInvoice,
        addPurchaseOrder,
        updatePurchaseOrder,
        deletePurchaseOrder,
        updateSettings,
        resetDemoData,
      }}
    >
      {children}
    </ReconContext.Provider>
  );
}

export function useRecon() {
  const ctx = useContext(ReconContext);
  if (!ctx) {
    throw new Error('useRecon must be used inside ReconProvider');
  }
  return ctx;
}
