import { Edge, Node } from '@xyflow/react';
import { InvestigationNodeData } from '../types';

export interface CorrelationAlert {
  id: string;
  severity: 'alta' | 'media' | 'info';
  title: string;
  description: string;
  nodeId: string;
}

export function computeCorrelations(
  nodes: Node<InvestigationNodeData>[],
  edges: Edge[]
): CorrelationAlert[] {
  const alerts: CorrelationAlert[] = [];

  // Degree count per node (shared pivot detection)
  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }

  for (const n of nodes) {
    const d = n.data;

    // 1. Breach / Sanction node
    if (d.type === 'breach') {
      alerts.push({
        id: `corr-breach-${n.id}`,
        severity: 'alta',
        title: `Exposição / Alerta: ${d.label}`,
        description: `Registro encontrado via ${d.source || 'OSINT'}. Verifique impacto e mitigação.`,
        nodeId: n.id,
      });
    }

    // 2. Domain missing SPF or DMARC
    if (d.type === 'domain' && d.investigated && d.details) {
      const hasSpf = Boolean(d.details.spf);
      const hasDmarc = Boolean(d.details.dmarc);
      if (!hasSpf || !hasDmarc) {
        alerts.push({
          id: `corr-dns-${n.id}`,
          severity: 'media',
          title: `DNS incompleto em ${d.label}`,
          description: `Ausência de ${[!hasSpf && 'SPF', !hasDmarc && 'DMARC'].filter(Boolean).join(' e ')} — maior risco de spoofing.`,
          nodeId: n.id,
        });
      }
    }

    // 3. Shared central pivot (>= 3 connections)
    const deg = degree.get(n.id) ?? 0;
    if (deg >= 3) {
      alerts.push({
        id: `corr-pivot-${n.id}`,
        severity: 'info',
        title: `Pivô Central (${deg} conexões): ${d.label}`,
        description: `Entidade do tipo ${d.type.toUpperCase()} conecta múltiplos elementos no grafo.`,
        nodeId: n.id,
      });
    }
  }

  return alerts;
}
