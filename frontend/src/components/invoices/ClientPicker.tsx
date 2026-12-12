import { motion } from 'framer-motion';
import { Check, Loader2, Search, UserPlus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GradientButton } from '@/components/ui/GradientButton';
import { Skeleton } from '@/components/ui/skeleton';
import { useInvoiceClientOptions } from '@/hooks/useInvoices';
import { getApiErrorMessage } from '@/services/api';
import { cn } from '@/lib/utils';
import type { Client } from '@/types';

export interface ClientPickerProps {
  value: number | null;
  /** The resolved selected client (may come from a separate fetch). */
  selectedClient: Client | null;
  onChange: (client: Client) => void;
  error?: string;
  disabled?: boolean;
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function clientSubtitle(client: Client): string {
  return [client.company, client.email, client.state].filter(Boolean).join(' · ');
}

/** Searchable client list for the invoice form. */
export function ClientPicker({ value, selectedClient, onChange, error, disabled = false }: ClientPickerProps) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(value === null);
  const debouncedSearch = useDebouncedValue(search, 250);
  const { data: clients, isLoading, isError, error: queryError, isFetching } = useInvoiceClientOptions(debouncedSearch);
  const listId = useId();
  const errorId = useId();

  const showList = open || value === null;

  if (!showList && selectedClient) {
    return (
      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-slate-700">Client</span>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{selectedClient.name}</p>
            <p className="truncate text-xs text-slate-500">{clientSubtitle(selectedClient)}</p>
          </div>
          <GradientButton variant="secondary" size="sm" onClick={() => setOpen(true)} disabled={disabled}>
            Change
          </GradientButton>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <AnimatedInput
        label="Client"
        type="search"
        placeholder="Search clients by name, company or email"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        disabled={disabled}
        aria-controls={listId}
        aria-describedby={error ? errorId : undefined}
      />
      <div
        id={listId}
        role="listbox"
        aria-label="Clients"
        className={cn(
          'max-h-60 overflow-y-auto rounded-xl border bg-white/70 p-1',
          error ? 'border-rose-300' : 'border-slate-200',
        )}
      >
        {isLoading ? (
          <div className="space-y-2 p-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isError ? (
          <p className="p-3 text-sm text-rose-600">{getApiErrorMessage(queryError)}</p>
        ) : !clients || clients.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-4 text-center text-sm text-slate-500">
            <p>{debouncedSearch.trim() ? 'No clients match your search.' : 'You have no clients yet.'}</p>
            <Link
              to="/clients/new"
              className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:text-indigo-700"
            >
              <UserPlus className="size-4" aria-hidden="true" />
              Add a client
            </Link>
          </div>
        ) : (
          clients.map((client) => {
            const selected = client.id === value;
            return (
              <motion.button
                key={client.id}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={disabled}
                onClick={() => {
                  onChange(client);
                  setOpen(false);
                  setSearch('');
                }}
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.99 }}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                  selected ? 'bg-indigo-50 text-indigo-900' : 'hover:bg-slate-100',
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{client.name}</span>
                  <span className="block truncate text-xs text-slate-500">{clientSubtitle(client)}</span>
                </span>
                {selected && <Check className="size-4 shrink-0 text-indigo-600" aria-hidden="true" />}
              </motion.button>
            );
          })
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        {error ? (
          <p id={errorId} className="text-sm text-rose-600">
            {error}
          </p>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-slate-400">
            <Search className="size-3" aria-hidden="true" />
            Showing up to 100 clients
          </span>
        )}
        <div className="flex items-center gap-2">
          {isFetching && !isLoading && <Loader2 className="size-4 animate-spin text-slate-400" aria-label="Searching" />}
          {value !== null && selectedClient && (
            <GradientButton variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Keep {selectedClient.name}
            </GradientButton>
          )}
        </div>
      </div>
    </div>
  );
}
