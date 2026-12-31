import type { Person } from '@/types/family';
import { firstNameOf, lastNameOf } from '@/utils/family';
import { t } from '@/utils/language';

const fullName = (first: string, last: string) => (last ? `${first} ${last}` : first);

/** The parts of a person that hold their name, without stray spaces. */
export function tidyName(person: Person): Partial<Person> {
  if (person.kind) return { name: person.name.trim() };
  const lastName = lastNameOf(person).trim();
  return { name: fullName(firstNameOf(person).trim(), lastName), lastName };
}

/** First and last name for people, one name for pets. */
export default function NameFields({ person, onChange }: { person: Person; onChange: (part: Partial<Person>) => void }) {
  const first = firstNameOf(person);
  const last = lastNameOf(person);
  const title = t(person.kind ? 'Name' : 'First name');
  return (
    <div className="names">
      <input className="name-field" aria-label={title} placeholder={title} value={person.kind ? person.name : first}
        maxLength={100} autoComplete="off" required pattern=".*\S.*" autoFocus
        onChange={event => onChange(person.kind ? { name: event.target.value } : { name: fullName(event.target.value, last), lastName: last })} />
      {!person.kind && <input className="name-field" aria-label={t('Last name')} placeholder={t('Last name')} value={last} maxLength={100} autoComplete="off"
        onChange={event => onChange({ name: fullName(first, event.target.value), lastName: event.target.value })} />}
    </div>
  );
}
