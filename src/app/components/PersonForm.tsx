import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { People, Person, WebLink } from '@/types/family';
import { type Between, childrenOf, descendantsOf, isoDate, lifespan, nameOf, parentAsLeft, parentAsOf, tidyDate } from '@/utils/family';
import { t, type Text } from '@/utils/language';
import NameFields, { tidyName } from './NameFields';
import Ring from './Ring';

/** What the form was opened for. personId is missing for someone new. */
export interface Draft {
  heading: Text;
  /** The names that go into the heading. */
  of?: string[];
  personId?: string;
  /** Set when the new person is a parent of someone already in the tree. */
  childId?: string;
  between?: Between;
  /** Whether to ask for a mother or father, or for a woman or man. */
  asks?: 'parent' | 'partner';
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

const PARENTS = [['mother', 'Mother', 'Woman'], ['father', 'Father', 'Man']] as const;

const label = (person: Person) => [nameOf(person), lifespan(person)].filter(Boolean).join(', ');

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
  const left = parentAsLeft(people, draft.childId ? [draft.childId] : draft.personId ? childrenOf(people, draft.personId) : [], draft.personId);
  const parentAs = person.parentAs ?? left;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await onSave({ ...person, parentAs, born: tidyDate(person.born), died: tidyDate(person.died), ...tidyName(person) });
    setSaving(false);
  };

  const text = (field: 'birthName' | 'birthplace', title: Text, placeholder?: Text) => (
    <label className="row">
      {t(title)}
      <input value={person[field]} placeholder={placeholder && t(placeholder)} maxLength={200} autoComplete="off" onChange={event => change({ [field]: event.target.value })} />
    </label>
  );
  const date = (field: 'born' | 'died', title: Text) => {
    const value = person[field];
    const tidy = tidyDate(value);
    // Dates saved before there was a set format stay as they are until someone changes them.
    const saved = draft.personId && people[draft.personId]?.[field];
    const valid = !tidy || value === saved || /^\d{4}$/.test(tidy) || isoDate(tidy);
    return (
      <label className="row date">
        {t(title)}
        <input value={value} placeholder={t('MM-DD-YYYY or year')} maxLength={200} inputMode="numeric" autoComplete="off"
          ref={input => { input?.setCustomValidity(valid ? '' : t('Use MM-DD-YYYY, such as 05-12-1932, or only the year.')); }}
          onChange={event => change({ [field]: event.target.value })} onBlur={() => { if (tidy !== value) change({ [field]: tidy }); }} />
        <span>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 4.5h15v13h-15zM2.5 8.5h15M6.5 2v4M13.5 2v4" /></svg>
          <input type="date" aria-label={t('{0}: choose from a calendar', t(title))} title={t('Choose from a calendar')} tabIndex={-1} value={isoDate(tidy)}
            onChange={event => change({ [field]: event.target.value.replace(/^(\d+)-(\d+)-(\d+)$/, '$2-$3-$1') })} />
        </span>
      </label>
    );
  };
  const parent = (index: number, title: Text) => (
    <label className="row">
      {t(title)}
      <select value={person.parents[index] ?? ''} onChange={event => setParent(index, event.target.value)}>
        <option value="">{t('None')}</option>
        {possibleParents.filter(id => id !== person.parents[1 - index])
          .map(id => <option key={id} value={id}>{label(people[id])}</option>)}
      </select>
    </label>
  );

  const relative = (id: string) => <span className="kin" key={id}><Ring person={people[id]} fileUrl={fileUrl} />{nameOf(people[id])}</span>;
  const isMother = (id: string) => Number(parentAsOf(people, id) === 'mother');
  const parents = person.parents.filter(id => people[id]).sort((a, b) => isMother(b) - isMother(a));
  const beside = isPet ? parents[0] : person.partners.find(id => people[id] && !person.former.includes(id));

  return (
    <form className="person-form" onSubmit={submit}>
      <h2>{t(draft.heading, (draft.of ?? []).join(t(' and ')))}</h2>
      <div className={`place ${person.kind ?? ''}`}>
        {!isPet && parents.length > 0 && <><div className="couple">{parents.map(relative)}</div><i /></>}
        <div className={`couple ${parentAs ?? ''}`}>
          {beside && relative(beside)}
          <Ring person={person} fileUrl={fileUrl} />
        </div>
        <NameFields person={person} onChange={change} />
        {draft.childId && people[draft.childId] && <><i />{relative(draft.childId)}</>}
      </div>
      {draft.asks && (
        <div className="choices" role="group" aria-label={t(draft.asks === 'parent' ? 'Mother or father' : 'Woman or man')}>
          {PARENTS.map(([choice, parent, partner]) => (
            <button type="button" key={choice} aria-pressed={parentAs === choice} disabled={!!left && left !== choice && parentAs !== choice}
              onClick={() => change({ parentAs: person.parentAs === choice ? undefined : choice })}>{t(draft.asks === 'parent' ? parent : partner)}</button>
          ))}
        </div>
      )}
      {date('born', 'Born')}
      {date('died', 'Died')}
      {!isPet && text('birthplace', 'Birthplace')}
      {!isPet && text('birthName', 'Maiden name', 'Last name at birth, if different')}
      <label className="row">
        {t('Story')}
        <textarea value={person.notes} rows={2} maxLength={20000} onChange={event => change({ notes: event.target.value })} />
      </label>
      {/* A closed section would hide the field that stops the form from saving. */}
      <details open={draft.person.links?.some(link => !link.url) || undefined} onInvalidCapture={event => { event.currentTarget.open = true; }}>
        <summary>{t('Websites and work')}</summary>
        {links.map((link, i) => (
          <div className="link-row" key={i}>
            <input aria-label={t('Title')} placeholder={t('Title or workplace')} value={link.title} maxLength={200} autoFocus={!link.url}
              onChange={event => setLink(i, { title: event.target.value })} />
            <button type="button" className="icon" aria-label={t('Remove link {0}', link.title || i + 1)}
              onClick={() => change({ links: links.filter((_, other) => other !== i) })}>×</button>
            <input aria-label={t('Web address')} type="url" placeholder="example.com" value={link.url} maxLength={2000} required
              pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title={t('A web address, such as https://example.com')}
              onChange={event => setLink(i, { url: event.target.value })}
              onBlur={() => { if (link.url && !/^[a-z]+:/i.test(link.url)) setLink(i, { url: `https://${link.url.trim()}` }); }} />
            <input aria-label={t('Role or years')} placeholder={t('Role or years, if any')} value={link.note} maxLength={200}
              onChange={event => setLink(i, { note: event.target.value })} />
          </div>
        ))}
        <button type="button" className="link" onClick={() => change({ links: [...links, { title: '', note: '', url: '' }] })}>{t('Add link')}</button>
      </details>
      {!draft.childId && <details>
        <summary>{t(isPet ? 'Owners' : 'Parents')}</summary>
        {parent(0, isPet ? 'Owner' : 'Parent')}
        {parent(1, isPet ? 'Other owner' : 'Other parent')}
      </details>}
      {!isPet && <details>
        <summary>{t('Partners')}</summary>
        {person.partners.filter(id => people[id]).map(id => (
          <div className="partner-row" key={id}>
            <span>{nameOf(people[id])}</span>
            <select aria-label={t('Status with {0}', nameOf(people[id]))} value={person.former.includes(id) ? 'former' : 'current'}
              onChange={event => setFormer(id, event.target.value === 'former')}>
              <option value="current">{t('Current')}</option>
              <option value="former">{t('Former')}</option>
            </select>
            <button type="button" className="icon" aria-label={t('Unlink {0}', nameOf(people[id]))} onClick={() => removePartner(id)}>×</button>
          </div>
        ))}
        <select aria-label={t('Link a partner')} value="" onChange={event => change({ partners: [...person.partners, event.target.value] })}>
          <option value="">{t('Link someone already in the tree')}</option>
          {everyone.filter(id => !person.partners.includes(id)).map(id => <option key={id} value={id}>{label(people[id])}</option>)}
        </select>
      </details>}
      <div className="actions">
        <button className="primary" disabled={saving}>{t(saving ? 'Saving…' : draft.personId ? 'Save' : 'Add to tree')}</button>
        <button type="button" className="link" onClick={onCancel}>{t('Cancel')}</button>
      </div>
    </form>
  );
}
