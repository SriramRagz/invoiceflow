import { Info } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { formatINR } from '@/lib/format';
import type { PreviewTotals } from '@/lib/money';

export interface TotalsPreviewProps {
  totals: PreviewTotals;
  /** true = CGST + SGST, false = IGST, null = unknown (no client or profile yet). */
  intraState: boolean | null;
  /** Seller has no GSTIN: a Bill of Supply with no GST lines. */
  billOfSupply?: boolean;
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <dt className={strong ? 'font-semibold text-slate-900' : 'text-slate-600'}>{label}</dt>
      <dd className={strong ? 'text-lg font-semibold text-slate-900 tabular-nums' : 'font-medium text-slate-900 tabular-nums'}>
        {formatINR(value)}
      </dd>
    </div>
  );
}

/** Cosmetic live totals for the invoice form; the server computes the real amounts on save. */
export function TotalsPreview({ totals, intraState, billOfSupply = false }: TotalsPreviewProps) {
  return (
    <section aria-label="Totals preview" className="space-y-3">
      <dl className="space-y-2">
        <Row label="Subtotal" value={totals.subtotal} />
        {!billOfSupply && intraState === true && (
          <>
            <Row label="CGST" value={totals.cgst} />
            <Row label="SGST" value={totals.sgst} />
          </>
        )}
        {!billOfSupply && intraState === false && <Row label="IGST" value={totals.igst} />}
        {!billOfSupply && intraState === null && <Row label="GST" value={totals.igst} />}
        <Separator className="my-2" />
        <Row label="Total" value={totals.total} strong />
      </dl>
      {billOfSupply && (
        <p className="text-xs text-amber-700">
          No GSTIN in your business settings, so this will be a Bill of Supply with no GST.
        </p>
      )}
      {!billOfSupply && intraState === null && (
        <p className="text-xs text-slate-500">Select a client to see the CGST/SGST or IGST split.</p>
      )}
      <p className="flex items-start gap-1.5 text-xs text-slate-500">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Preview; final amounts are calculated when saved.
      </p>
    </section>
  );
}
