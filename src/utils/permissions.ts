import { isDeepStrictEqual } from 'node:util';
import type { Changes, People, Person } from '@/types/family';
import {
  applyChanges, childrenOf, descendantsOf, EMPTY_PERSON, fileIdsOf, firstNameOf, isFormer, maidenNameOf, parentsOf, partnersOf, petsOf, relationsOf, webAddress,
} from './family';
import { FILE_TYPES } from './files';

/** Generations up to a shared ancestor, then down: 1 up and 1 down is a sibling, 3 and 3 a second cousin. */
const CLOSE_STEPS = [[0, 1], [0, 2], [0, 3], [1, 0], [2, 0], [3, 0], [1, 1], [2, 1], [1, 2], [2, 2], [3, 1], [3, 2], [3, 3]];
const CLOSE_ROLES = ['Partner', 'Step-parent', 'Step-sibling', 'Stepchild'];

/** Everyone this person may add to without approval, themselves included. */
export function closeTo(people: People, me: string | undefined): Set<string> {
  if (!me || !people[me]) return new Set();
  const climb = (from: string[], steps: number, next: (people: People, id: string) => string[]) => {
    let at = from;
    for (let i = 0; i < steps; i++) at = [...new Set(at.flatMap(id => next(people, id)))];
    return at;
  };
  const close = new Set([me]);
  for (const [up, down] of CLOSE_STEPS) climb(climb([me], up, parentsOf), down, childrenOf).forEach(id => close.add(id));
  for (const [id, role] of relationsOf(people, me)) if (CLOSE_ROLES.includes(role)) close.add(id);
  // An aunt's husband is an uncle too, and so is a great-aunt's.
  for (const aunt of [2, 3].flatMap(up => climb(climb([me], up, parentsOf), 1, childrenOf))) {
    partnersOf(people, aunt).filter(id => !isFormer(people, aunt, id)).forEach(id => close.add(id));
  }
  [...close].flatMap(id => petsOf(people, id)).forEach(id => close.add(id));
  return close;
}

const idsOf = (person: Person) => person.files.map(file => file.id);
const includesAll = (all: string[], some: string[]) => some.every(id => all.includes(id));
const withoutPartners = (person: Person) => ({ ...person, partners: [], former: [] });

/** Whether a family member may make these changes directly. Everything else waits for the owner. */
export function mayApply(people: People, me: string | undefined, changes: Changes): boolean {
  const close = closeTo(people, me);
  const after = applyChanges(people, changes);
  const linkable = (id: string) => close.has(id) || !people[id];

  const allowed = Object.entries(changes).every(([id, person]) => {
    if (!person) return false;
    const partners = partnersOf(after, id);
    if (!people[id]) {
      const relatives = [...parentsOf(after, id), ...partners, ...childrenOf(after, id), ...petsOf(after, id)];
      return relatives.every(linkable) && relatives.some(other => close.has(other));
    }
    const old = partnersOf(people, id);
    const partnersFine = includesAll(partners, old)
      && partners.every(other => (old.includes(other)
        ? isFormer(people, id, other) === isFormer(after, id, other) || close.has(id) || close.has(other)
        : linkable(other) && linkable(id) && (close.has(id) || close.has(other))));
    // Saving someone moves their partner links between the two records, so an untouched partner can be in here.
    if (isDeepStrictEqual(withoutPartners(people[id]), withoutPartners(person))) return partnersFine;
    const [parents, oldParents] = [parentsOf(after, id), parentsOf(people, id)];
    return partnersFine && close.has(id)
      && includesAll(parents, oldParents) && parents.every(other => oldParents.includes(other) || linkable(other))
      && (id === me || includesAll(idsOf(person), idsOf(people[id])));
  });
  // Nobody may bring distant relatives within their own reach by linking people together.
  return allowed && [...closeTo(after, me)].every(linkable);
}

const missingFrom = (list: unknown[], other: unknown[]) => list.filter(item => !other.some(x => isDeepStrictEqual(x, item)));

/** Repeats an edit, made to the people in `was`, on the people as they are now, so nobody undoes someone else's work. */
export function mergeChanges(people: People, was: People, changes: Changes): Changes {
  const merged: Changes = {};
  for (const [id, next] of Object.entries(changes)) {
    const base = was[id] as unknown as Record<string, unknown> | undefined;
    const now = people[id] as unknown as Record<string, unknown> | undefined;
    // Removed by someone else in the meantime, or never there.
    if (!now && (base || !next)) continue;
    if (!now || !next) {
      merged[id] = next;
      continue;
    }
    const theirs = next as unknown as Record<string, unknown>;
    const result = { ...now };
    for (const key of new Set([...Object.keys(base ?? {}), ...Object.keys(theirs)])) {
      const [from, to, current] = [base?.[key], theirs[key], now[key]];
      if (isDeepStrictEqual(from, to)) continue;
      if (to === undefined) delete result[key];
      else if (Array.isArray(to) && Array.isArray(current) && !isDeepStrictEqual(from, current)) {
        const old = Array.isArray(from) ? from : [];
        const kept = missingFrom(current, missingFrom(old, to));
        result[key] = [...kept, ...missingFrom(missingFrom(to, old), kept)];
      } else result[key] = to;
    }
    merged[id] = result as unknown as Person;
  }
  return merged;
}

const ID = /^[\w-]{1,64}$/;
const FILE_ID = /^[0-9a-f-]{36}\.[a-z]+$/;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown) => typeof value === 'string' && value.length <= 20000;
const isId = (value: unknown) => typeof value === 'string' && ID.test(value) && value !== '__proto__';
const isFileId = (value: unknown) => typeof value === 'string' && FILE_ID.test(value);
const listOf = (check: (value: unknown) => boolean) => (value: unknown) => Array.isArray(value) && value.length <= 5000 && value.every(check);
const optional = (check: (value: unknown) => boolean) => (value: unknown) => value === undefined || check(value);
type Shape = Record<string, (value: unknown) => boolean>;
const fits = (shape: Shape) => (value: unknown) =>
  isObject(value) && Object.keys(value).every(key => Object.hasOwn(shape, key)) && Object.keys(shape).every(key => shape[key](value[key]));

const isFile = fits({
  id: isFileId, thumb: optional(isFileId), kind: value => ['photo', 'document', 'certificate'].includes(value as string),
  type: value => Object.values(FILE_TYPES).includes(value as string), size: Number.isFinite, title: isText, date: isText,
} as Shape);
const isLink = fits({ title: isText, note: isText, url: value => isText(value) && !!webAddress(value as string) });
const isPerson = fits({
  kind: optional(value => value === 'pet'), name: value => isText(value) && !!(value as string).trim(), lastName: optional(isText),
  birthName: isText, born: isText, died: isText, birthplace: isText, notes: isText,
  parents: value => listOf(isId)(value) && (value as string[]).length <= 2, partners: listOf(isId), former: listOf(isId),
  portrait: optional(isFileId), portraitOf: optional(isFileId), files: listOf(isFile), links: optional(listOf(isLink)),
  sample: optional(value => typeof value === 'boolean'),
});

export const isChanges = (value: unknown): value is Changes =>
  isObject(value) && Object.entries(value).every(([id, person]) => isId(id) && (person === null || isPerson(person)));

/** Two edits can each be fine and still not fit together: three parents, or someone who is their own ancestor. */
export function makesSense(people: People, changes: Changes): boolean {
  const after = applyChanges(people, changes);
  return Object.entries(changes).every(([id, person]) => !person || (person.parents.length <= 2 && !descendantsOf(after, id).has(id)));
}

const plain = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');

/** The people a new account may belong to, by full name, or by first and maiden name. */
export function matchName(people: People, name: string): string[] {
  const namesOf = (person: Person) => {
    const first = firstNameOf(person);
    return [person.name, person.birthName, `${first} ${maidenNameOf(person)}`, person.name.replace(/\s.*\s/, ' ')].map(plain);
  };
  return Object.keys(people).filter(id => !people[id].kind && namesOf(people[id]).includes(plain(name)));
}

export interface Description { who: string; lines: string[]; files: { id: string; label: string }[] }

const TEXT_FIELDS = {
  name: 'Name', birthName: 'Maiden name', born: 'Born', died: 'Died', birthplace: 'Birthplace', notes: 'Story',
} as const;

/** Says what the changes would do, for the owner to read before deciding. */
export function describeChanges(people: People, changes: Changes): Description[] {
  const after = applyChanges(people, changes);
  const nameOf = (id: string) => (after[id] ?? people[id]).name;
  return Object.entries(changes).flatMap(([id, person]) => {
    const old = people[id];
    if (!person) return [{ who: old.name, lines: ['Remove from the tree, with all their files'], files: [] }];
    const lines = old ? [] : [`Add ${person.kind ? 'this pet' : 'this person'} to the tree`];
    const before = old ?? EMPTY_PERSON;
    for (const [field, title] of Object.entries(TEXT_FIELDS) as [keyof typeof TEXT_FIELDS, string][]) {
      if (before[field] === person[field] || (!old && field === 'name')) continue;
      lines.push(before[field] ? `${title}: ${before[field]} → ${person[field] || 'blank'}` : `${title}: ${person[field]}`);
    }
    const compare = (title: string, from: string[], to: string[]) => {
      to.filter(x => !from.includes(x)).forEach(x => lines.push(`${title}: add ${x}`));
      from.filter(x => !to.includes(x)).forEach(x => lines.push(`${title}: remove ${x}`));
    };
    const partners = (from: People) => (from[id] ? partnersOf(from, id).map(x => nameOf(x) + (isFormer(from, id, x) ? ' (former)' : '')) : []);
    compare(person.kind ? 'Owner' : 'Parent', old ? parentsOf(people, id).map(nameOf) : [], parentsOf(after, id).map(nameOf));
    compare('Partner', partners(people), partners(after));
    compare('Website', (before.links ?? []).map(link => `${link.title} ${link.note} ${link.url}`), (person.links ?? []).map(link => `${link.title} ${link.note} ${link.url}`));
    const files = person.files.filter(file => !idsOf(before).includes(file.id)).map(file => ({ id: file.id, label: `Add ${file.kind}: ${file.title || 'Untitled'}` }));
    before.files.filter(file => !idsOf(person).includes(file.id)).forEach(file => lines.push(`Delete ${file.kind}: ${file.title || 'Untitled'}`));
    person.files.forEach(file => {
      const same = before.files.find(other => other.id === file.id);
      if (same && !isDeepStrictEqual(same, file)) lines.push(`Rename ${file.kind}: ${same.title} ${same.date} → ${file.title} ${file.date}`);
    });
    if (person.portrait && before.portrait !== person.portrait) files.push({ id: person.portrait, label: 'New portrait' });
    if (before.portrait && !person.portrait) lines.push('Remove the portrait');
    return lines.length || files.length ? [{ who: person.name, lines, files }] : [];
  });
}

export const filesIn = (people: Changes) => Object.values(people).flatMap(person => (person ? fileIdsOf(person) : []));
