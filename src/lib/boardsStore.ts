import { InvestigationBoard } from './types';

function getStorageKey(userId: string): string {
  return `hunter_boards_v2_${userId}`;
}

function createInitialBoards(): InvestigationBoard[] {
  return [PUBLIC_DEMO_BOARD];
}

export const PUBLIC_DEMO_BOARD: InvestigationBoard = {
  id: 'demo-registro-br',
  title: 'Demonstração Pública: Infraestrutura Registro.br',
  description:
    'Quadro de demonstração pública (sem login) com dados de exemplo marcados como demonstração.',
  isPublicDemo: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  nodes: [
    {
      id: 'n-domain-1',
      type: 'entity',
      position: { x: 100, y: 180 },
      data: {
        label: 'registro.br (Demo)',
        value: 'registro.br',
        normalizedValue: 'registro.br',
        type: 'domain',
        subtitle: 'Clique em Investigar para testar a demonstração',
        source: 'Demonstração Pública',
        confidence: 'provável',
        isMock: true,
      },
    },
    {
      id: 'n-cnpj-1',
      type: 'entity',
      position: { x: 460, y: 120 },
      data: {
        label: '05.506.560/0001-36 (Demo)',
        value: '05.506.560/0001-36',
        normalizedValue: '05506560000136',
        type: 'cnpj',
        subtitle: 'NIC.br — Exemplo de Demonstração',
        source: 'Demonstração Pública',
        confidence: 'provável',
        isMock: true,
      },
    },
  ],
  edges: [
    {
      id: 'e-1',
      source: 'n-domain-1',
      target: 'n-cnpj-1',
      label: 'CNPJ Titular (Demo)',
      animated: true,
    },
  ],
};

export function loadBoards(userId: string): InvestigationBoard[] {
  if (typeof window === 'undefined' || !userId) return [];
  const key = getStorageKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const seed = createInitialBoards();
      window.localStorage.setItem(key, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as InvestigationBoard[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBoards(boards: InvestigationBoard[], userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  window.localStorage.setItem(getStorageKey(userId), JSON.stringify(boards));
}

export function getBoardById(
  id: string,
  userId: string
): InvestigationBoard | undefined {
  return loadBoards(userId).find((b) => b.id === id);
}

export function upsertBoard(
  board: InvestigationBoard,
  userId: string
): InvestigationBoard[] {
  const boards = loadBoards(userId);
  const idx = boards.findIndex((b) => b.id === board.id);
  const updated = { ...board, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    boards[idx] = updated;
  } else {
    boards.unshift(updated);
  }
  saveBoards(boards, userId);
  return boards;
}

export function deleteBoard(id: string, userId: string): InvestigationBoard[] {
  const boards = loadBoards(userId).filter((b) => b.id !== id);
  saveBoards(boards, userId);
  return boards;
}
