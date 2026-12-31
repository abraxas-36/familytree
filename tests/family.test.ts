import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { People, Person, Tree } from '../src/types/family';
import { applyChanges, deletePeople, EMPTY_PERSON, partnersOf, relationsOf, savePerson, webAddress, searchPeople, siblingsOf } from '../src/utils/family';
import { keepCouplesTogether, litLinks, placeTogether, RADIUS, toGraph } from '../src/utils/graph';

const sample: Tree = JSON.parse(readFileSync('config/sample-family.json', 'utf8'));
const person = (part: Partial<Person>): Person => ({ ...EMPTY_PERSON, name: 'x', ...part });

const connected = (people: People) => {
  const { persons, links } = toGraph(people);
  const ids = Object.keys(persons);
  const seen = new Set(ids.slice(0, 1));
  for (const id of seen) links.filter(link => link.includes(id)).flat().forEach(other => seen.add(other));
  return ids.every(id => seen.has(id));
};

test('everyone reaches the library as one connected graph, because it only draws what it can reach', () => {
  assert.ok(connected(sample.people));
  assert.ok(connected(applyChanges(sample.people, deletePeople(sample.people, ['father', 'mother']))));
  assert.ok(connected({ a: person({}), b: person({}) }));
  assert.ok(connected({ a: person({}) }));
});

test('a couple without children, and children of two marriages, each get their own union', () => {
  const { unions, links } = toGraph({
    a: person({ partners: ['b', 'c'], former: ['b'] }), b: person({}), c: person({}), k: person({ parents: ['b', 'a'] }),
  });
  assert.deepEqual(Object.keys(unions).sort(), ['u:a+b', 'u:a+c']);
  assert.deepEqual([unions['u:a+b'].join, unions['u:a+c'].join], ['former', 'step']);
  assert.deepEqual(links.filter(([from]) => from.startsWith('u:')), [['u:a+b', 'k']]);
});

test('step relatives come from a parent’s partner', () => {
  const { people } = sample;
  const relations = relationsOf(people, 'mother');
  assert.equal(relations.get('mothers-step-parent'), 'Step-parent');
  assert.equal(relations.get('mothers-step-sibling'), 'Step-sibling');
  assert.equal(relations.get('aunt'), 'Sibling');
  assert.equal(relationsOf(people, 'mothers-father').get('mothers-step-sibling'), 'Stepchild');
  assert.ok(litLinks(people, 'mother')('u:mothers-step-parent', 'mothers-step-sibling'));
  assert.ok(!litLinks(people, 'mother')('u:fathers-father+fathers-mother', 'father'));
  const divorced = { ...people, 'mothers-father': { ...people['mothers-father'], former: ['mothers-step-parent'] } };
  assert.equal(relationsOf(divorced, 'mother').get('mothers-step-parent'), undefined);
});

test('partners stand side by side and no lines cross', () => {
  type Layers = Parameters<typeof keepCouplesTogether>[0];
  interface Spot { id: string; x: number; data: object; up: Spot[]; down: Spot[]; parents(): Spot[]; children(): Spot[] }
  const { links, unions } = toGraph(sample.people);
  const spots = new Map<string, Spot>();
  const spotOf = (id: string) => {
    if (!spots.has(id)) spots.set(id, {
      id, x: 0, data: { role: 'node', node: { data: { isPerson: !id.startsWith('u:'), data: unions[id] ?? {} } } }, up: [], down: [], parents() { return this.up; }, children() { return this.down; } });
    return spots.get(id)!;
  };
  links.forEach(([from, to]) => {
    spotOf(from).down.push(spotOf(to));
    spotOf(to).up.push(spotOf(from));
  });
  const generations = [['fathers-mother', 'mothers-mother', 'fathers-father', 'mothers-step-parent', 'mothers-father'],
    ['mothers-step-sibling', 'mother', 'uncle', 'aunt', 'father', 'uncles-wife'], ['you', 'cousin']];
  const layers = generations.flatMap(ids => {
    const people = ids.map(spotOf);
    return [people, [...new Set(people.flatMap(spot => spot.down))]];
  }).filter(layer => layer.length);
  keepCouplesTogether(layers as unknown as Layers);
  for (const layer of layers) {
    const lines = layer.flatMap((spot, i) => spot.down.map(child => [i, layers[layers.indexOf(layer) + 1].indexOf(child)]));
    assert.ok(!lines.some(([a, b]) => lines.some(([c, d]) => a < c && b > d)));
  }
  for (const [union, spot] of spots) {
    if (spot.up.length !== 2 || !union.startsWith('u:')) continue;
    const layer = layers.find(each => each.includes(spot.up[0]))!;
    assert.equal(Math.abs(layer.indexOf(spot.up[0]) - layer.indexOf(spot.up[1])), 1);
  }

  placeTogether(layers as unknown as Layers, () => 0);
  const between = (a: string, b: string) => Math.round(Math.abs(spotOf(a).x - spotOf(b).x));
  assert.equal(between('father', 'mother'), RADIUS * 2 + 2);
  assert.ok(between('mothers-father', 'mothers-step-parent') > RADIUS * 2 + 20);
  for (const layer of layers.filter(each => !each[0].id.startsWith('u:'))) {
    layer.slice(1).forEach((spot, i) => assert.ok(spot.x - layer[i].x > RADIUS * 2));
  }
});

test('pets belong to their owners without becoming children or siblings', () => {
  const people = { ...sample.people, rex: person({ kind: 'pet', parents: ['mother', 'father'] }) };
  assert.equal(relationsOf(people, 'mother').get('rex'), 'Pet');
  assert.equal(relationsOf(people, 'you').get('rex'), undefined);
  assert.deepEqual([...relationsOf(people, 'rex').values()], ['Owner', 'Owner']);
  assert.ok(connected(people));
});

test('only web addresses become links', () => {
  assert.equal(webAddress('https://example.com/a')?.hostname, 'example.com');
  assert.equal(webAddress('javascript:alert(1)'), null);
  assert.equal(webAddress('example.com'), null);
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
