import { NextResponse } from 'next/server';
import { signIn } from '@/server/auth';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return typeof body?.password === 'string' && await signIn(body.password)
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: 'That password is not right.' }, { status: 401 });
}
