import type { ChangeEvent } from 'react';
import type { FamilyFile, FileKind, People } from '@/types/family';
import { childrenOf, isFormer, parentsOf, partnersOf, siblingsOf } from '@/utils/family';
import { acceptFor, isImage } from '@/utils/files';
import ConfirmButton from './ConfirmButton';
import Portrait from './Portrait';

export type Relative = 'parent' | 'partner' | 'child' | 'sibling';

const SECTIONS: { kind: FileKind; title: string }[] = [
  { kind: 'photo', title: 'Photos' },
  { kind: 'document', title: 'Documents' },
  { kind: 'certificate', title: 'Certificates' },
];

interface Props {
  people: People;
  id: string;
  canEdit: boolean;
  fileUrl: (id: string) => string;
  onSelect: (id: string | null) => void;
  onEdit: () => void;
  onRemove: () => void;
  onAddRelative: (relative: Relative) => void;
  onUpload: (kind: FileKind, files: File[]) => void;
  onOpenFile: (file: FamilyFile) => void;
}

const formatSize = (bytes: number) => (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);

export default function PersonPanel({ people, id, canEdit, fileUrl, onSelect, onEdit, onRemove, onAddRelative, onUpload, onOpenFile }: Props) {
  const person = people[id];
  const count = person.files.length;
  const parents = parentsOf(people, id);
  const relatives = { Parents: parents, Partners: partnersOf(people, id), Siblings: siblingsOf(people, id), Children: childrenOf(people, id) };
  const addable: [Relative, string, boolean][] = [
    ['parent', 'Parent', parents.length < 2],
    ['partner', 'Partner', true],
    ['child', 'Child', true],
    ['sibling', 'Sibling', parents.length > 0],
  ];
  const facts: [string, string][] = [
    ['Born', person.born], ['Died', person.died], ['Birthplace', person.birthplace], ['Name at birth', person.birthName],
  ];

  const choose = (kind: FileKind) => (event: ChangeEvent<HTMLInputElement>) => {
    onUpload(kind, [...event.target.files ?? []]);
    event.target.value = '';
  };
  return (
    <>
      <button className="icon close" aria-label="Close" onClick={() => onSelect(null)}>×</button>
      <Portrait person={person} fileUrl={fileUrl} />
      <h2>{person.name}</h2>
      <dl>
        {facts.filter(([, value]) => value).map(([title, value]) => <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
        {Object.entries(relatives).filter(([, ids]) => ids.length).map(([title, ids]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>
              {ids.map(other => (
                <button className="link" key={other} onClick={() => onSelect(other)}>
                  {people[other].name}{title === 'Partners' && isFormer(people, id, other) && ' (former)'}
                </button>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      {person.notes && <p className="notes">{person.notes}</p>}
      {canEdit && (
        <>
          <div className="actions">
            <button className="link" onClick={onEdit}>Edit details</button>
            <ConfirmButton className="link" label="Remove from tree" onConfirm={onRemove}
              question={count ? `Remove for good, with ${count} file${count > 1 ? 's' : ''}?` : 'Remove for good?'} />
          </div>
          <section>
            <h3>Add a relative</h3>
            <div className="actions">
              {addable.filter(([, , possible]) => possible)
                .map(([relative, title]) => <button className="link" key={relative} onClick={() => onAddRelative(relative)}>{title}</button>)}
            </div>
          </section>
        </>
      )}
      {SECTIONS.map(({ kind, title }) => {
        const files = person.files.filter(file => file.kind === kind);
        if (!canEdit && !files.length) return null;
        return (
          <section key={kind}>
            <div className="section-title">
              <h3>{title}</h3>
              {canEdit && (
                <label className="link">
                  Add {title.toLowerCase()}
                  <input className="hidden" type="file" multiple accept={acceptFor(kind)} onChange={choose(kind)} />
                </label>
              )}
            </div>
            <div className={kind === 'photo' ? 'photos' : 'files'}>
              {files.map(file => (
                <button key={file.id} onClick={() => onOpenFile(file)} aria-label={file.title || 'Untitled'}>
                  {isImage(file)
                    // eslint-disable-next-line @next/next/no-img-element -- private thumbnail
                    ? <img src={fileUrl(file.thumb ?? file.id)} alt="" loading="lazy" />
                    : <span className="file-type">{file.type === 'application/pdf' ? 'PDF' : 'Text'}</span>}
                  {kind !== 'photo' && (
                    <span><b>{file.title || 'Untitled'}</b><small>{[file.date, formatSize(file.size)].filter(Boolean).join(', ')}</small></span>
                  )}
                </button>
              ))}
            </div>
            {!files.length && <p className="none">None yet.</p>}
          </section>
        );
      })}
    </>
  );
}
