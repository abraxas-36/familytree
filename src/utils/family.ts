import type { Changes, ParentAs, People, Person } from '@/types/family';
import { t } from './language';

export const EMPTY_PERSON: Person = {
  name: '', birthName: '', born: '', died: '', birthplace: '', notes: '',
  parents: [], partners: [], former: [], files: [],
};

/** Only web addresses may become links: anything else, such as "javascript:", could run code. */
export function webAddress(text: string): URL | null {
  try {
    const url = new URL(text);
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/** Someone nobody has named yet, such as the parent two siblings share. */
const UNKNOWN = '?';
export const isUnknown = (person: Person) => person.name === UNKNOWN;
export const nameOf = (person: Person) => (isUnknown(person) ? t('Unknown') : person.name);

export const year = (date: string) => date.match(/\d{4}/)?.[0] ?? '';

/** 5/12/1932 and 05121932 become 05-12-1932. Anything else is left as it is. */
export function tidyDate(date: string): string {
  const [, month, , day, year] = date.trim().match(/^(\d\d?)([-/. ]?)(\d\d?)\2(\d{4})$/) ?? [];
  const tidy = year ? `${month.padStart(2, '0')}-${day.padStart(2, '0')}-${year}` : '';
  return isoDate(tidy) ? tidy : date.trim();
}

/** MM-DD-YYYY as YYYY-MM-DD, or '' when it is not a day that exists. */
export function isoDate(date: string): string {
  const [, month, day, year] = date.match(/^(\d\d)-(\d\d)-(\d{4})$/) ?? [];
  const iso = `${year}-${month}-${day}`;
  const time = new Date(`${iso}T00:00Z`);
  return !isNaN(+time) && time.toISOString().startsWith(iso) ? iso : '';
}

export function lifespan({ born, died }: Person): string {
  const from = year(born);
  const to = year(died);
  if (from && to) return `${from}–${to}`;
  if (from) return t('b. {0}', from);
  return to ? t('d. {0}', to) : '';
}

const lastWord = (name: string) => name.trim().split(/\s+/).slice(1).pop() ?? '';

/** People saved before the form had two name fields have only a full name, whose last word is the last name. */
export const lastNameOf = (person: Person) => person.lastName ?? (person.kind || person.sample ? '' : lastWord(person.name));
export const firstNameOf = (person: Person) => {
  if (isUnknown(person)) return '';
  const last = lastNameOf(person);
  return last ? person.name.slice(0, -last.length - 1) : person.name;
};
/** Shown in a circle until there is a photo. */
export const initialsOf = (person: Person) =>
  [person.name, lastNameOf(person)].map(name => [...name.trim()][0]?.toUpperCase() ?? '').join('');
/** The name at birth can be a full name or only the last name. */
export const maidenNameOf = (person: Person) => (person.sample ? '' : lastWord(person.birthName) || person.birthName.trim());

export type NameKind = 'last' | 'maiden';
const nameFor = (person: Person, kind: NameKind) => (kind === 'last' ? lastNameOf(person) : maidenNameOf(person));

export const namesIn = (people: People, kind: NameKind) =>
  [...new Set(Object.values(people).map(person => nameFor(person, kind)).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** Only the people with this name, and their pets. */
export const peopleNamed = (people: People, kind: NameKind, name: string): People =>
  Object.fromEntries(Object.entries(people).filter(([id, person]) => nameFor(people[ownerOf(people, id) ?? ''] ?? person, kind) === name));

export const byBirth = (people: People) => (a: string, b: string) =>
  (Number(year(people[a].born)) || 9999) - (Number(year(people[b].born)) || 9999) || (a < b ? -1 : 1);

export const parentsOf = (people: People, id: string) =>
  people[id].parents.filter(parent => parent !== id && people[parent]);

const belongingTo = (people: People, id: string, kind?: 'pet') =>
  Object.keys(people).filter(other => people[other].kind === kind && parentsOf(people, other).includes(id)).sort(byBirth(people));

export const childrenOf = (people: People, id: string) => belongingTo(people, id);

/** What the other parent of someone's children leaves for them: a child has one mother and one father. */
export const parentAsLeft = (people: People, children: string[], id?: string): ParentAs | undefined => {
  const taken = children.flatMap(child => parentsOf(people, child)).filter(other => other !== id).map(other => people[other].parentAs).find(Boolean);
  return taken && (taken === 'mother' ? 'father' : 'mother');
};

export const parentAsOf = (people: People, id: string) => people[id].parentAs ?? parentAsLeft(people, childrenOf(people, id), id);

export const petsOf = (people: People, id: string) => belongingTo(people, id, 'pet');

/** The person a pet is drawn beside: the first of its owners. */
export const ownerOf = (people: People, id: string): string | undefined => (people[id].kind ? parentsOf(people, id)[0] : undefined);

export const homePetsOf = (people: People, id: string) => petsOf(people, id).filter(pet => ownerOf(people, pet) === id);

export const partnersOf = (people: People, id: string) =>
  Object.keys(people).filter(other =>
    other !== id && (people[id].partners.includes(other) || people[other].partners.includes(id)));

export const isFormer = (people: People, a: string, b: string) =>
  people[a].former.includes(b) || people[b].former.includes(a);

export function siblingsOf(people: People, id: string): string[] {
  const parents = parentsOf(people, id);
  return Object.keys(people)
    .filter(other => other !== id && !people[other].kind && parentsOf(people, other).some(parent => parents.includes(parent)))
    .sort(byBirth(people));
}

function reach(start: string, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length) {
    for (const id of next(queue.pop()!)) {
      if (!seen.has(id)) {
        seen.add(id);
        queue.push(id);
      }
    }
  }
  return seen;
}

export const descendantsOf = (people: People, id: string) => reach(id, x => childrenOf(people, x));

export const fileIdsOf = (person: Person) =>
  [person.portrait, ...person.files.flatMap(file => [file.id, file.thumb])].filter((id): id is string => !!id);

const currentPartnersOf = (people: People, id: string) => partnersOf(people, id).filter(other => !isFormer(people, id, other));

/** A parent's partner who is not a parent. Step relatives are worked out, never stored. */
export function stepParentsOf(people: People, id: string): string[] {
  const parents = parentsOf(people, id);
  return [...new Set(parents.flatMap(parent => currentPartnersOf(people, parent)))].filter(other => !parents.includes(other));
}

/** Everyone directly connected to a person, and what each of them is to that person. */
export function relationsOf(people: People, id: string): Map<string, string> {
  const relations = new Map<string, string>();
  const add = (role: string, ids: string[]) => ids.forEach(other => {
    if (other !== id && !relations.has(other)) relations.set(other, role);
  });
  const parents = parentsOf(people, id);
  if (people[id].kind) {
    add('Owner', parents);
    return relations;
  }
  const isHalf = (other: string) => {
    const theirs = parentsOf(people, other);
    return parents.length === 2 && theirs.length === 2 && !theirs.every(parent => parents.includes(parent));
  };
  const siblings = siblingsOf(people, id);
  const stepParents = stepParentsOf(people, id);
  const partners = currentPartnersOf(people, id);
  add('Parent', parents);
  add('Step-parent', stepParents);
  add('Partner', partners);
  add('Former partner', partnersOf(people, id));
  add('Sibling', siblings.filter(other => !isHalf(other)));
  add('Half-sibling', siblings);
  add('Child', childrenOf(people, id));
  add('Pet', petsOf(people, id));
  add('Step-sibling', stepParents.flatMap(other => childrenOf(people, other)));
  add('Stepchild', partners.flatMap(other => childrenOf(people, other)));
  return relations;
}

/** Everyone reached step by step, with the fewest steps to each. */
function stepsFrom(start: string, next: (id: string) => string[]): Map<string, number> {
  const steps = new Map([[start, 0]]);
  for (const [at, count] of steps) next(at).forEach(other => { if (!steps.has(other)) steps.set(other, count + 1); });
  return steps;
}

/** The generations between someone and each direct ancestor (below 0) and descendant (above 0). */
export const bloodlineOf = (people: People, id: string) => new Map([
  ...[...stepsFrom(id, x => parentsOf(people, x))].map(([other, steps]) => [other, -steps] as const),
  ...stepsFrom(id, x => childrenOf(people, x)),
]);

/** Someone's whole family line: everyone in relationsOf(), all their ancestors, everyone descended from those, and their pets. */
export function kinOf(people: People, id: string): Map<string, string> {
  const kin = relationsOf(people, id);
  if (people[id].kind) return kin;
  const great = (count: number) => 'Great-'.repeat(Math.max(0, count));
  const label = (up: number, down: number) => {
    const word = !down ? 'grandparent' : !up ? 'grandchild' : down === 1 ? 'aunt or uncle' : up === 1 ? 'niece or nephew' : 'cousin';
    const role = great(word === 'cousin' ? 0 : up + down - (up && down ? 3 : 2)) + word;
    return role[0].toUpperCase() + role.slice(1).toLowerCase();
  };
  for (const [ancestor, up] of stepsFrom(id, x => parentsOf(people, x))) {
    for (const [other, down] of stepsFrom(ancestor, x => childrenOf(people, x))) {
      if (other !== id && !kin.has(other)) kin.set(other, label(up, down));
    }
  }
  [...kin.keys()].flatMap(other => petsOf(people, other)).forEach(pet => { if (!kin.has(pet)) kin.set(pet, 'Family pet'); });
  return kin;
}

/** Saves one person. Links to partners are rewritten so that only this person's side holds them. */
export function savePerson(people: People, id: string, person: Person, childId?: string): Changes {
  const changes: Changes = { [id]: { ...person, sample: false } };
  for (const other of people[id] ? partnersOf(people, id) : []) {
    changes[other] = unlink(people[other], id, ['partners', 'former']);
  }
  if (childId) {
    // Brothers and sisters with the same parents get the new one too, or they would become half-siblings.
    const parents = parentsOf(people, childId);
    const same = siblingsOf(people, childId).filter(other => other !== id && String(parentsOf(people, other).sort()) === String([...parents].sort()));
    for (const child of [childId, ...same]) {
      changes[child] = { ...people[child], parents: [...new Set([...parents, id])].slice(0, 2) };
    }
  }
  return changes;
}

/** Unnamed people who have to come along, because someone new is related through them: siblings through a parent, step-siblings through a step-parent. */
export interface Between { child: string; parent?: string; stepParent?: string }

export function addBetween(people: People, { child, parent, stepParent }: Between): Changes {
  const changes: Changes = {};
  const parents = [...parentsOf(people, child), ...(parent ? [parent] : [])].slice(0, 2);
  if (parent) {
    changes[parent] = { ...EMPTY_PERSON, name: UNKNOWN };
    changes[child] = { ...people[child], parents };
  }
  if (stepParent) changes[stepParent] = { ...EMPTY_PERSON, name: UNKNOWN, partners: [parents[0]] };
  return changes;
}

export const unknownIn = (people: People, ids: string[]) => ids.find(id => isUnknown(people[id]));

export function deletePeople(people: People, ids: string[]): Changes {
  const changes: Changes = {};
  for (const [id, person] of Object.entries(people)) {
    if (ids.includes(id)) {
      changes[id] = null;
      continue;
    }
    const kept = ids.reduce((p, gone) => unlink(p, gone, ['parents', 'partners', 'former']), person);
    if (kept !== person) changes[id] = kept;
  }
  return changes;
}

function unlink(person: Person, id: string, fields: ('parents' | 'partners' | 'former')[]): Person {
  if (!fields.some(field => person[field].includes(id))) return person;
  const next = { ...person };
  for (const field of fields) next[field] = person[field].filter(x => x !== id);
  return next;
}

export function applyChanges(people: People, changes: Changes): People {
  const next = { ...people };
  for (const [id, person] of Object.entries(changes)) {
    if (person) next[id] = person;
    else delete next[id];
  }
  return next;
}

export function searchPeople(people: People, text: string): string[] {
  const term = text.trim().toLowerCase();
  if (!term) return [];
  const inName = (id: string) => people[id].name.toLowerCase().includes(term);
  return Object.keys(people)
    .filter(id => {
      const p = people[id];
      const words = [p.name, p.birthName, p.born, p.died, p.birthplace, p.notes, ...p.files.map(f => f.title), ...(p.links ?? []).flatMap(l => [l.title, l.note, l.url])];
      return words.join(' ').toLowerCase().includes(term);
    })
    .sort((a, b) => Number(inName(b)) - Number(inName(a)))
    .slice(0, 30);
}
