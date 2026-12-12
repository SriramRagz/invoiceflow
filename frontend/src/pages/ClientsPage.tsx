import { motion } from 'framer-motion';
import { AlertCircle, Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClientsEmptyState } from '@/components/clients/ClientsEmptyState';
import { ClientsListSkeleton } from '@/components/clients/ClientsListSkeleton';
import { ClientsPagination } from '@/components/clients/ClientsPagination';
import { ClientsTable } from '@/components/clients/ClientsTable';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { useClients } from '@/hooks/useClients';
import { getApiErrorMessage } from '@/services/api';
import { CLIENTS_PAGE_SIZE } from '@/services/clientService';

const SEARCH_DEBOUNCE_MS = 300;

function parsePage(raw: string | null): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export default function ClientsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') ?? '';
  const page = parsePage(searchParams.get('page'));

  // Local input value, debounced into the `?search=` URL param.
  const [searchInput, setSearchInput] = useState(urlSearch);
  const [syncedUrlSearch, setSyncedUrlSearch] = useState(urlSearch);
  if (urlSearch !== syncedUrlSearch) {
    // URL changed externally (back/forward, nav link): reflect it in the input.
    setSyncedUrlSearch(urlSearch);
    setSearchInput(urlSearch);
  }

  useEffect(() => {
    if (searchInput === urlSearch) return undefined;
    const timer = window.setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (searchInput.trim()) next.set('search', searchInput);
          else next.delete('search');
          next.delete('page');
          return next;
        },
        { replace: true },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, urlSearch, setSearchParams]);

  const search = urlSearch.trim();
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useClients({ search, page });

  const setPage = (nextPage: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextPage <= 1) next.delete('page');
      else next.set('page', String(nextPage));
      return next;
    });
  };

  const clearSearch = () => {
    setSearchInput('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('search');
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  const renderContent = () => {
    if (isPending) return <ClientsListSkeleton />;
    if (isError) {
      return (
        <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-10 text-center">
          <AlertCircle className="size-6 text-rose-500" aria-hidden="true" />
          <p className="text-sm text-slate-600">{getApiErrorMessage(error)}</p>
          <GradientButton variant="secondary" onClick={() => void refetch()}>
            Try again
          </GradientButton>
        </GlassCard>
      );
    }
    if (data.items.length === 0) {
      if (page > 1 && data.total > 0) {
        return (
          <GlassCard hoverable={false} className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-slate-600">This page is empty.</p>
            <GradientButton variant="secondary" onClick={() => setPage(1)}>
              Go to first page
            </GradientButton>
          </GlassCard>
        );
      }
      return <ClientsEmptyState search={search} onClearSearch={clearSearch} />;
    }
    return (
      <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        <ClientsTable clients={data.items} />
        {data.total > data.page_size && (
          <ClientsPagination
            page={data.page}
            pageSize={data.page_size || CLIENTS_PAGE_SIZE}
            total={data.total}
            onPageChange={setPage}
            disabled={isFetching}
          />
        )}
      </div>
    );
  };

  return (
    <PageWrapper
      title="Clients"
      description="Manage the people and companies you bill."
      actions={
        <GradientButton icon={<Plus />} onClick={() => navigate('/clients/new')}>
          New client
        </GradientButton>
      }
    >
      <div className="relative mb-4 max-w-md">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <AnimatedInput
          type="search"
          aria-label="Search clients"
          placeholder="Search by name, company or email"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="pr-10 pl-10 [&::-webkit-search-cancel-button]:hidden"
        />
        {searchInput && (
          <motion.button
            type="button"
            aria-label="Clear search"
            onClick={clearSearch}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="absolute top-2 right-2 z-10 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="size-4" />
          </motion.button>
        )}
      </div>
      {renderContent()}
    </PageWrapper>
  );
}
