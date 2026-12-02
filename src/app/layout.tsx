import type { Metadata } from 'next';
import './globals.css';
import { ReconProvider } from '@/context/ReconContext';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'ReconAI - Automated Document Reconciliation & Sync',
  description: 'AI-Powered Invoice & Purchase Order Reconciliation Engine for B2B Ops',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 flex flex-col min-h-screen">
        <ReconProvider>
          <Navbar />

          {/* Main Body */}
          <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
            {children}
          </main>

          {/* Footer */}
          <footer className="border-t border-slate-800/80 bg-slate-950/80 py-6 text-center text-xs text-slate-500">
            <p>ReconAI &copy; 2026. Automated Invoice Verification &amp; Accounting Sync.</p>
          </footer>
        </ReconProvider>
      </body>
    </html>
  );
}
