import type { Changes, FileKind, People, Person } from '@/types/family';
import { applyChanges, EMPTY_PERSON, isFormer, nameOf, parentsOf, partnersOf } from './family';
import { t, type Text } from './language';

export interface Description { who: string; lines: string[]; files: { id: string; label: string }[] }

const TEXT_FIELDS: [keyof Person, Text][] = [
  ['name', 'Name'], ['birthName', 'Maiden name'], ['born', 'Born'], ['died', 'Died'], ['birthplace', 'Birthplace'], ['notes', 'Story'],
];
const ADD_FILE: Record<FileKind, Text> = { photo: 'Add photo: {0}', document: 'Add document: {0}', certificate: 'Add certificate: {0}' };

/** Says what the changes would do, for the owner to read before deciding. */
export function describeChanges(people: People, changes: Changes): Description[] {
  const after = applyChanges(people, changes);
  const named = (id: string) => nameOf(after[id] ?? people[id]);
  return Object.entries(changes).flatMap(([id, person]) => {
    const old = people[id];
    if (!person) return [{ who: nameOf(old), lines: [t('Remove from the tree, with all their files')], files: [] }];
    const lines = old ? [] : [t(person.kind ? 'Add this pet to the tree' : 'Add this person to the tree')];
    const before = old ?? EMPTY_PERSON;
    for (const [field, title] of TEXT_FIELDS) {
      const [from, to] = field === 'name' ? [nameOf(before), nameOf(person)] : [before[field] as string, person[field] as string];
      if (from !== to && (old || field !== 'name')) lines.push(`${t(title)}: ${from ? `${from} → ${to || t('blank')}` : to}`);
    }
    if (before.parentAs !== person.parentAs) lines.push(`${t('Mother or father')}: ${person.parentAs ? t(person.parentAs === 'mother' ? 'Mother' : 'Father') : t('blank')}`);
    const compare = (title: Text, from: string[], to: string[]) => {
      to.filter(x => !from.includes(x)).forEach(x => lines.push(t('{0}: add {1}', t(title), x)));
      from.filter(x => !to.includes(x)).forEach(x => lines.push(t('{0}: remove {1}', t(title), x)));
    };
    const partners = (from: People) => (from[id] ? partnersOf(from, id).map(x => named(x) + (isFormer(from, id, x) ? ` (${t('Former')})` : '')) : []);
    const links = (of: Person) => (of.links ?? []).map(link => [link.title, link.note, link.url].filter(Boolean).join(' '));
    compare(person.kind ? 'Owner' : 'Parent', old ? parentsOf(people, id).map(named) : [], parentsOf(after, id).map(named));
    compare('Partner', partners(people), partners(after));
    compare('Website', links(before), links(person));
    const files: Description['files'] = [];
    for (const file of person.files) {
      const same = before.files.find(other => other.id === file.id);
      if (!same) files.push({ id: file.id, label: t(ADD_FILE[file.kind], file.title || t('Untitled')) });
      else if (same.title !== file.title || same.date !== file.date) lines.push(t('Rename {0} to {1}', `${same.title} ${same.date}`.trim(), `${file.title} ${file.date}`.trim()));
    }
    before.files.filter(file => !person.files.some(other => other.id === file.id)).forEach(file => lines.push(t('Delete {0}', file.title || t('Untitled'))));
    if (person.portrait && before.portrait !== person.portrait) files.push({ id: person.portrait, label: t('New portrait') });
    if (before.portrait && !person.portrait) lines.push(t('Remove the portrait'));
    return lines.length || files.length ? [{ who: nameOf(person), lines, files }] : [];
  });
}
