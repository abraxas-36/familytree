import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { People, Person, WebLink } from '@/types/family';
import { descendantsOf, firstNameOf, initialsOf, isoDate, lastNameOf, lifespan, tidyDate } from '@/utils/family';
import { PAW } from './TreeCanvas';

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
  fileUrl: (id: string) => string;
  onDirty: (person: Person) => void;
  onSave: (person: Person) => Promise<void>;
  onCancel: () => void;
}

/** Someone as they are drawn on the tree: a photo, a paw or initials. */
function Ring({ person, fileUrl }: { person: Person; fileUrl: Props['fileUrl'] }) {
  return (
    <span className="node">
      {/* eslint-disable-next-line @next/next/no-img-element -- private files, already scaled down on upload */}
      {person.portrait ? <img src={fileUrl(person.portrait)} alt="" />
        : !person.kind ? initialsOf(person) : <svg viewBox="-20 -20 40 40" aria-hidden="true">{PAW.map(([cx, cy, rx, ry]) => <ellipse key={cx} {...{ cx, cy, rx, ry }} />)}</svg>}
    </span>
  );
}

const fullName = (first: string, last: string) => (last ? `${first} ${last}` : first);
const label = (person: Person) => [person.name, lifespan(person)].filter(Boolean).join(', ');

export default function PersonForm({ people, draft, fileUrl, onDirty, onSave, onCancel }: Props) {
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
    const last = lastNameOf(person).trim();
    await onSave({ ...person, born: tidyDate(person.born), died: tidyDate(person.died), name: isPet ? person.name.trim() : fullName(firstNameOf(person).trim(), last), ...(!isPet && { lastName: last }) });
    setSaving(false);
  };

  const text = (field: 'birthName' | 'birthplace', title: string, placeholder = '') => (
    <label className="row">
      {title}
      <input value={person[field]} placeholder={placeholder} maxLength={200} autoComplete="off" onChange={event => change({ [field]: event.target.value })} />
    </label>
  );
  const date = (field: 'born' | 'died', title: string) => {
    const value = person[field];
    const tidy = tidyDate(value);
    // Dates saved before there was a set format stay as they are until someone changes them.
    const saved = draft.personId && people[draft.personId]?.[field];
    const valid = !tidy || value === saved || /^\d{4}$/.test(tidy) || isoDate(tidy);
    return (
      <label className="row date">
        {title}
        <input value={value} placeholder="MM-DD-YYYY or year" maxLength={200} inputMode="numeric" autoComplete="off"
          ref={input => { input?.setCustomValidity(valid ? '' : 'Use MM-DD-YYYY, such as 05-12-1932, or only the year.'); }}
          onChange={event => change({ [field]: event.target.value })} onBlur={() => { if (tidy !== value) change({ [field]: tidy }); }} />
        <span>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 4.5h15v13h-15zM2.5 8.5h15M6.5 2v4M13.5 2v4" /></svg>
          <input type="date" aria-label={`${title}: choose from a calendar`} title="Choose from a calendar" tabIndex={-1} value={isoDate(tidy)}
            onChange={event => change({ [field]: event.target.value.replace(/^(\d+)-(\d+)-(\d+)$/, '$2-$3-$1') })} />
        </span>
      </label>
    );
  };
  const parent = (index: number, title: string) => (
    <label className="row">
      {title}
      <select value={person.parents[index] ?? ''} onChange={event => setParent(index, event.target.value)}>
        <option value="">None</option>
        {possibleParents.filter(id => id !== person.parents[1 - index])
          .map(id => <option key={id} value={id}>{label(people[id])}</option>)}
      </select>
    </label>
  );

  const relative = (id: string) => <span className="kin" key={id}><Ring person={people[id]} fileUrl={fileUrl} />{people[id].name}</span>;
  const parents = person.parents.filter(id => people[id]);
  const beside = isPet ? parents[0] : person.partners.find(id => people[id] && !person.former.includes(id));

  return (
    <form className="person-form" onSubmit={submit}>
      <h2>{draft.heading}</h2>
      <div className={`place ${person.kind ?? ''}`}>
        {!isPet && parents.length > 0 && <><div className="couple">{parents.map(relative)}</div><i /></>}
        <div className="couple">
          {beside && relative(beside)}
          <Ring person={person} fileUrl={fileUrl} />
        </div>
        <div className="names">
          <input className="name-field" aria-label={isPet ? 'Name' : 'First name'} placeholder={isPet ? 'Name' : 'First name'}
            value={isPet ? person.name : firstNameOf(person)} maxLength={100} autoComplete="off" required pattern=".*\S.*" autoFocus
            onChange={event => change(isPet ? { name: event.target.value } : { name: fullName(event.target.value, lastNameOf(person)), lastName: lastNameOf(person) })} />
          {!isPet && <input className="name-field" aria-label="Last name" placeholder="Last name" value={lastNameOf(person)} maxLength={100} autoComplete="off"
            onChange={event => change({ name: fullName(firstNameOf(person), event.target.value), lastName: event.target.value })} />}
        </div>
        {draft.childId && people[draft.childId] && <><i />{relative(draft.childId)}</>}
      </div>
      {date('born', 'Born')}
      {date('died', 'Died')}
      {!isPet && text('birthplace', 'Birthplace')}
      {!isPet && text('birthName', 'Maiden name', 'Last name at birth, if different')}
      <label className="row">
        Story
        <textarea value={person.notes} rows={2} maxLength={20000} onChange={event => change({ notes: event.target.value })} />
      </label>
      {/* A closed section would hide the field that stops the form from saving. */}
      <details open={links.some(link => !link.url) || undefined} onInvalidCapture={event => { event.currentTarget.open = true; }}>
        <summary>Websites and work</summary>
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
      </details>
      {!draft.childId && <details>
        <summary>{isPet ? 'Owners' : 'Parents'}</summary>
        {parent(0, isPet ? 'Owner' : 'Parent')}
        {parent(1, isPet ? 'Other owner' : 'Other parent')}
      </details>}
      {!isPet && <details>
        <summary>Partners</summary>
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
      </details>}
      <div className="actions">
        <button className="primary" disabled={saving}>{saving ? 'Saving…' : draft.personId ? 'Save' : 'Add to tree'}</button>
        <button type="button" className="link" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
