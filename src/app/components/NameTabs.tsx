import { useLayoutEffect, useRef, useState } from 'react';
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
  const nav = useRef<HTMLElement>(null);
  const places = useRef(new Map<HTMLElement, number>());

  // Whatever stays slides to its new place, while the rest fades in and out.
  useLayoutEffect(() => {
    const before = places.current;
    const shown = [...nav.current!.children].filter(each => !each.matches('[inert]')) as HTMLElement[];
    places.current = new Map(shown.map(each => [each, each.offsetLeft]));
    if (!before.size || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const easing = 'cubic-bezier(.2, .8, .2, 1)';
    shown.forEach((each, i) => {
      const moved = (before.get(each) ?? 0) - each.offsetLeft;
      if (!before.has(each)) each.animate({ opacity: [0, 1], transform: ['translateX(-12px)', 'none'] }, { delay: 80 + i * 40, duration: 300, easing, fill: 'backwards' });
      else if (moved) each.animate({ transform: [`translateX(${moved}px)`, 'none'] }, { duration: 350, easing });
    });
    before.forEach((left, each) => {
      if (places.current.has(each)) return;
      each.inert = true;
      each.style.cssText = `position: absolute; left: ${left}px; margin: 0; z-index: -1; white-space: nowrap`;
      nav.current!.append(each);
      each.animate({ opacity: [1, 0] }, { duration: 150, fill: 'forwards' }).onfinish = () => each.remove();
    });
  });

  const views = [...VIEWS].sort(([a], [b]) => Number(b === current) - Number(a === current));
  return (
    <nav ref={nav} className="name-tabs" aria-label={t('Filter by name')}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      {views.slice(0, open ? undefined : 1).map(([kind, title]) => (kind === current
        ? <button key={title} className="current" aria-expanded={open} onClick={() => setOpen(!open)}>{t(title)}</button>
        : <button key={title} onClick={() => choose(kind)}>{t(title)}</button>))}
      {!open && filter && names.map(name => (
        <button key={name} aria-pressed={filter.name === name} onClick={() => onChange({ ...filter, name })}>{name}</button>
      ))}
      {!open && filter && !names.length && <small>{t(filter.kind === 'last' ? 'No last names yet.' : 'No maiden names yet. Add one with Edit details.')}</small>}
    </nav>
  );
}
