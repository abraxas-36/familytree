import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import type { FamilyFile, FileKind, People, Person } from '@/types/family';
import { lifespan, parentAsOf, parentsOf, relationsOf, webAddress } from '@/utils/family';
import { acceptFor, isImage } from '@/utils/files';
import { relation, t, type Text } from '@/utils/language';
import ConfirmButton from './ConfirmButton';
import NameFields, { tidyName } from './NameFields';
import Ring from './Ring';

export type Relative = 'parent' | 'partner' | 'child' | 'sibling' | 'step-parent' | 'step-sibling' | 'pet';

const SECTIONS: { kind: FileKind; title: Text; add: Text }[] = [
  { kind: 'photo', title: 'Photos', add: 'Add photos' },
  { kind: 'document', title: 'Documents', add: 'Add documents' },
  { kind: 'certificate', title: 'Certificates', add: 'Add certificates' },
];

interface Props {
  people: People;
  id: string;
  canEdit: boolean;
  fileUrl: (id: string) => string;
  onSelect: (id: string | null) => void;
  onEdit: () => void;
  onAddLink: () => void;
  onDirty: (dirty: boolean) => void;
  /** Resolves to whether the name was saved. */
  onRename: (name: Partial<Person>) => Promise<boolean>;
  onRemove: () => void;
  onAddRelative: (relative: Relative) => void;
  onUpload: (kind: FileKind, files: File[]) => void;
  onOpenFile: (file: FamilyFile) => void;
  onDeleteFile: (file: FamilyFile) => void;
}

const formatSize = (bytes: number) => (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);

/** The name, changed where it stands. */
function NameEditor({ person, onDirty, onRename, onDone }: Pick<Props, 'onDirty' | 'onRename'> & { person: Person; onDone: () => void }) {
  const [draft, setDraft] = useState(person);
  useEffect(() => () => onDirty(false), [onDirty]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await onRename(tidyName(draft))) onDone();
  };
  return (
    <form id="name-editor" onSubmit={submit} onKeyDown={event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onDone();
    }}>
      <NameFields person={draft} onChange={part => { onDirty(true); setDraft({ ...draft, ...part }); }} />
    </form>
  );
}

export default function PersonPanel({ people, id, canEdit, fileUrl, onSelect, onEdit, onAddLink, onDirty, onRename, onRemove, onAddRelative, onUpload, onOpenFile, onDeleteFile }: Props) {
  const person = people[id];
  const [renaming, setRenaming] = useState(false);
  const count = person.files.length;
  const parents = parentsOf(people, id);
  const relations = [...relationsOf(people, id)];
  const addable: [Relative, Text, boolean][] = [
    ['parent', 'Parent', parents.length < 2],
    ['partner', 'Partner', true],
    ['child', 'Child', true],
    ['sibling', 'Sibling', parents.length > 0],
    ['step-parent', 'Step-parent', parents.length > 0],
    ['step-sibling', 'Step-sibling', parents.length > 0],
    ['pet', 'Pet', true],
  ];
  const isPet = person.kind === 'pet';
  const links = (person.links ?? []).map(link => ({ ...link, address: webAddress(link.url) }));
  const facts: [Text, string][] = [
    ['Born', person.born], ['Died', person.died], ['Birthplace', person.birthplace], ['Maiden name', person.birthName],
  ];

  const choose = (kind: FileKind) => (event: ChangeEvent<HTMLInputElement>) => {
    onUpload(kind, [...event.target.files ?? []]);
    event.target.value = '';
  };
  return (
    <>
      {person.portrait && (
        <div className="cover">
          {/* eslint-disable-next-line @next/next/no-img-element -- private files, already scaled down on upload */}
          <img src={fileUrl(person.portrait)} alt={t('Portrait of {0}', person.name)} draggable={false} />
        </div>
      )}
      <div className="details">
        {!person.portrait && (
          <label className="no-photo">
            <Ring person={person} fileUrl={fileUrl} />
            {canEdit && <><span className="link">{t('Add a photo')}</span><input className="hidden" type="file" accept={acceptFor('photo')} onChange={choose('photo')} /></>}
          </label>
        )}
        {renaming ? <NameEditor person={person} onDirty={onDirty} onRename={onRename} onDone={() => setRenaming(false)} /> : (
          <h2>
            {canEdit ? (
              <button title={t('Change the name')} onClick={() => setRenaming(true)}>
                {person.name}
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17l1-4L14 3l3 3L7 16z" /></svg>
              </button>
            ) : person.name}
          </h2>
        )}
        <p className="life">{[isPet && t('Pet'), lifespan(person)].filter(Boolean).join(', ')}</p>
        {person.notes && <p className="story">{person.notes}</p>}
        <dl>
          {facts.filter(([, value]) => value).map(([title, value]) => <div key={title}><dt>{t(title)}</dt><dd>{value}</dd></div>)}
        </dl>
        <section>
          <h3>{t(isPet ? 'Family' : 'Family and pets')}</h3>
          <ul>
            {relations.map(([other, role]) => (
              <li key={other}>
                <button onClick={() => onSelect(other)}><Ring person={people[other]} fileUrl={fileUrl} /><b>{people[other].name}</b><small>{relation(role, parentAsOf(people, other))}</small></button>
              </li>
            ))}
          </ul>
          {canEdit && !isPet && (
            <details key={id}>
              <summary>{t('Add a relative')}</summary>
              <div className="choices">
                {addable.filter(([, , possible]) => possible)
                  .map(([relative, title]) => <button key={relative} onClick={() => onAddRelative(relative)}>{t(title)}</button>)}
              </div>
            </details>
          )}
        </section>
        {(canEdit || links.length > 0) && (
          <section>
            <div className="section-title">
              <h3>{t(isPet ? 'Websites' : 'Websites and work')}</h3>
              {canEdit && <button className="link" onClick={onAddLink}>{t('Add link')}</button>}
            </div>
            <ul>
              {links.map(({ title, note, address }, i) => address && (
                <li key={i}>
                  <a href={address.href} target="_blank" rel="noopener noreferrer">
                    <b>{title || address.hostname}{note && <small>{note}</small>}</b><small>{address.hostname.replace(/^www\./, '')}</small>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      {SECTIONS.map(({ kind, title, add }) => {
        const files = person.files.filter(file => file.kind === kind);
        if (!canEdit && !files.length) return null;
        return (
          <section key={kind}>
            <div className="section-title">
              <h3>{t(title)}</h3>
              {canEdit && (
                <label className="link">
                  {t(add)}
                  <input className="hidden" type="file" multiple accept={acceptFor(kind)} onChange={choose(kind)} />
                </label>
              )}
            </div>
            <div className={kind === 'photo' ? 'photos' : 'files'}>
              {files.map(file => (
                <div key={file.id}>
                <button onClick={() => onOpenFile(file)} aria-label={file.title || t('Untitled')}>
                  {isImage(file)
                    // eslint-disable-next-line @next/next/no-img-element -- private thumbnail
                    ? <img src={fileUrl(file.thumb ?? file.id)} alt="" loading="lazy" />
                    : <span className="file-type">{file.type === 'application/pdf' ? 'PDF' : t('Text')}</span>}
                  {kind !== 'photo' && (
                    <span><b>{file.title || t('Untitled')}</b><small>{[file.date, formatSize(file.size)].filter(Boolean).join(', ')}</small></span>
                  )}
                </button>
                {canEdit && <ConfirmButton className="delete" label="×" question={t('Delete?')} name={file.title || t('Untitled')} onConfirm={() => onDeleteFile(file)} />}
                </div>
              ))}
            </div>
          </section>
        );
      })}
        {canEdit && (
          <ConfirmButton className="link remove" label={t('Remove from tree')} onConfirm={onRemove}
            question={t(!count ? 'Remove for good?' : count > 1 ? 'Remove for good, with {0} files?' : 'Remove for good, with {0} file?', count)} />
        )}
        <div className="actions">
          {renaming ? (
            <>
              <button key="save" className="primary" form="name-editor">{t('Save name')}</button>
              <button key="cancel" className="link" onClick={() => setRenaming(false)}>{t('Cancel')}</button>
            </>
          ) : (
            <>
              {canEdit && <button key="edit" className="primary" onClick={onEdit}>{t('Edit details')}</button>}
              <button key="close" className="link" onClick={() => onSelect(null)}>{t('Close')}</button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
