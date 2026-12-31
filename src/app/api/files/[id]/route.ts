import { NextResponse } from 'next/server';
import { refuse } from '@/server/auth';
import { deleteFile, readStoredFile } from '@/server/storage';

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const refusal = await refuse();
  if (refusal) return refusal;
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
  const refusal = await refuse();
  if (refusal) return refusal;
  await deleteFile((await params).id);
  return NextResponse.json({ deleted: true });
}
