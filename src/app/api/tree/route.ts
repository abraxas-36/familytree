import { NextResponse } from 'next/server';
import { refuse } from '@/server/auth';
import { readTree, updateTree } from '@/server/storage';

export const dynamic = 'force-dynamic';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isPerson = (value: unknown) =>
  isObject(value) && typeof value.name === 'string'
  && ['parents', 'partners', 'former', 'files'].every(field => Array.isArray(value[field]));

const isChanges = (value: unknown) =>
  isObject(value) && Object.entries(value).every(([id, person]) =>
    /^[\w-]{1,64}$/.test(id) && id !== '__proto__' && (person === null || isPerson(person)));

export async function GET() {
  return (await refuse()) ?? NextResponse.json(await readTree());
}

export async function PATCH(request: Request) {
  const refusal = await refuse();
  if (refusal) return refusal;
  const body = await request.json().catch(() => null);
  if (!isChanges(body?.people)) {
    return NextResponse.json({ error: 'the changes were not understood' }, { status: 400 });
  }
  await updateTree(body.people);
  return NextResponse.json({ saved: true });
}
