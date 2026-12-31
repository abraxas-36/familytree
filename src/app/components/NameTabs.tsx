import type { People } from '@/types/family';
import { type NameKind, namesIn } from '@/utils/family';

export interface NameFilter { kind: NameKind; name: string }

const KINDS: [NameKind, string][] = [['last', 'Last name'], ['maiden', 'Maiden name']];

/** Shows everyone, or only the people who share a last name or a maiden name. */
export default function NameTabs({ people, filter, onChange }: { people: People; filter: NameFilter | null; onChange: (filter: NameFilter | null) => void }) {
  const names = filter ? namesIn(people, filter.kind) : [];
  return (
    <nav className="name-tabs" aria-label="Filter by name">
      <button aria-pressed={!filter} onClick={() => onChange(null)}>Everyone</button>
      {KINDS.map(([kind, title]) => (
        <button key={kind} aria-pressed={filter?.kind === kind} onClick={() => onChange({ kind, name: '' })}>{title}</button>
      ))}
      {filter && (
        <span className="names-found">
          {names.map(name => <button key={name} aria-pressed={filter.name === name} onClick={() => onChange({ ...filter, name })}>{name}</button>)}
          {!names.length && <small>{filter.kind === 'last' ? 'No last names yet.' : 'No maiden names yet. Add one with Edit details.'}</small>}
        </span>
      )}
    </nav>
  );
}
