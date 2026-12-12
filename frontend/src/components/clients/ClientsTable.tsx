import { Building2, ChevronRight, Mail, MapPin, Pencil } from 'lucide-react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Client } from '@/types';

export interface ClientsTableProps {
  clients: Client[];
}

/** Responsive client list: shadcn table on md+ screens, stacked animated cards on mobile. */
export function ClientsTable({ clients }: ClientsTableProps) {
  const navigate = useNavigate();

  const open = (id: number) => navigate(`/clients/${id}`);
  const edit = (e: MouseEvent, id: number) => {
    e.stopPropagation();
    navigate(`/clients/${id}/edit`);
  };
  const onRowKey = (e: KeyboardEvent, id: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open(id);
    }
  };

  return (
    <>
      {/* Desktop */}
      <GlassCard hoverable={false} className="hidden p-0 md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-6">Name</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>State</TableHead>
              <TableHead className="pr-6 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.map((client) => (
              <TableRow
                key={client.id}
                tabIndex={0}
                role="link"
                aria-label={`View ${client.name}`}
                onClick={() => open(client.id)}
                onKeyDown={(e) => onRowKey(e, client.id)}
                className="cursor-pointer transition-colors hover:bg-indigo-50/60 focus-visible:bg-indigo-50/60 focus-visible:outline-none"
              >
                <TableCell className="pl-6 font-medium text-slate-900">{client.name}</TableCell>
                <TableCell className="text-slate-600">{client.company ?? '—'}</TableCell>
                <TableCell className="text-slate-600">{client.email ?? '—'}</TableCell>
                <TableCell className="text-slate-600">{client.state}</TableCell>
                <TableCell className="pr-6 text-right">
                  <div className="flex justify-end gap-1">
                    <GradientButton
                      variant="ghost"
                      size="sm"
                      icon={<Pencil />}
                      aria-label={`Edit ${client.name}`}
                      onClick={(e) => edit(e, client.id)}
                    >
                      Edit
                    </GradientButton>
                    <GradientButton
                      variant="ghost"
                      size="sm"
                      aria-label={`View ${client.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        open(client.id);
                      }}
                    >
                      View
                      <ChevronRight />
                    </GradientButton>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </GlassCard>

      {/* Mobile */}
      <AnimatedList className="space-y-3 md:hidden">
        {clients.map((client) => (
          <GlassCard
            key={client.id}
            role="link"
            tabIndex={0}
            aria-label={`View ${client.name}`}
            onClick={() => open(client.id)}
            onKeyDown={(e) => onRowKey(e, client.id)}
            className="cursor-pointer p-4 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="truncate font-semibold text-slate-900">{client.name}</p>
                {client.company && (
                  <p className="flex items-center gap-1.5 truncate text-sm text-slate-600">
                    <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
                    {client.company}
                  </p>
                )}
                {client.email && (
                  <p className="flex items-center gap-1.5 truncate text-sm text-slate-600">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                    {client.email}
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-sm text-slate-500">
                  <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                  {client.state}
                </p>
              </div>
              <GradientButton
                variant="ghost"
                size="sm"
                icon={<Pencil />}
                aria-label={`Edit ${client.name}`}
                onClick={(e) => edit(e, client.id)}
              >
                Edit
              </GradientButton>
            </div>
          </GlassCard>
        ))}
      </AnimatedList>
    </>
  );
}
