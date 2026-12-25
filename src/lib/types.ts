export type EntityType =
  | 'email'
  | 'cpf'
  | 'cnpj'
  | 'cep'
  | 'processo'
  | 'name'
  | 'domain'
  | 'phone'
  | 'username'
  | 'company'
  | 'ip'
  | 'social'
  | 'metadata'
  | 'breach'
  | 'placa'
  | 'pix'
  | 'texto'
  | 'crypto'
  | 'chassi';

export type ConfidenceLevel = 'confirmado' | 'provável' | 'possível';

export interface UserApiKeys {
  transparenciaKey?: string;
  pncpEnabled?: boolean;
  datajudKey?: string;
  tseEnabled?: boolean;
  hibpKey?: string;
  virustotalKey?: string;
  shodanKey?: string;
  serpApiKey?: string;
  intelbaseKey?: string;
  googleSearchKey?: string;
  googleSearchCx?: string;
  abuseIpdbKey?: string;
  abuseChKey?: string;
}

export interface InvestigationNodeData extends Record<string, unknown> {
  label: string;
  value: string;
  normalizedValue?: string;
  type: EntityType;
  subtitle?: string;
  source?: string;
  sourceUrl?: string;
  confidence?: ConfidenceLevel;
  fetchedAt?: string;
  avatarUrl?: string;
  investigated?: boolean;
  isMock?: boolean;
  details?: Record<string, string | number | boolean | null | undefined>;
  /** Nº de conexões (arestas) do nó — badge ×N de valor repetido/conectado. */
  connectionCount?: number;
}

export interface GraphNode {
  id: string;
  type: 'entity';
  position: { x: number; y: number };
  data: InvestigationNodeData;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
}

export interface ExpansionHistoryEntry {
  id: string;
  timestamp: string;
  nodeId: string;
  nodeLabel: string;
  nodeType: EntityType;
  sources: string[];
  addedCount: number;
  cached?: boolean;
  warnings?: string[];
}

export interface InvestigationBoard {
  id: string;
  title: string;
  description?: string;
  isPublicDemo?: boolean;
  createdAt: string;
  updatedAt: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  history?: ExpansionHistoryEntry[];
}

export interface InvestigateRequest {
  type: EntityType;
  value: string;
  includeMockFallback?: boolean;
  apiKeys?: UserApiKeys;
  depth?: 'basic' | 'premium';
}

export interface DiscoveredEntity {
  type: EntityType;
  label: string;
  value: string;
  normalizedValue?: string;
  relation: string;
  subtitle?: string;
  source: string;
  sourceUrl?: string;
  confidence?: ConfidenceLevel;
  fetchedAt?: string;
  avatarUrl?: string;
  isMock?: boolean;
  details?: Record<string, string | number | boolean | null | undefined>;
}

export interface InvestigateResponse {
  query: { type: EntityType; value: string; normalizedValue: string };
  sourceSummary: string[];
  updatedSourceDetails?: Record<string, string | number | boolean | null | undefined>;
  discoveries: DiscoveredEntity[];
  warnings?: string[];
  cached?: boolean;
  fetchedAt?: string;
}
