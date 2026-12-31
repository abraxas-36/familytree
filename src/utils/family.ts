import type { Changes, People, Person } from '@/types/family';

export const EMPTY_PERSON: Person = {
  name: '', birthName: '', born: '', died: '', birthplace: '', notes: '',
  parents: [], partners: [], former: [], files: [],
};

export const year = (date: string) => date.match(/\d{4}/)?.[0] ?? '';

export function lifespan({ born, died }: Person): string {
  const from = year(born);
  const to = year(died);
  if (from && to) return `${from}–${to}`;
  if (from) return `b. ${from}`;
  return to ? `d. ${to}` : '';
}

export const byBirth = (people: People) => (a: string, b: string) =>
  (Number(year(people[a].born)) || 9999) - (Number(year(people[b].born)) || 9999) || (a < b ? -1 : 1);

export const parentsOf = (people: People, id: string) =>
  people[id].parents.filter(parent => parent !== id && people[parent]);

export const childrenOf = (people: People, id: string) =>
  Object.keys(people).filter(child => parentsOf(people, child).includes(id)).sort(byBirth(people));

export const partnersOf = (people: People, id: string) =>
  Object.keys(people).filter(other =>
    other !== id && (people[id].partners.includes(other) || people[other].partners.includes(id)));

export const isFormer = (people: People, a: string, b: string) =>
  people[a].former.includes(b) || people[b].former.includes(a);

export function siblingsOf(people: People, id: string): string[] {
  const parents = parentsOf(people, id);
  return Object.keys(people)
    .filter(other => other !== id && parentsOf(people, other).some(parent => parents.includes(parent)))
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

export const ancestorsOf = (people: People, id: string) => reach(id, x => parentsOf(people, x));
export const descendantsOf = (people: People, id: string) => reach(id, x => childrenOf(people, x));

export const fileIdsOf = (person: Person) =>
  [person.portrait, ...person.files.flatMap(file => [file.id, file.thumb])].filter((id): id is string => !!id);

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
      const words = [p.name, p.birthName, p.born, p.died, p.birthplace, p.notes, ...p.files.map(f => f.title)];
      return words.join(' ').toLowerCase().includes(term);
    })
    .sort((a, b) => Number(inName(b)) - Number(inName(a)))
    .slice(0, 30);
}
