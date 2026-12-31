import { NextResponse } from 'next/server';
import { requireMember } from '@/server/auth';
import { saveFile } from '@/server/storage';
import { MAX_FILE_BYTES } from '@/utils/files';

export async function PUT(request: Request) {
  const account = await requireMember();
  if (account instanceof NextResponse) return account;
  if (Number(request.headers.get('content-length')) > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'the file is over the 32 MB limit' }, { status: 413 });
  }
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'the file is over the 32 MB limit' }, { status: 413 });
  }
  const id = await saveFile(bytes, request.headers.get('content-type') ?? '');
  return id
    ? NextResponse.json({ id })
    : NextResponse.json({ error: 'that kind of file is not supported' }, { status: 415 });
}
