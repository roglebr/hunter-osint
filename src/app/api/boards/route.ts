import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { getCloudBoards, saveCloudBoards } from '@/lib/serverBoards';
import { InvestigationBoard } from '@/lib/types';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { boards, storageMode } = await getCloudBoards(session.userId);
  return NextResponse.json({ boards, storageMode });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      board?: InvestigationBoard;
      boards?: InvestigationBoard[];
    };

    const { boards: existing, storageMode } = await getCloudBoards(session.userId);
    if (storageMode !== 'upstash') {
      return NextResponse.json({ ok: true, storageMode: 'local-only' });
    }

    let nextBoards = existing ?? [];
    if (body.boards) {
      nextBoards = body.boards;
    } else if (body.board) {
      const updated = { ...body.board, updatedAt: new Date().toISOString() };
      const idx = nextBoards.findIndex((b) => b.id === updated.id);
      if (idx >= 0) {
        nextBoards[idx] = updated;
      } else {
        nextBoards = [updated, ...nextBoards];
      }
    }

    const mode = await saveCloudBoards(session.userId, nextBoards);
    return NextResponse.json({ ok: true, storageMode: mode });
  } catch {
    return NextResponse.json({ error: 'Erro ao salvar quadro.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'ID não informado.' }, { status: 400 });
  }

  const { boards: existing, storageMode } = await getCloudBoards(session.userId);
  if (storageMode !== 'upstash') {
    return NextResponse.json({ ok: true, storageMode: 'local-only' });
  }

  const filtered = (existing ?? []).filter((b) => b.id !== id);
  await saveCloudBoards(session.userId, filtered);
  return NextResponse.json({ ok: true, storageMode: 'upstash' });
}
