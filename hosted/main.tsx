// The same interface as the app, published as a private claude.ai page that keeps the family itself.
import { createRoot } from 'react-dom/client';
import '../src/app/globals.css';
import FamilyApp from '../src/app/components/FamilyApp';
import type { Person } from '../src/types/family';
import { t } from '../src/utils/language';
import type { Store } from '../src/utils/store';

interface Snapshot { docs: { id: string; data(): Person }[]; metadata: { fromCache: boolean } }
interface Doc { set(data: object): Promise<void>; delete(): Promise<void> }
interface Db {
  doc(path: string): Doc;
  collection(path: string): { onSnapshot(next: (s: Snapshot) => void, error: (e: { message: string }) => void): () => void };
}
interface Assets {
  upload(blob: Blob, options: { type: string }): Promise<{ id: string }>;
  delete(id: string): Promise<unknown>;
}
declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

const pageStore = (db: Db, assets: Assets | null): Store => {
  // Someone new and their links are separate documents. The tree changes once, when all of them are saved.
  let saving = 0;
  let show = () => {};
  return {
    canEdit: !!assets,
    subscribe(onTree, onError) {
      const slow = setTimeout(() => onError(t('The family cannot be reached yet. Still trying…')), 10000);
      const stop = db.collection('people').onSnapshot(({ docs, metadata }) => {
        if (metadata.fromCache && !docs.length) return;
        clearTimeout(slow);
        show = () => onTree({ people: Object.fromEntries(docs.map(doc => [doc.id, doc.data()])) });
        if (!saving) show();
      }, error => {
        clearTimeout(slow);
        onError(t('The tree stopped updating: {0}', error.message));
      });
      return () => { clearTimeout(slow); stop(); };
    },
    async save(changes) {
      // Links are rewritten before anyone is deleted, so a failure halfway leaves nobody pointing at a gap.
      const entries = Object.entries(changes).sort(([, a], [, b]) => Number(!a) - Number(!b));
      saving++;
      try {
        for (const [id, person] of entries) {
          const doc = db.doc(`people/${id}`);
          await (person ? doc.set(JSON.parse(JSON.stringify(person))) : doc.delete());
        }
      } finally {
        if (!--saving) show();
      }
    },
    upload: async (blob, type) => (await assets!.upload(blob, { type })).id,
    async remove(ids) {
      for (const id of ids) await assets!.delete(id).catch(console.error);
    },
    fileUrl: id => `/_blob/${encodeURIComponent(id)}`,
  };
};

async function start() {
  const capability = async (name: string) => window.claude?.use(name).catch(() => null) ?? null;
  const [db, assets] = await Promise.all([capability('db'), capability('assets')]) as [Db | null, Assets | null];
  createRoot(document.getElementById('root')!).render(
    db ? <FamilyApp store={pageStore(db, assets)} /> : <main className="centred"><p>{t('Sign in to claude.ai to open this family tree.')}</p></main>,
  );
}
start();
