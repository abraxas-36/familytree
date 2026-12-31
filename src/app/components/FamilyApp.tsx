'use client';

import { ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Changes, FamilyFile, FileKind, Person, Tree } from '@/types/family';
import { addBetween, applyChanges, type Between, childrenOf, deletePeople, EMPTY_PERSON, fileIdsOf, isFormer, nameOf, parentsOf, partnersOf, peopleNamed, savePerson, stepParentsOf, unknownIn } from '@/utils/family';
import { makePortrait, uploadFile } from '@/utils/files';
import { t, type Text } from '@/utils/language';
import type { Store } from '@/utils/store';
import ConfirmButton from './ConfirmButton';
import FileDialog from './FileDialog';
import LanguageSwitch, { useLanguage } from './LanguageSwitch';
import NameTabs, { NameFilter } from './NameTabs';
import PersonForm, { Draft } from './PersonForm';
import PersonPanel, { Relative } from './PersonPanel';
import SearchBox from './SearchBox';
import SheetHandle from './SheetHandle';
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

/** Where the panel comes up from below, as in globals.css. */
const PHONE = '(max-width: 760px) and (min-height: 440px)';

const WAITING: Text = 'Sent for approval. It appears on the tree once it is approved.';

interface Props {
  store: Store;
  /** The person on the tree who is signed in. */
  me?: string;
  /** More links for the toolbar. */
  children?: ReactNode;
}

export default function FamilyApp({ store, me, children }: Props) {
  useLanguage();
  const [tree, setTree] = useState<Tree | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<NameFilter | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openFile, setOpenFile] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  /** On a phone: the panel covers the tree. */
  const [tall, setTall] = useState(false);
  const app = useRef<HTMLDivElement>(null);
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
    if (dirty.current) setMessage(t('Save or cancel your changes first.'));
    return !dirty.current;
  }, []);
  const setDirty = useCallback((value: boolean) => { dirty.current = value; }, []);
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

  const isOpen = !!draft || !!(selected && tree?.people[selected]);
  if (tall && !isOpen) setTall(false);
  const panel = useRef<HTMLElement | null>(null);
  const scrolled = useRef(0);
  useLayoutEffect(() => {
    const leaving = panel.current;
    panel.current = app.current?.querySelector('aside') ?? null;
    const moves = panel.current ?? leaving;
    if (!moves || !!panel.current === !!leaving || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const isSheet = matchMedia(PHONE).matches;
    const timing = { duration: 350, easing: 'cubic-bezier(.2, .8, .2, 1)' };
    const away = isSheet ? 'translateY(100%)' : 'translateX(100%)';
    // The panel that was closed comes back for as long as it takes to slide out.
    if (leaving) {
      leaving.inert = true;
      leaving.classList.add('leaving');
      app.current!.append(leaving);
      leaving.scrollTop = scrolled.current;
    }
    moves.animate({ transform: leaving ? ['none', away] : [away, 'none'] }, timing).onfinish = () => leaving?.remove();
    // The buttons follow the edge of the panel.
    const shift = `translateX(${leaving ? -moves.offsetWidth : moves.offsetWidth}px)`;
    if (!isSheet) app.current!.querySelectorAll('.toolbar, .zoom').forEach(each => each.animate({ transform: [shift, 'none'] }, timing));
  });

  if (!tree) return <main className="centred"><p>{message || t('Loading the family…')}</p></main>;

  const { people } = tree;
  const current = selected && people[selected] ? selected : null;
  const { canEdit, fileUrl } = store;
  const named = (id: string) => nameOf(people[id]);

  /** Saves and reports trouble. Resolves to whether it worked. */
  const save = async (changes: Changes) => {
    try {
      waiting.current = await store.save(changes) === 'waiting';
      if (waiting.current) setMessage(t(WAITING));
      return true;
    } catch (error) {
      setMessage(t('That did not save: {0}', (error as Error).message));
      return false;
    }
  };
  const report = (text: string) => setMessage(waiting.current ? t(WAITING) : text);
  const updatePerson = (id: string, change: (person: Person) => Person) => {
    const person = latest.current?.people[id];
    return person ? save({ [id]: change(person) }) : Promise.resolve(false);
  };

  const openForm = (heading: Text, person: Partial<Person>, extra: Partial<Draft> = {}) => {
    if (mayLeaveForm()) setDraft({ heading, person: { ...EMPTY_PERSON, ...person }, ...extra });
  };
  /** Someone in the tree, as the form needs them: with their partners on their own side. */
  const forForm = (id: string): Person => {
    const partners = partnersOf(people, id);
    return { ...people[id], parents: parentsOf(people, id), partners, former: partners.filter(x => isFormer(people, id, x)) };
  };
  const editCurrent = (addLink = false) => {
    const id = current!;
    const person = forForm(id);
    openForm('Edit details', { ...person, links: [...person.links ?? [], ...(addLink ? [{ title: '', note: '', url: '' }] : [])] },
      { personId: id, asks: childrenOf(people, id).length ? 'parent' : person.partners.length ? 'partner' : undefined });
  };
  const addRelative = (relative: Relative) => {
    const id = current!;
    const parents = parentsOf(people, id);
    const stepParents = stepParentsOf(people, id);
    const partners = partnersOf(people, id).filter(x => !isFormer(people, id, x));
    const both = partners.length === 1 ? [id, partners[0]] : [id];
    const of = [named(id)];
    /** The unnamed relative gets this name, instead of someone new beside them. */
    const nameUnknown = (heading: Text, unknown: string) => openForm(heading, forForm(unknown), { of, personId: unknown, asks: 'parent' });
    // Brothers, sisters and step relatives are related through a parent, who may not be in the tree yet.
    const between: Between = { child: id, ...(!parents.length && { parent: crypto.randomUUID() }) };
    const parent = parents[0] ?? between.parent;

    if (relative === 'pet') openForm('Add a pet of {0}', { kind: 'pet', parents: both }, { of: both.map(named) });
    if (relative === 'partner') openForm('Add a partner of {0}', { partners: [id] }, { of, asks: 'partner' });
    if (relative === 'child') openForm('Add a child of {0}', { parents: both }, { of: both.map(named) });
    if (relative === 'parent') {
      const unknown = unknownIn(people, parents);
      if (unknown) nameUnknown('Add a parent of {0}', unknown);
      else openForm('Add a parent of {0}', { partners: parents }, { of, childId: id, asks: 'parent' });
    }
    if (relative === 'sibling') openForm('Add a sibling of {0}', { parents: parents.length ? parents : [parent] }, { of, between });
    if (relative === 'step-parent') {
      const unknown = unknownIn(people, stepParents);
      if (unknown) nameUnknown('Add a step-parent of {0}', unknown);
      else openForm('Add a step-parent of {0}', { partners: [parent] }, { of, asks: 'parent', between });
    }
    if (relative === 'step-sibling') {
      const stepParent = stepParents[0] ?? crypto.randomUUID();
      openForm('Add a step-sibling of {0}', { parents: [stepParent] }, { of, between: { ...between, ...(!stepParents.length && { stepParent }) } });
    }
  };

  const saveDraft = async (person: Person) => {
    const id = draft!.personId ?? crypto.randomUUID();
    // Files may have been added elsewhere while the form was open.
    const stored = people[id];
    const full = stored ? { ...person, files: stored.files, portrait: stored.portrait, portraitOf: stored.portraitOf } : person;
    const between = draft!.between && people[draft!.between.child] ? addBetween(people, draft!.between) : {};
    if (!await save({ ...between, ...savePerson(applyChanges(people, between), id, full, draft!.childId) })) return;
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
      setMessage(t('Adding {0} of {1}…', index + 1, files.length));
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
    if (refused.length) setMessage(t('Not added. {0}.', refused.join('. ')));
    else report(t(files.length > 1 ? '{0} files added.' : '{0} file added.', files.length));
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
    report(t('Deleted {0}.', gone.title || t('the file')));
    await store.remove(removed.filter((id): id is string => !!id));
  };
  const useAsPortrait = async () => {
    const id = current!;
    const old = people[id].portrait;
    setOpenFile(null);
    try {
      const portrait = await makePortrait(store, await (await fetch(fileUrl(file!.id))).blob());
      if (await updatePerson(id, person => ({ ...person, portrait, portraitOf: file!.id }))) {
        report(t('Portrait updated.'));
        if (old) await store.remove([old]);
      }
    } catch (error) {
      setMessage(t('The portrait was not changed: {0}', (error as Error).message));
    }
  };

  const samples = Object.keys(people).filter(id => people[id].sample);
  const isEmpty = !Object.keys(people).length;

  return (
    <div ref={app} className="app">
      <main>
        <h1>Thum</h1>
        <div className="toolbar">
          <SearchBox people={people} onSelect={select} />
          {canEdit && !isEmpty && <button className="link" onClick={() => openForm('Add a person', {})}>{t('Add person')}</button>}
          {children && (
            <div className="mine">
              {me && people[me] && <button className="link" onClick={() => select(me)}>{t('My profile')}</button>}
              {children}
            </div>
          )}
          <LanguageSwitch />
        </div>
        {!isEmpty && <NameTabs people={people} filter={filter} onChange={next => { select(null); setFilter(next); }} />}
        {isEmpty ? (
          <div className="empty">
            <h2>{t('Start with yourself')}</h2>
            <p>{t('Add one person, then grow the tree from them: parents, partners, children and siblings.')}</p>
            {canEdit && <button className="primary" onClick={() => openForm('Add the first person', {})}>{t('Add the first person')}</button>}
          </div>
        ) : <TreeCanvas people={shown} everyone={people} selected={current} fileUrl={fileUrl} onSelect={select} />}
        {canEdit && samples.length > 0 && (
          <div className="sample-note">
            {t('Placeholder relatives. Open one to rename or remove them.')}
            <ConfirmButton className="link" label={t('Clear them all')} question={t('Remove all placeholders?')} onConfirm={() => removePeople(samples)} />
          </div>
        )}
      </main>
      {(draft || current) && (
        <aside key={draft ? `form ${draft.heading}${draft.of}` : current} className={draft ? '' : 'profile'} data-tall={tall} aria-label={t('Person details')} onScroll={event => { scrolled.current = event.currentTarget.scrollTop; }}>
          {!draft && <SheetHandle tall={tall} onTall={setTall} onClose={() => select(null)} />}
          {draft
            ? <PersonForm people={people} draft={draft} fileUrl={fileUrl} onDirty={rememberDraft} onSave={saveDraft} onCancel={closeForm} />
            : <PersonPanel people={people} id={current!} canEdit={canEdit} fileUrl={fileUrl} onSelect={select} onEdit={() => editCurrent()} onAddLink={() => editCurrent(true)}
                onDirty={setDirty} onRename={name => updatePerson(current!, person => ({ ...person, ...name, sample: false }))}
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
