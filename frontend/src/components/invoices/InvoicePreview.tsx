import { GlassCard } from '@/components/ui/GlassCard';
import { Separator } from '@/components/ui/separator';
import { formatDate, formatINR } from '@/lib/format';
import { fromPaise, lineAmountPaise } from '@/lib/money';
import type { BusinessProfile, Client, InvoiceDetail } from '@/types';

export interface InvoicePreviewProps {
  invoice: InvoiceDetail;
  profile: BusinessProfile | null;
  /** Full client record (address, GSTIN); falls back to the invoice's embedded client. */
  client: Client | null;
}

/** "2.00" → "2", "2.50" → "2.5" (display only). */
function trimDecimal(value: string): string {
  if (!value.includes('.')) return value;
  return value.replace(/\.?0+$/, '');
}

function addressLines(entity: {
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string;
  state_code: string;
  pincode: string | null;
}): string[] {
  const cityLine = [entity.city, entity.pincode].filter(Boolean).join(' - ');
  return [
    entity.address_line1,
    entity.address_line2,
    cityLine || null,
    `${entity.state} (${entity.state_code})`,
  ].filter((line): line is string => Boolean(line));
}

function TotalRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between gap-6 text-base font-semibold text-slate-900' : 'flex justify-between gap-6 text-sm text-slate-600'}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatINR(value)}</dd>
    </div>
  );
}

/** Paper-style invoice rendering of an InvoiceDetail. */
export function InvoicePreview({ invoice, profile, client }: InvoicePreviewProps) {
  const items = [...invoice.items].sort((a, b) => a.position - b.position);
  const intra = invoice.tax_type === 'intra_state';

  return (
    <GlassCard hoverable={false} className="p-3 sm:p-4">
      <article
        aria-label={`Invoice ${invoice.invoice_number}`}
        className="rounded-xl bg-white p-5 text-slate-800 shadow-sm ring-1 ring-slate-200 sm:p-8"
      >
        <header className="flex flex-col gap-6 sm:flex-row sm:justify-between">
          <div className="space-y-1 text-sm">
            <p className="text-lg font-bold text-slate-900">{profile?.business_name ?? 'Your business'}</p>
            {profile && addressLines(profile).map((line) => <p key={line} className="text-slate-600">{line}</p>)}
            {profile?.gstin && <p className="font-medium">GSTIN: {profile.gstin}</p>}
            {(profile?.email || profile?.phone) && (
              <p className="text-slate-600">{[profile.email, profile.phone].filter(Boolean).join(' · ')}</p>
            )}
          </div>
          <div className="space-y-1 text-sm sm:text-right">
            <p className="text-xl font-bold tracking-wide text-indigo-700">
              {invoice.document_type === 'bill_of_supply' ? 'BILL OF SUPPLY' : 'TAX INVOICE'}
            </p>
            <p className="font-semibold text-slate-900">{invoice.invoice_number}</p>
            <p className="text-slate-600">Issue date: {formatDate(invoice.issue_date)}</p>
            <p className="text-slate-600">Due date: {formatDate(invoice.due_date)}</p>
            {invoice.paid_at && <p className="font-medium text-emerald-700">Paid on {formatDate(invoice.paid_at)}</p>}
          </div>
        </header>

        <Separator className="my-6" />

        <section aria-label="Bill to" className="space-y-1 text-sm">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Bill to</p>
          <p className="font-semibold text-slate-900">{client?.name ?? invoice.client.name}</p>
          {(client?.company ?? invoice.client.company) && <p>{client?.company ?? invoice.client.company}</p>}
          {client && addressLines(client).map((line) => <p key={line} className="text-slate-600">{line}</p>)}
          {client?.gstin && <p className="font-medium">GSTIN: {client.gstin}</p>}
          {(client?.email ?? invoice.client.email) && (
            <p className="text-slate-600">{client?.email ?? invoice.client.email}</p>
          )}
        </section>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs tracking-wide text-slate-500 uppercase">
                <th scope="col" className="py-2 pr-2 font-semibold">#</th>
                <th scope="col" className="py-2 pr-2 font-semibold">Description</th>
                <th scope="col" className="py-2 pr-2 font-semibold">HSN/SAC</th>
                <th scope="col" className="py-2 pr-2 text-right font-semibold">Qty</th>
                <th scope="col" className="py-2 pr-2 text-right font-semibold">Rate</th>
                <th scope="col" className="py-2 pr-2 text-right font-semibold">GST</th>
                <th scope="col" className="py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={item.id ?? index} className="border-b border-slate-100 align-top">
                  <td className="py-2.5 pr-2 text-slate-500">{index + 1}</td>
                  <td className="py-2.5 pr-2 whitespace-pre-line">{item.description}</td>
                  <td className="py-2.5 pr-2 text-slate-600">{item.hsn_sac ?? '—'}</td>
                  <td className="py-2.5 pr-2 text-right tabular-nums">{trimDecimal(item.quantity)}</td>
                  <td className="py-2.5 pr-2 text-right tabular-nums">{formatINR(item.rate)}</td>
                  <td className="py-2.5 pr-2 text-right tabular-nums">{trimDecimal(item.gst_rate)}%</td>
                  <td className="py-2.5 text-right font-medium tabular-nums">
                    {formatINR(item.amount ?? fromPaise(lineAmountPaise(item.quantity, item.rate)))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-1.5">
            <TotalRow label="Subtotal" value={invoice.subtotal} />
            {intra ? (
              <>
                <TotalRow label="CGST" value={invoice.cgst_amount} />
                <TotalRow label="SGST" value={invoice.sgst_amount} />
              </>
            ) : (
              <TotalRow label="IGST" value={invoice.igst_amount} />
            )}
            <Separator className="my-2" />
            <TotalRow label="Total" value={invoice.total} strong />
          </dl>
        </div>

        {(invoice.notes || profile?.bank_details || invoice.payment_reference) && (
          <footer className="mt-8 grid gap-6 border-t border-slate-200 pt-6 text-sm sm:grid-cols-2">
            {invoice.notes && (
              <div>
                <p className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Notes</p>
                <p className="whitespace-pre-line text-slate-700">{invoice.notes}</p>
              </div>
            )}
            {profile?.bank_details && (
              <div>
                <p className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Bank details</p>
                <p className="whitespace-pre-line text-slate-700">{profile.bank_details}</p>
              </div>
            )}
            {invoice.payment_reference && (
              <div>
                <p className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Payment reference</p>
                <p className="text-slate-700">{invoice.payment_reference}</p>
              </div>
            )}
          </footer>
        )}
      </article>
    </GlassCard>
  );
}
