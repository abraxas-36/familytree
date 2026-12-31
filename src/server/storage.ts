import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import type { Changes, Tree } from '@/types/family';
import { applyChanges } from '@/utils/family';
import { FILE_TYPES } from '@/utils/files';

const dataDir = path.resolve(process.env.DATA_DIR || 'data');
const filesDir = path.join(dataDir, 'files');
const treePath = path.join(dataDir, 'tree.json');
const samplePath = path.resolve('config/sample-family.json');

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

export async function readTree(): Promise<Tree> {
  // Only a missing file means a new tree. A damaged one must fail, or the next save would overwrite it.
  const text = await fs.readFile(treePath, 'utf8').catch(error => {
    if (isMissing(error)) return fs.readFile(samplePath, 'utf8');
    throw error;
  });
  return JSON.parse(text);
}

let lastWrite: Promise<unknown> = Promise.resolve();

/** Runs one write at a time, and replaces the file in one step so a crash cannot leave half of it. */
export function updateTree(changes: Changes): Promise<void> {
  const write = async () => {
    const tree = await readTree();
    const next: Tree = { people: applyChanges(tree.people, changes) };
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(`${treePath}.tmp`, JSON.stringify(next, null, 2));
    await fs.rename(`${treePath}.tmp`, treePath);
  };
  const result = lastWrite.then(write, write);
  lastWrite = result;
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

export async function deleteFile(id: string) {
  if (isFileId(id)) await fs.rm(path.join(filesDir, id), { force: true });
}
