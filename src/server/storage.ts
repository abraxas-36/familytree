import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import type { Changes, People, Tree } from '@/types/family';
import { FILE_TYPES } from '@/utils/files';
import { filesIn } from '@/utils/permissions';

const dataDir = path.resolve(process.env.DATA_DIR || 'data');
const filesDir = path.join(dataDir, 'files');
const treePath = path.join(dataDir, 'tree.json');
const sitePath = path.join(dataDir, 'accounts.json');
const samplePath = path.resolve('config/sample-family.json');

export interface Account {
  id: string;
  name: string;
  email: string;
  /** Salt and scrypt hash. */
  password: string;
  /** The first account. It approves everyone else. */
  owner?: boolean;
  /** Who they are on the tree. Until the owner sets it, the account opens nothing. */
  personId?: string;
}

/** A change that waits for the owner. `was` holds the same people as its author saw them. */
export interface Suggestion { id: string; account: string; at: string; was: People; changes: Changes }

export interface Site { accounts: Account[]; suggestions: Suggestion[] }

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

// Only a missing file means a new start. A damaged one must fail, or the next save would overwrite it.
const readOr = (file: string, missing: () => Promise<string>) => fs.readFile(file, 'utf8').catch(error => {
  if (isMissing(error)) return missing();
  throw error;
});

/** Replaces the file in one step, so a crash cannot leave half of it. */
async function write(file: string, content: object) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(`${file}.tmp`, JSON.stringify(content, null, 2), { mode: 0o600 });
  await fs.rename(`${file}.tmp`, file);
}

export const readTree = async (): Promise<Tree> => JSON.parse(await readOr(treePath, () => fs.readFile(samplePath, 'utf8')));
export const writeTree = (tree: Tree) => write(treePath, tree);
export const readSite = async (): Promise<Site> => JSON.parse(await readOr(sitePath, async () => '{"accounts":[],"suggestions":[]}'));
export const writeSite = (site: Site) => write(sitePath, site);

// Kept on globalThis because Next.js can load this module once per route, and they must all share one queue.
const shared = globalThis as typeof globalThis & { familyQueue?: Promise<unknown> };

/** Runs one job at a time. Everything that reads, decides and then writes belongs in here. */
export function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const result = (shared.familyQueue ?? Promise.resolve()).then(job, job);
  shared.familyQueue = result;
  return result;
}

const extensionOf = (type: string) => Object.keys(FILE_TYPES).find(ext => FILE_TYPES[ext] === type);

export async function saveFile(bytes: Buffer, type: string): Promise<string | null> {
  const extension = extensionOf(type);
  if (!extension) return null;
  const id = `${randomUUID()}.${extension}`;
  await fs.mkdir(filesDir, { recursive: true });
  await fs.writeFile(path.join(filesDir, id), bytes);
  return id;
}

/** Ids come from the address bar, so only the exact shape saveFile() makes is accepted. */
const isFileId = (id: string) => /^[0-9a-f-]{36}\.[a-z]+$/.test(id) && id.split('.')[1] in FILE_TYPES;

export async function readStoredFile(id: string) {
  if (!isFileId(id)) return null;
  const bytes = await fs.readFile(path.join(filesDir, id)).catch(error => {
    if (isMissing(error)) return null;
    throw error;
  });
  return bytes && { bytes, type: FILE_TYPES[id.split('.')[1]] };
}

/** Deletes the files that neither the tree nor a waiting change still shows. Call it inside inTurn(). */
export async function deleteUnused(ids: string[]) {
  const [tree, site] = await Promise.all([readTree(), readSite()]);
  const used = new Set([tree.people, ...site.suggestions.map(each => each.changes)].flatMap(filesIn));
  await Promise.all(ids.filter(id => isFileId(id) && !used.has(id)).map(id => fs.rm(path.join(filesDir, id), { force: true })));
}
