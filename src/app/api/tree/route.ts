import { NextResponse } from 'next/server';
import { refuse } from '@/server/auth';
import { webAddress } from '@/utils/family';
import { readTree, updateTree } from '@/server/storage';

export const dynamic = 'force-dynamic';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isLinks = (value: unknown) =>
  Array.isArray(value) && value.every(link => isObject(link) && typeof link.url === 'string' && webAddress(link.url));

const isPerson = (value: unknown) =>
  isObject(value) && typeof value.name === 'string'
  && ['undefined', 'string'].includes(typeof value.lastName)
  && [undefined, 'mother', 'father'].includes(value.parentAs as string | undefined)
  && ['parents', 'partners', 'former', 'files'].every(field => Array.isArray(value[field]))
  && (value.links === undefined || isLinks(value.links));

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
