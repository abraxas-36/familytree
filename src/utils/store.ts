import type { Changes, Tree } from '@/types/family';
import { applyChanges } from './family';
import { t } from './language';

/** Everything the interface needs from wherever the family is kept. */
export interface Store {
  canEdit: boolean;
  /** Calls back with the tree now and after every change. Returns a function that stops it. */
  subscribe(onTree: (tree: Tree) => void, onError: (message: string) => void): () => void;
  save(changes: Changes): Promise<void>;
  /** Stores a file and returns its id. */
  upload(blob: Blob, type: string): Promise<string>;
  remove(ids: string[]): Promise<void>;
  fileUrl(id: string): string;
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (response.status === 401) location.reload();
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? t('the server answered {0}', response.status));
  }
  return response;
}

export function createServerStore(): Store {
  let tree: Tree | null = null;
  let notify: (tree: Tree) => void = () => {};
  let saving = 0;

  const load = async () => {
    const loaded: Tree = await (await request('/api/tree', { cache: 'no-store' })).json();
    if (saving) return;
    tree = loaded;
    notify(tree);
  };

  return {
    canEdit: true,
    subscribe(onTree, onError) {
      notify = onTree;
      const refresh = () => { load().catch(error => onError(error.message)); };
      refresh();
      window.addEventListener('focus', refresh);
      return () => {
        notify = () => {};
        window.removeEventListener('focus', refresh);
      };
    },
    async save(changes) {
      saving++;
      try {
        await request('/api/tree', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ people: changes }),
        });
      } finally {
        saving--;
      }
      if (!tree) return;
      tree = { people: applyChanges(tree.people, changes) };
      notify(tree);
    },
    async upload(blob, type) {
      const response = await request('/api/files', { method: 'PUT', headers: { 'Content-Type': type }, body: blob });
      return (await response.json()).id;
    },
    async remove(ids) {
      await Promise.all(ids.map(id => request(`/api/files/${id}`, { method: 'DELETE' }).catch(console.error)));
    },
    fileUrl: id => `/api/files/${id}`,
  };
}
