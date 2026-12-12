import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatINR } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  GST_RATES,
  emptyLine,
  type GstRateOption,
  type LineItemDraft,
  type LineItemErrors,
} from '@/components/invoices/invoiceFormUtils';

export interface LineItemsEditorProps {
  items: LineItemDraft[];
  onChange: (items: LineItemDraft[]) => void;
  /** Per-line errors keyed by LineItemDraft.key. */
  errors: Record<string, LineItemErrors>;
  /** Preview amounts (quantity × rate) aligned with `items`. */
  lineAmounts: string[];
  defaultGstRate: GstRateOption;
  disabled?: boolean;
  /** Error for the list as a whole (e.g. "Add at least one line item"). */
  listError?: string;
}

interface IconButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}

function IconButton({ label, onClick, disabled, danger, children }: IconButtonProps) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      whileHover={disabled ? undefined : { scale: 1.08 }}
      whileTap={disabled ? undefined : { scale: 0.92 }}
      className={cn(
        'inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4',
        danger ? 'hover:border-rose-200 hover:text-rose-600' : 'hover:border-indigo-200 hover:text-indigo-600',
      )}
    >
      {children}
    </motion.button>
  );
}

/** Editable invoice line items: add, remove and reorder rows. */
export function LineItemsEditor({
  items,
  onChange,
  errors,
  lineAmounts,
  defaultGstRate,
  disabled = false,
  listError,
}: LineItemsEditorProps) {
  const updateItem = (key: string, patch: Partial<Omit<LineItemDraft, 'key'>>) => {
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const removeItem = (key: string) => {
    onChange(items.filter((item) => item.key !== key));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const addItem = () => {
    onChange([...items, emptyLine(defaultGstRate)]);
  };

  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="mb-2 text-sm font-semibold text-slate-900">Line items</legend>

      <AnimatePresence initial={false}>
        {items.map((item, index) => {
          const lineErrors = errors[item.key] ?? {};
          const lineNo = index + 1;
          return (
            <motion.div
              key={item.key}
              layout
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.2 }}
              className="rounded-xl border border-slate-200 bg-white/60 p-4"
              aria-label={`Line item ${lineNo}`}
              role="group"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Item {lineNo}</span>
                <div className="flex items-center gap-1.5">
                  <IconButton label={`Move item ${lineNo} up`} onClick={() => moveItem(index, -1)} disabled={disabled || index === 0}>
                    <ArrowUp />
                  </IconButton>
                  <IconButton
                    label={`Move item ${lineNo} down`}
                    onClick={() => moveItem(index, 1)}
                    disabled={disabled || index === items.length - 1}
                  >
                    <ArrowDown />
                  </IconButton>
                  <IconButton
                    label={`Remove item ${lineNo}`}
                    onClick={() => removeItem(item.key)}
                    disabled={disabled || items.length === 1}
                    danger
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-12">
                <AnimatedInput
                  label="Description"
                  containerClassName="col-span-2 md:col-span-12"
                  value={item.description}
                  onChange={(e) => updateItem(item.key, { description: e.target.value })}
                  error={lineErrors.description}
                  placeholder="e.g. Website design"
                  maxLength={500}
                  required
                />
                <AnimatedInput
                  label="HSN/SAC"
                  containerClassName="col-span-1 md:col-span-2"
                  value={item.hsn_sac}
                  onChange={(e) => updateItem(item.key, { hsn_sac: e.target.value })}
                  error={lineErrors.hsn_sac}
                  placeholder="998314"
                  maxLength={8}
                />
                <AnimatedInput
                  label="Qty"
                  containerClassName="col-span-1 md:col-span-2"
                  inputMode="decimal"
                  value={item.quantity}
                  onChange={(e) => updateItem(item.key, { quantity: e.target.value })}
                  error={lineErrors.quantity}
                  placeholder="1"
                  required
                />
                <AnimatedInput
                  label="Rate (₹)"
                  containerClassName="col-span-1 md:col-span-3"
                  inputMode="decimal"
                  value={item.rate}
                  onChange={(e) => updateItem(item.key, { rate: e.target.value })}
                  error={lineErrors.rate}
                  placeholder="0.00"
                  required
                />
                <div className="col-span-1 space-y-1.5 md:col-span-2">
                  <label htmlFor={`gst-${item.key}`} className="block text-sm font-medium text-slate-700">
                    GST %
                  </label>
                  <Select
                    value={item.gst_rate}
                    onValueChange={(value) => updateItem(item.key, { gst_rate: value as GstRateOption })}
                    disabled={disabled}
                  >
                    <SelectTrigger id={`gst-${item.key}`} className="h-10 w-full rounded-xl bg-white/80">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GST_RATES.map((rate) => (
                        <SelectItem key={rate} value={rate}>
                          {rate}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2 flex flex-col justify-end md:col-span-3">
                  <span className="text-sm font-medium text-slate-700">Amount</span>
                  <span className="flex h-10 items-center justify-end text-sm font-semibold text-slate-900 tabular-nums md:justify-start">
                    {formatINR(lineAmounts[index] ?? '0')}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {listError && <p className="text-sm text-rose-600">{listError}</p>}

      <GradientButton variant="secondary" size="sm" icon={<Plus />} onClick={addItem} disabled={disabled}>
        Add item
      </GradientButton>
    </fieldset>
  );
}
