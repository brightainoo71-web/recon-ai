# ReconAI — Micro-ETL Document Reconciliation & Accounting Sync

An AI-powered B2B SaaS engine that automates invoice line-item extraction, cross-references them against active Purchase Orders (POs), flags pricing/quantity discrepancies, and syncs verified bills directly to accounting software (QuickBooks / Xero / CSV).

---

## 🌟 Key Features

1. **Dashboard & Ingestion:**
   * Instant invoice intake with simulated demo uploads (Happy Path vs Discrepancy Path).
   * Key operational metrics (Auto-Match Rate %, Flagged Count, Reconciled Volume).
2. **Purchase Order Vault (`/pos`):**
   * Centralized repository of authorized PO budgets and item limits.
   * Interactive modal to add new POs with real-time budget calculations.
3. **Reconciliation Studio (`/reconcile/[id]`):**
   * **Side-by-Side Split View:** Source PDF document preview on the left, interactive editable line-item grid on the right.
   * **Real-time Tolerance Engine:** Detects price overcharges (> $0.05 tolerance), quantity overages, unauthorized SKUs, and math balance errors.
   * **In-Line Correction:** Edit quantities or unit prices with instant recalculation.
4. **Universal Export & Fallbacks:**
   * One-click CSV export (safety net for any accounting tool).
   * Direct QuickBooks Online Bill API payload generation.
5. **Database Ready for Supabase:**
   * Includes `supabase/schema.sql` with multi-tenant tables, foreign keys, and Row Level Security (RLS).

---

## 🚀 Getting Started

### 1. Run the Development Server
```bash
npm run dev
```

Open [https://recon-ai-khaki.vercel.app/](https://recon-ai-khaki.vercel.app/) in your browser.

---

## 🏗️ Architecture & Philosophy

```
[Inbound Invoice PDF]
        │
        ▼
[Multimodal Extraction] ──► [Strict JSON Schema]
                                    │
                                    ▼
                         [Deterministic Reconciliation Engine]
                                    │
                  ┌─────────────────┴─────────────────┐
                  ▼                                   ▼
      [Zero-Touch Match]                     [Flagged Discrepancy]
                  │                                   │
                  │                          [Split-Screen Studio]
                  │                           (Human Verification)
                  │                                   │
                  └─────────────────┬─────────────────┘
                                    │
                                    ▼
                      [Accounting Sync / CSV Export]
```

---

## 💰 Cost to Run ($0 Bootstrap Stack)
* **AI API:** Google AI Studio (Gemini Flash free tier).
* **Database & Auth:** Supabase Free Tier (PostgreSQL + RLS).
* **Hosting:** Vercel Free Hobby Tier.
* **Storage:** Cloudflare R2 / Supabase Storage.
