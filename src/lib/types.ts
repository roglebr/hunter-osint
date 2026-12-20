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
  | 'breach';

export type ConfidenceLevel = 'alta' | 'media' | 'baixa';

export interface InvestigationNodeData extends Record<string, unknown> {
  label: string;
  value: string;
  type: EntityType;
  subtitle?: string;
  source?: string;
  confidence?: ConfidenceLevel;
  fetchedAt?: string;
  avatarUrl?: string;
  investigated?: boolean;
  isMock?: boolean;
  details?: Record<string, string | number | boolean | null | undefined>;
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

export interface InvestigationBoard {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface InvestigateRequest {
  type: EntityType;
  value: string;
  includeMockFallback?: boolean;
}

export interface DiscoveredEntity {
  type: EntityType;
  label: string;
  value: string;
  relation: string;
  subtitle?: string;
  source: string;
  confidence?: ConfidenceLevel;
  fetchedAt?: string;
  avatarUrl?: string;
  isMock?: boolean;
  details?: Record<string, string | number | boolean | null | undefined>;
}

export interface InvestigateResponse {
  query: { type: EntityType; value: string };
  sourceSummary: string[];
  updatedSourceDetails?: Record<string, string | number | boolean | null | undefined>;
  discoveries: DiscoveredEntity[];
  warnings?: string[];
}
