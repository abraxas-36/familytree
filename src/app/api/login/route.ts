import { NextResponse } from 'next/server';
import { signIn, signOut } from '@/server/auth';
import { textFields } from '@/server/request';

export async function POST(request: Request) {
  const body = await textFields(request, ['email', 'password']);
  const error = body ? await signIn(body.email, body.password) : 'Fill in every field.';
  return error ? NextResponse.json({ error }, { status: 403 }) : NextResponse.json({ ok: true });
}

export async function DELETE() {
  await signOut();
  return NextResponse.json({ ok: true });
}
