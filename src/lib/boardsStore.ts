import { InvestigationBoard } from './types';

const STORAGE_KEY = 'huntter_clone_boards_v1';

const SEED_BOARDS: InvestigationBoard[] = [
  {
    id: 'demo-registro-br',
    title: 'Exemplo: Infraestrutura Registro.br',
    description: 'Quadro demonstrativo conectando domínio .br, CNPJ, IP e contatos públicos.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    nodes: [
      {
        id: 'n-domain-1',
        type: 'entity',
        position: { x: 100, y: 180 },
        data: {
          label: 'registro.br',
          value: 'registro.br',
          type: 'domain',
          subtitle: 'Clique em Investigar para expandir ao vivo',
          source: 'Entrada Inicial',
        },
      },
      {
        id: 'n-cnpj-1',
        type: 'entity',
        position: { x: 460, y: 80 },
        data: {
          label: '05.506.560/0001-36',
          value: '05.506.560/0001-36',
          type: 'cnpj',
          subtitle: 'NIC.br — Núcleo de Informação e Coordenação',
          source: 'RDAP Registro.br',
        },
      },
      {
        id: 'n-username-1',
        type: 'entity',
        position: { x: 460, y: 290 },
        data: {
          label: '@nicbr',
          value: 'nicbr',
          type: 'username',
          subtitle: 'Investigar redes públicas',
          source: 'OSINT',
        },
      },
    ],
    edges: [
      {
        id: 'e-1',
        source: 'n-domain-1',
        target: 'n-cnpj-1',
        label: 'CNPJ Titular',
        animated: true,
      },
      {
        id: 'e-2',
        source: 'n-domain-1',
        target: 'n-username-1',
        label: 'Organização',
      },
    ],
  },
];

export function loadBoards(): InvestigationBoard[] {
  if (typeof window === 'undefined') return SEED_BOARDS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_BOARDS));
      return SEED_BOARDS;
    }
    const parsed = JSON.parse(raw) as InvestigationBoard[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_BOARDS;
  } catch {
    return SEED_BOARDS;
  }
}

export function saveBoards(boards: InvestigationBoard[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
}

export function getBoardById(id: string): InvestigationBoard | undefined {
  return loadBoards().find((b) => b.id === id);
}

export function upsertBoard(board: InvestigationBoard): InvestigationBoard[] {
  const boards = loadBoards();
  const idx = boards.findIndex((b) => b.id === board.id);
  const updated = { ...board, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    boards[idx] = updated;
  } else {
    boards.unshift(updated);
  }
  saveBoards(boards);
  return boards;
}

export function deleteBoard(id: string): InvestigationBoard[] {
  const boards = loadBoards().filter((b) => b.id !== id);
  saveBoards(boards);
  return boards;
}
