import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { People, Person, WebLink } from '@/types/family';
import { descendantsOf, lifespan } from '@/utils/family';

/** What the form was opened for. personId is missing for someone new. */
export interface Draft {
  heading: string;
  personId?: string;
  /** Set when the new person is a parent of someone already in the tree. */
  childId?: string;
  person: Person;
}

interface Props {
  people: People;
  draft: Draft;
  onDirty: (person: Person) => void;
  onSave: (person: Person) => Promise<void>;
  onCancel: () => void;
}

const label = (person: Person) => [person.name, lifespan(person)].filter(Boolean).join(', ');

export default function PersonForm({ people, draft, onDirty, onSave, onCancel }: Props) {
  const [person, setPerson] = useState(draft.person);
  const [saving, setSaving] = useState(false);
  const change = (part: Partial<Person>) => setPerson({ ...person, ...part });

  useEffect(() => { if (person !== draft.person) onDirty(person); }, [person, draft, onDirty]);

  const everyone = useMemo(
    () => Object.keys(people).filter(id => id !== draft.personId && !people[id].kind).sort((a, b) => people[a].name.localeCompare(people[b].name)),
    [people, draft],
  );
  // Nobody can be their own ancestor.
  const anchor = draft.personId ?? draft.childId;
  const possibleParents = useMemo(() => {
    const younger = anchor ? descendantsOf(people, anchor).add(anchor) : new Set<string>();
    return everyone.filter(id => !younger.has(id));
  }, [people, everyone, anchor]);

  const setParent = (index: number, id: string) => {
    const parents = [person.parents[0] ?? '', person.parents[1] ?? ''];
    parents[index] = id;
    change({ parents: [...new Set(parents.filter(Boolean))] });
  };
  const setFormer = (id: string, former: boolean) =>
    change({ former: former ? [...person.former, id] : person.former.filter(x => x !== id) });
  const removePartner = (id: string) =>
    change({ partners: person.partners.filter(x => x !== id), former: person.former.filter(x => x !== id) });

  const links = person.links ?? [];
  const setLink = (index: number, part: Partial<WebLink>) => change({ links: links.map((link, i) => (i === index ? { ...link, ...part } : link)) });
  const isPet = person.kind === 'pet';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await onSave({ ...person, name: person.name.trim() });
    setSaving(false);
  };

  const text = (field: 'name' | 'birthName' | 'born' | 'died' | 'birthplace', title: string, placeholder = '') => (
    <label>
      {title}
      <input value={person[field]} placeholder={placeholder} maxLength={200} autoComplete="off"
        required={field === 'name'} pattern={field === 'name' ? '.*\\S.*' : undefined} autoFocus={field === 'name'}
        onChange={event => change({ [field]: event.target.value })} />
    </label>
  );
  const parent = (index: number, title: string) => (
    <label>
      {title}
      <select value={person.parents[index] ?? ''} onChange={event => setParent(index, event.target.value)}>
        <option value="">None</option>
        {possibleParents.filter(id => id !== person.parents[1 - index])
          .map(id => <option key={id} value={id}>{label(people[id])}</option>)}
      </select>
    </label>
  );

  return (
    <form className="person-form" onSubmit={submit}>
      <h2>{draft.heading}</h2>
      {text('name', 'Name')}
      <div className="pair">
        {text('born', 'Born', '1932 or 12 May 1932')}
        {text('died', 'Died', 'Blank if living')}
      </div>
      {!isPet && text('birthName', 'Name at birth, if different')}
      {!isPet && text('birthplace', 'Birthplace')}
      <label>
        Story and notes
        <textarea value={person.notes} maxLength={20000} onChange={event => change({ notes: event.target.value })} />
      </label>
      {!draft.childId && <div className="pair">{parent(0, isPet ? 'Owner' : 'Parent')}{parent(1, isPet ? 'Other owner' : 'Other parent')}</div>}
      <fieldset>
        <legend>Websites and work</legend>
        {links.map((link, i) => (
          <div className="link-row" key={i}>
            <input aria-label="Title" placeholder="Title or workplace" value={link.title} maxLength={200} autoFocus={!link.url}
              onChange={event => setLink(i, { title: event.target.value })} />
            <button type="button" className="icon" aria-label={`Remove link ${link.title || i + 1}`}
              onClick={() => change({ links: links.filter((_, other) => other !== i) })}>×</button>
            <input aria-label="Web address" type="url" placeholder="example.com" value={link.url} maxLength={2000} required
              pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="A web address, such as https://example.com"
              onChange={event => setLink(i, { url: event.target.value })}
              onBlur={() => { if (link.url && !/^[a-z]+:/i.test(link.url)) setLink(i, { url: `https://${link.url.trim()}` }); }} />
            <input aria-label="Role or years" placeholder="Role or years, if any" value={link.note} maxLength={200}
              onChange={event => setLink(i, { note: event.target.value })} />
          </div>
        ))}
        <button type="button" className="link" onClick={() => change({ links: [...links, { title: '', note: '', url: '' }] })}>Add link</button>
      </fieldset>
      {!isPet && <fieldset>
        <legend>Partners</legend>
        {person.partners.filter(id => people[id]).map(id => (
          <div className="partner-row" key={id}>
            <span>{people[id].name}</span>
            <select aria-label={`Status with ${people[id].name}`} value={person.former.includes(id) ? 'former' : 'current'}
              onChange={event => setFormer(id, event.target.value === 'former')}>
              <option value="current">Current</option>
              <option value="former">Former</option>
            </select>
            <button type="button" className="icon" aria-label={`Unlink ${people[id].name}`} onClick={() => removePartner(id)}>×</button>
          </div>
        ))}
        <select aria-label="Link a partner" value="" onChange={event => change({ partners: [...person.partners, event.target.value] })}>
          <option value="">Link someone already in the tree</option>
          {everyone.filter(id => !person.partners.includes(id)).map(id => <option key={id} value={id}>{label(people[id])}</option>)}
        </select>
      </fieldset>}
      <div className="actions">
        <button className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className="link" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
