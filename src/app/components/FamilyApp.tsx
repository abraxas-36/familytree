'use client';

import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Changes, FamilyFile, FileKind, Person, Tree } from '@/types/family';
import { deletePeople, EMPTY_PERSON, fileIdsOf, isFormer, parentsOf, partnersOf, peopleNamed, savePerson, stepParentsOf } from '@/utils/family';
import { makePortrait, uploadFile } from '@/utils/files';
import type { Store } from '@/utils/store';
import ConfirmButton from './ConfirmButton';
import FileDialog from './FileDialog';
import NameTabs, { NameFilter } from './NameTabs';
import PersonForm, { Draft } from './PersonForm';
import PersonPanel, { Relative } from './PersonPanel';
import SearchBox from './SearchBox';
import TreeCanvas from './TreeCanvas';

/** An unfinished form survives a reload of this tab. */
const DRAFT_KEY = 'family-tree-draft';
const keepDraft = (draft: Draft | null) => {
  try {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch { /* storage can be switched off; the form still works */ }
};
const restoreDraft = (): Draft | null => {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null');
  } catch {
    return null;
  }
};

const listNames = (names: string[]) => names.join(' and ');

const WAITING = 'Sent for approval. It appears on the tree once it is approved.';

interface Props {
  store: Store;
  /** The person on the tree who is signed in. */
  me?: string;
  /** More links for the toolbar. */
  children?: ReactNode;
}

export default function FamilyApp({ store, me, children }: Props) {
  const [tree, setTree] = useState<Tree | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<NameFilter | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openFile, setOpenFile] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const dirty = useRef(false);
  const waiting = useRef(false);
  // Uploads take a while, so they must build on the newest tree, not the one they started with.
  const latest = useRef<Tree | null>(null);

  useEffect(() => store.subscribe(next => {
    if (!latest.current) setDraft(restoreDraft());
    // A repeat of what is on screen would only restart the drawing.
    if (JSON.stringify(next) === JSON.stringify(latest.current)) return;
    latest.current = next;
    setTree(next);
  }, setMessage), [store]);

  useEffect(() => {
    if (!message || message.endsWith('…')) return;
    const timer = setTimeout(() => setMessage(''), 8000);
    return () => clearTimeout(timer);
  }, [message]);

  const closeForm = () => {
    dirty.current = false;
    keepDraft(null);
    setDraft(null);
  };
  const mayLeaveForm = useCallback(() => {
    if (dirty.current) setMessage('Save or cancel your changes first.');
    return !dirty.current;
  }, []);
  const select = useCallback((id: string | null) => {
    if (!mayLeaveForm()) return;
    setDraft(null);
    setSelected(id);
  }, [mayLeaveForm]);
  const rememberDraft = useCallback((person: Person) => {
    dirty.current = true;
    if (draft) keepDraft({ ...draft, person });
  }, [draft]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !draft && !openFile) select(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [draft, openFile, select]);

  // Someone opened from outside the filter brings everyone back while they are open.
  const shown = useMemo(() => {
    const everyone = tree?.people ?? {};
    const named = filter?.name ? peopleNamed(everyone, filter.kind, filter.name) : everyone;
    return Object.keys(named).length && (!selected || !everyone[selected] || named[selected]) ? named : everyone;
  }, [tree, filter, selected]);

  if (!tree) return <main className="centred"><p>{message || 'Loading the family…'}</p></main>;

  const { people } = tree;
  const current = selected && people[selected] ? selected : null;
  const { canEdit, fileUrl } = store;
  const nameOf = (id: string) => people[id].name;

  /** Saves and reports trouble. Resolves to whether it worked. */
  const save = async (changes: Changes) => {
    try {
      waiting.current = await store.save(changes) === 'waiting';
      if (waiting.current) setMessage(WAITING);
      return true;
    } catch (error) {
      setMessage(`That did not save: ${(error as Error).message}`);
      return false;
    }
  };
  const report = (text: string) => setMessage(waiting.current ? WAITING : text);
  const updatePerson = (id: string, change: (person: Person) => Person) => {
    const person = latest.current?.people[id];
    return person ? save({ [id]: change(person) }) : Promise.resolve(false);
  };

  const openForm = (heading: string, person: Partial<Person>, extra: Partial<Draft> = {}) => {
    if (mayLeaveForm()) setDraft({ heading, person: { ...EMPTY_PERSON, ...person }, ...extra });
  };
  const editCurrent = (addLink = false) => {
    const id = current!;
    const partners = partnersOf(people, id);
    openForm('Edit details', {
      ...people[id], parents: parentsOf(people, id), partners, former: partners.filter(x => isFormer(people, id, x)),
      links: [...people[id].links ?? [], ...(addLink ? [{ title: '', note: '', url: '' }] : [])],
    }, { personId: id });
  };
  const addRelative = (relative: Relative) => {
    const id = current!;
    const parents = parentsOf(people, id);
    const partners = partnersOf(people, id).filter(x => !isFormer(people, id, x));
    if (relative === 'parent') openForm(`Add a parent of ${nameOf(id)}`, { partners: parents }, { childId: id });
    if (relative === 'partner') openForm(`Add a partner of ${nameOf(id)}`, { partners: [id] });
    const both = partners.length === 1 ? [id, partners[0]] : [id];
    if (relative === 'pet') openForm(`Add a pet of ${listNames(both.map(nameOf))}`, { kind: 'pet', parents: both });
    if (relative === 'child') {
      openForm(`Add a child of ${listNames(both.map(nameOf))}`, { parents: both });
    }
    if (relative === 'step-parent') openForm(`Add a step-parent of ${nameOf(id)}`, { partners: [parents[0]] });
    if (relative === 'step-sibling') {
      const stepParents = stepParentsOf(people, id);
      if (stepParents.length) openForm(`Add a step-sibling of ${nameOf(id)}`, { parents: [stepParents[0]] });
      else setMessage('Add the step-parent first. A step-sibling is their child.');
    }
    if (relative === 'sibling') openForm(`Add a child of ${listNames(parents.map(nameOf))}`, { parents });
  };

  const saveDraft = async (person: Person) => {
    const id = draft!.personId ?? crypto.randomUUID();
    // Files may have been added elsewhere while the form was open.
    const stored = people[id];
    const full = stored ? { ...person, files: stored.files, portrait: stored.portrait, portraitOf: stored.portraitOf } : person;
    if (!await save(savePerson(people, id, full, draft!.childId))) return;
    closeForm();
    if (!waiting.current) setSelected(id);
  };
  const removePeople = async (ids: string[]) => {
    const files = ids.flatMap(id => fileIdsOf(people[id]));
    if (!await save(deletePeople(people, ids))) return;
    closeForm();
    if (!waiting.current) setSelected(null);
    await store.remove(files);
  };

  const upload = async (kind: FileKind, files: File[]) => {
    const id = current!;
    const refused: string[] = [];
    for (const [index, file] of files.entries()) {
      setMessage(`Adding ${index + 1} of ${files.length}…`);
      try {
        const wantPortrait = kind === 'photo' && !latest.current?.people[id]?.portrait;
        const { entry, portrait, uploaded } = await uploadFile(store, file, kind, wantPortrait);
        const saved = await updatePerson(id, person => ({
          ...person, files: [...person.files, entry], sample: false, ...(portrait && { portrait, portraitOf: entry.id }),
        }));
        if (!saved) {
          await store.remove(uploaded);
          return;
        }
      } catch (error) {
        refused.push(`${file.name}: ${(error as Error).message}`);
      }
    }
    if (refused.length) setMessage(`Not added. ${refused.join('. ')}.`);
    else report(`${files.length} file${files.length > 1 ? 's' : ''} added.`);
  };

  const file = current ? people[current].files.find(f => f.id === openFile) : undefined;
  // The dialog closes first: it would cover the message if saving fails.
  const changeFile = (next: FamilyFile) => {
    setOpenFile(null);
    return updatePerson(current!, person => ({ ...person, files: person.files.map(f => (f.id === next.id ? next : f)) }));
  };
  const deleteFile = async (gone: FamilyFile) => {
    setOpenFile(null);
    const removed = [gone.id, gone.thumb];
    const saved = await updatePerson(current!, person => {
      const { portrait, portraitOf, ...rest } = person;
      const files = person.files.filter(f => f.id !== gone.id);
      if (gone.kind !== 'photo' || (portraitOf !== gone.id && files.some(f => f.kind === 'photo'))) return { ...person, files };
      removed.push(portrait);
      return { ...rest, files };
    });
    if (!saved) return;
    report(`Deleted ${gone.title || 'the file'}.`);
    await store.remove(removed.filter((id): id is string => !!id));
  };
  const useAsPortrait = async () => {
    const id = current!;
    const old = people[id].portrait;
    setOpenFile(null);
    try {
      const portrait = await makePortrait(store, await (await fetch(fileUrl(file!.id))).blob());
      if (await updatePerson(id, person => ({ ...person, portrait, portraitOf: file!.id }))) {
        report('Portrait updated.');
        if (old) await store.remove([old]);
      }
    } catch (error) {
      setMessage(`The portrait was not changed: ${(error as Error).message}`);
    }
  };

  const samples = Object.keys(people).filter(id => people[id].sample);
  const isEmpty = !Object.keys(people).length;

  return (
    <div className="app">
      <main>
        <h1>Thum</h1>
        <div className="toolbar">
          <SearchBox people={people} onSelect={select} />
          {canEdit && !isEmpty && <button className="link" onClick={() => openForm('Add a person', {})}>Add person</button>}
          {children && (
            <div className="mine">
              {me && people[me] && <button className="link" onClick={() => select(me)}>My profile</button>}
              {children}
            </div>
          )}
        </div>
        {!isEmpty && <NameTabs people={people} filter={filter} onChange={next => { select(null); setFilter(next); }} />}
        {isEmpty ? (
          <div className="empty">
            <h2>Start with yourself</h2>
            <p>Add one person, then grow the tree from them: parents, partners, children and siblings.</p>
            {canEdit && <button className="primary" onClick={() => openForm('Add the first person', {})}>Add the first person</button>}
          </div>
        ) : <TreeCanvas people={shown} selected={current} fileUrl={fileUrl} onSelect={select} />}
        {canEdit && samples.length > 0 && (
          <div className="sample-note">
            Placeholder relatives. Open one to rename or remove them.
            <ConfirmButton className="link" label="Clear them all" question="Remove all placeholders?" onConfirm={() => removePeople(samples)} />
          </div>
        )}
      </main>
      {(draft || current) && (
        <aside key={draft ? `form ${draft.heading}` : current} className={draft ? '' : 'profile'} aria-label="Person details">
          {draft
            ? <PersonForm people={people} draft={draft} fileUrl={fileUrl} onDirty={rememberDraft} onSave={saveDraft} onCancel={closeForm} />
            : <PersonPanel people={people} id={current!} canEdit={canEdit} fileUrl={fileUrl} onSelect={select} onEdit={() => editCurrent()} onAddLink={() => editCurrent(true)}
                onRemove={() => removePeople([current!])}
                onAddRelative={addRelative} onUpload={upload} onOpenFile={f => setOpenFile(f.id)} onDeleteFile={deleteFile} />}
        </aside>
      )}
      {file && (
        <FileDialog file={file} canEdit={canEdit} fileUrl={fileUrl} onClose={() => setOpenFile(null)}
          onSave={changeFile} onDelete={() => deleteFile(file)} onUseAsPortrait={useAsPortrait} />
      )}
      <div className="message" role="status" hidden={!message}>{message}</div>
    </div>
  );
}
