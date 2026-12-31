import { NextResponse } from 'next/server';
import { signUp } from '@/server/auth';
import { textFields } from '@/server/request';

export async function POST(request: Request) {
  const body = await textFields(request, ['name', 'email', 'password', 'family']);
  const error = body ? await signUp(body.name, body.email, body.password, body.family) : 'Fill in every field.';
  return error ? NextResponse.json({ error }, { status: 403 }) : NextResponse.json({ ok: true });
}
