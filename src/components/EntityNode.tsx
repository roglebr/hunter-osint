'use client';

import { memo } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import {
  AtSign,
  Building2,
  Car,
  Coins,
  QrCode,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Network,
  Phone,
  Scale,
  Search,
  Share2,
  ShieldAlert,
  User,
} from 'lucide-react';
import { ENTITY_CONFIG } from '@/lib/entityConfig';
import { EntityType, InvestigationNodeData } from '@/lib/types';

export interface EntityNodeCallbacks {
  onInvestigate?: (nodeId: string) => void;
  investigatingId?: string | null;
}

type EntityFlowNode = Node<InvestigationNodeData & EntityNodeCallbacks, 'entity'>;

function getIcon(type: EntityType) {
  switch (type) {
    case 'email':
      return Mail;
    case 'cpf':
    case 'metadata':
      return FileText;
    case 'cnpj':
    case 'company':
      return Building2;
    case 'cep':
      return MapPin;
    case 'processo':
      return Scale;
    case 'crypto':
      return Coins;
    case 'name':
      return User;
    case 'domain':
      return Globe;
    case 'phone':
      return Phone;
    case 'username':
      return AtSign;
    case 'ip':
      return Network;
    case 'social':
      return Share2;
    case 'breach':
      return ShieldAlert;
    case 'placa':
    case 'chassi':
      return Car;
    case 'pix':
      return QrCode;
    default:
      return FileText;
  }
}

const EXPANDABLE_TYPES = new Set<EntityType>([
  'domain',
  'cnpj',
  'cep',
  'company',
  'processo',
  'crypto',
  'email',
  'username',
  'phone',
  'cpf',
  'ip',
  'name',
  'placa',
  'chassi',
  'pix',
  'texto',
]);

function EntityNodeComponent({ id, data, selected }: NodeProps<EntityFlowNode>) {
  const meta = ENTITY_CONFIG[data.type] ?? ENTITY_CONFIG.metadata;
  const Icon = getIcon(data.type);
  const isInvestigating = data.investigatingId === id;
  const canInvestigate = EXPANDABLE_TYPES.has(data.type);
  const isUrl = typeof data.value === 'string' && /^https?:\/\//i.test(data.value);

  return (
    <div
      className={`w-64 rounded-2xl border bg-zinc-900/95 p-3.5 shadow-xl backdrop-blur transition ${
        selected
          ? 'border-blue-500 ring-2 ring-blue-500/30'
          : `${meta.borderClass} hover:border-zinc-500`
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-zinc-950 !bg-zinc-400"
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.badgeClass}`}
        >
          <Icon className="h-3 w-3" />
          {meta.label}
        </span>

        <div className="flex items-center gap-1">
          {data.confidence && (
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-mono uppercase ${
                data.confidence === 'confirmado'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : data.confidence === 'provável'
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-zinc-700/60 text-zinc-300'
              }`}
              title="Nível de confiança da fonte"
            >
              {data.confidence}
            </span>
          )}
          {(Boolean(data.details?.cruzamento) ||
            /hipótese|compartilhado|mesmo/i.test(`${data.label} ${data.subtitle ?? ''}`)) && (
            <span
              className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[9px] font-mono text-fuchsia-300"
              title="Nó de cruzamento de dados — verifique homônimos; hipótese não é fato"
            >
              CRUZAMENTO
            </span>
          )}
          {(data.connectionCount ?? 0) >= 2 && (
            <span
              className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-mono text-violet-300"
              title={`${data.connectionCount} conexões neste quadro (valor repetido/conectado)`}
            >
              ×{data.connectionCount}
            </span>
          )}
          {data.isMock && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-mono text-amber-300">
              DEMO
            </span>
          )}
          {data.investigated && (
            <span className="h-2 w-2 rounded-full bg-emerald-400" title="Já investigado" />
          )}
        </div>
      </div>

      {/* Body */}
      <div className="mt-2.5 flex items-center gap-2.5">
        {data.avatarUrl && (
          <img
            src={data.avatarUrl}
            alt={data.label}
            className="h-9 w-9 rounded-full border border-zinc-700 object-cover shrink-0"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white" title={data.label}>
            {data.label}
          </p>
          {data.subtitle && (
            <p className="truncate text-[11px] text-zinc-400 mt-0.5" title={data.subtitle}>
              {data.subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
        <span className="truncate text-[10px] font-mono text-zinc-500">
          {data.source || 'OSINT'}
        </span>

        <div className="flex items-center gap-1.5">
          {isUrl && (
            <a
              href={data.value}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="rounded-lg border border-zinc-700 bg-zinc-800/80 p-1 text-zinc-300 hover:text-white"
              title="Abrir link externo"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {canInvestigate && (
            <button
              type="button"
              disabled={isInvestigating}
              onClick={(e) => {
                e.stopPropagation();
                data.onInvestigate?.(id);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition"
            >
              {isInvestigating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Search className="h-3 w-3" />
              )}
              {isInvestigating ? 'Buscando...' : 'Investigar'}
            </button>
          )}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-zinc-950 !bg-blue-500"
      />
    </div>
  );
}

export const EntityNode = memo(EntityNodeComponent);
