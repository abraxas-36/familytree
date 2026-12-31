import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { People, Person, Tree } from '../src/types/family';
import { applyChanges, deletePeople, EMPTY_PERSON, partnersOf, savePerson, searchPeople, siblingsOf } from '../src/utils/family';
import { layoutTree } from '../src/utils/layout';

const sample: Tree = JSON.parse(readFileSync('config/sample-family.json', 'utf8'));
const person = (part: Partial<Person>): Person => ({ ...EMPTY_PERSON, name: 'x', ...part });

function assertNoOverlap(people: People) {
  const spots = [...layoutTree(people).names.values()];
  assert.equal(spots.length, Object.keys(people).length);
  spots.forEach((a, i) => spots.slice(i + 1).forEach(b =>
    assert.ok(a.x !== b.x || Math.abs(a.y - b.y) >= 43.9, 'people overlap')));
}

test('sample family: nobody overlaps, partners share a column, children come after parents', () => {
  const { people } = sample;
  assertNoOverlap(people);
  const { names } = layoutTree(people);
  for (const id of Object.keys(people)) {
    partnersOf(people, id).forEach(other => assert.equal(names.get(other)!.x, names.get(id)!.x));
    people[id].parents.forEach(parent => assert.ok(names.get(parent)!.x < names.get(id)!.x));
  }
});

test('layout copes with empty trees, remarriage, cousins who marry, and loops in bad data', () => {
  assertNoOverlap({});
  assertNoOverlap({ a: person({ partners: ['b', 'c', 'd'], former: ['b'] }), b: person({}), c: person({}), d: person({}), k: person({ parents: ['a', 'b'] }) });
  assertNoOverlap({
    g: person({}), a: person({ parents: ['g'] }), b: person({ parents: ['g'] }),
    c: person({ parents: ['a'], partners: ['b'] }), k: person({ parents: ['c', 'b'] }),
  });
  assertNoOverlap({ a: person({ parents: ['b'] }), b: person({ parents: ['a'] }), c: person({ parents: ['gone'] }) });
});

test('what leaves a line adds up to the line, also where two families join', () => {
  const people = {
    a: person({}), b: person({}), c: person({ parents: ['a'], partners: ['d'] }), d: person({ parents: ['b'] }),
    k: person({ parents: ['c', 'd'] }), l: person({ parents: ['c', 'd'] }),
  };
  const [a, b, couple] = layoutTree(people).lines.filter(line => /h\d+$|A/.test(line.path)).map(line => line.width);
  assert.equal(a + b, couple);
});

test('unlinking a partner clears both sides', () => {
  const people = { a: person({ partners: ['b'] }), b: person({ partners: ['a'], former: ['a'] }) };
  const next = applyChanges(people, savePerson(people, 'b', person({})));
  assert.deepEqual(partnersOf(next, 'a'), []);
  assert.deepEqual(partnersOf(next, 'b'), []);
});

test('deleting someone removes every link to them', () => {
  const next = applyChanges(sample.people, deletePeople(sample.people, ['father']));
  assert.ok(!JSON.stringify(next).includes('"father"'));
  assert.deepEqual(siblingsOf(next, 'mother'), ['aunt']);
});

test('a new parent is attached to the child', () => {
  const people = { c: person({ parents: ['p'] }), p: person({}) };
  const next = applyChanges(people, savePerson(people, 'q', person({ partners: ['p'] }), 'c'));
  assert.deepEqual(next.c.parents, ['p', 'q']);
});

test('search finds names first', () => {
  const people = { a: person({ name: 'Bo', notes: 'met Ann' }), b: person({ name: 'Ann' }) };
  assert.deepEqual(searchPeople(people, 'ann'), ['b', 'a']);
});
