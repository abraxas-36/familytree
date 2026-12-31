import { NextResponse } from 'next/server';
import { requireMember } from '@/server/auth';
import { deleteUnused, inTurn, readStoredFile } from '@/server/storage';

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const account = await requireMember();
  if (account instanceof NextResponse) return account;
  const file = await readStoredFile((await params).id);
  if (!file) return NextResponse.json({ error: 'that file is gone' }, { status: 404 });
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
}

export async function DELETE(_request: Request, { params }: Context) {
  const account = await requireMember();
  if (account instanceof NextResponse) return account;
  const { id } = await params;
  // A file that is still on the tree, or part of a waiting change, stays.
  await inTurn(() => deleteUnused([id]));
  return NextResponse.json({ ok: true });
}
