import { useState } from 'react';
import type { People } from '@/types/family';
import { lifespan, nameOf, searchPeople } from '@/utils/family';
import { t } from '@/utils/language';

export default function SearchBox({ people, onSelect }: { people: People; onSelect: (id: string) => void }) {
  const [text, setText] = useState('');
  const found = searchPeople(people, text);
  const choose = (id: string) => {
    setText('');
    onSelect(id);
  };
  return (
    <form className="search" role="search" onSubmit={event => { event.preventDefault(); if (found[0]) choose(found[0]); }}
      onKeyDown={event => { if (event.key === 'Escape') setText(''); }}>
      <input type="search" placeholder={t('Find someone')} aria-label={t('Find someone')} autoComplete="off" value={text}
        onChange={event => setText(event.target.value)} />
      {text.trim() && (
        <div className="results">
          {found.map(id => (
            <button type="button" key={id} onClick={() => choose(id)}>
              {nameOf(people[id])}<small>{lifespan(people[id])}</small>
            </button>
          ))}
          {!found.length && <p>{t('No one matches that.')}</p>}
        </div>
      )}
    </form>
  );
}
