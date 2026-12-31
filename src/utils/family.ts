import type { Changes, People, Person } from '@/types/family';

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

export const year = (date: string) => date.match(/\d{4}/)?.[0] ?? '';

export function lifespan({ born, died }: Person): string {
  const from = year(born);
  const to = year(died);
  if (from && to) return `${from}–${to}`;
  if (from) return `b. ${from}`;
  return to ? `d. ${to}` : '';
}

export const initialOf = (person: Person) => [...person.name.trim()][0]?.toUpperCase() ?? '';

export const byBirth = (people: People) => (a: string, b: string) =>
  (Number(year(people[a].born)) || 9999) - (Number(year(people[b].born)) || 9999) || (a < b ? -1 : 1);

export const parentsOf = (people: People, id: string) =>
  people[id].parents.filter(parent => parent !== id && people[parent]);

const belongingTo = (people: People, id: string, kind?: 'pet') =>
  Object.keys(people).filter(other => people[other].kind === kind && parentsOf(people, other).includes(id)).sort(byBirth(people));

export const childrenOf = (people: People, id: string) => belongingTo(people, id);

export const petsOf = (people: People, id: string) => belongingTo(people, id, 'pet');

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

/** Saves one person. Links to partners are rewritten so that only this person's side holds them. */
export function savePerson(people: People, id: string, person: Person, childId?: string): Changes {
  const changes: Changes = { [id]: { ...person, sample: false } };
  for (const other of people[id] ? partnersOf(people, id) : []) {
    changes[other] = unlink(people[other], id, ['partners', 'former']);
  }
  if (childId) {
    const child = people[childId];
    changes[childId] = { ...child, parents: [...parentsOf(people, childId), id].slice(0, 2) };
  }
  return changes;
}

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
