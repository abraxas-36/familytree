import { useState } from 'react';
import type { People } from '@/types/family';
import { type NameKind, namesIn } from '@/utils/family';
import { t, type Text } from '@/utils/language';

export interface NameFilter { kind: NameKind; name: string }

const VIEWS: [NameKind | null, Text][] = [[null, 'Everyone'], ['last', 'Last name'], ['maiden', 'Maiden name']];

/** Shows everyone, or only the people who share a last name or a maiden name. Closed, it shows only the current choice. */
export default function NameTabs({ people, filter, onChange }: { people: People; filter: NameFilter | null; onChange: (filter: NameFilter | null) => void }) {
  const [open, setOpen] = useState(false);
  const current = filter?.kind ?? null;
  const names = filter ? namesIn(people, filter.kind) : [];
  const choose = (kind: NameKind | null) => {
    setOpen(false);
    onChange(kind && { kind, name: '' });
  };
  return (
    <nav className="name-tabs" aria-label={t('Filter by name')}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button className="current" aria-expanded={open} onClick={() => setOpen(!open)}>{t(VIEWS.find(([kind]) => kind === current)![1])}</button>
      {open && VIEWS.filter(([kind]) => kind !== current).map(([kind, title]) => <button key={title} onClick={() => choose(kind)}>{t(title)}</button>)}
      {!open && filter && names.map(name => (
        <button key={name} aria-pressed={filter.name === name} onClick={() => onChange({ ...filter, name })}>{name}</button>
      ))}
      {!open && filter && !names.length && <small>{t(filter.kind === 'last' ? 'No last names yet.' : 'No maiden names yet. Add one with Edit details.')}</small>}
    </nav>
  );
}
