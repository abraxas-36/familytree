import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { People, Person, Tree } from '../src/types/family';
import { addBetween, applyChanges, deletePeople, EMPTY_PERSON, firstNameOf, initialsOf, isoDate, kinOf, lastNameOf, nameOf, namesIn, parentAsLeft, parentAsOf, peopleNamed, partnersOf, relationsOf, savePerson, webAddress, searchPeople, siblingsOf, tidyDate } from '../src/utils/family';
import { chooseLanguage, relation } from '../src/utils/language';
import { bloodLinks, keepCouplesTogether, litLinks, placeTogether, SPACE, toGraph } from '../src/utils/graph';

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
  const { links, unions, persons } = toGraph({ ...sample.people, father: { ...sample.people.father, parentAs: 'father' }, uncle: { ...sample.people.uncle, parentAs: 'father' } });
  const spots = new Map<string, Spot>();
  const spotOf = (id: string) => {
    if (!spots.has(id)) spots.set(id, {
      id, x: 0, data: { role: 'node', node: { data: { isPerson: !id.startsWith('u:'), data: unions[id] ?? persons[id] } } }, up: [], down: [], parents() { return this.up; }, children() { return this.down; } });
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
  assert.equal(between('father', 'mother'), SPACE);
  assert.ok(spotOf('mother').x < spotOf('father').x && spotOf('uncles-wife').x < spotOf('uncle').x, 'mothers stand on the left');
  assert.equal(between('mothers-father', 'mothers-step-parent'), SPACE);
  for (const layer of layers.filter(each => !each[0].id.startsWith('u:'))) {
    layer.slice(1).forEach((spot, i) => assert.ok(spot.x - layer[i].x >= SPACE - .01));
  }
});

test('pets belong to their owners without becoming children or siblings', () => {
  const people = { ...sample.people, rex: person({ kind: 'pet', parents: ['mother', 'father'] }) };
  assert.equal(relationsOf(people, 'mother').get('rex'), 'Pet');
  assert.equal(relationsOf(people, 'you').get('rex'), undefined);
  assert.deepEqual([...relationsOf(people, 'rex').values()], ['Owner', 'Owner']);
  assert.ok(connected(people));
  assert.ok(!toGraph(people).persons.rex);
  assert.deepEqual(toGraph(people).persons.mother.pets, ['rex']);
  assert.ok(toGraph(applyChanges(people, deletePeople(people, ['mother', 'father']))).persons.rex, 'a pet without owners keeps a place of its own');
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

test('the whole family line is lit: ancestors and their descendants, but not a partner’s parents', () => {
  const people = { ...sample.people, great: person({}), 'mothers-father': { ...sample.people['mothers-father'], parents: ['great'] } };
  const kin = kinOf(people, 'you');
  assert.equal(kin.get('mothers-father'), 'Grandparent');
  assert.equal(kin.get('great'), 'Great-grandparent');
  assert.equal(kin.get('aunt'), 'Aunt or uncle');
  assert.equal(kin.get('cousin'), 'Cousin');
  assert.equal(kinOf(people, 'great').get('you'), 'Great-grandchild');
  assert.equal(kinOf(people, 'aunt').get('you'), 'Niece or nephew');
  assert.equal(kinOf(people, 'mother').get('fathers-father'), undefined);
  assert.ok(litLinks(people, 'you')('great', 'u:great') && litLinks(people, 'you')('u:great', 'mothers-father'));
});

test('names split into first and last, and filter the tree without cutting anyone loose', () => {
  const people = {
    a: person({ name: 'Mary Ann Smith', birthName: 'Ada Berg' }), b: person({ name: 'Jan van Dyk', lastName: 'van Dyk', parents: ['a'] }),
    c: person({ name: 'Bo' }), d: person({ name: 'Al Smith', parents: ['b'] }), rex: person({ name: 'Rex Two', kind: 'pet', parents: ['d'] }),
  };
  assert.deepEqual([firstNameOf(people.a), lastNameOf(people.a)], ['Mary Ann', 'Smith']);
  assert.deepEqual([firstNameOf(people.b), lastNameOf(people.b)], ['Jan', 'van Dyk']);
  assert.deepEqual([firstNameOf(people.c), lastNameOf(people.c)], ['Bo', '']);
  assert.deepEqual([namesIn(people, 'last'), namesIn(people, 'maiden')], [['Smith', 'van Dyk'], ['Berg']]);
  assert.deepEqual([initialsOf(people.a), initialsOf(people.b), initialsOf(people.c)], ['MS', 'JV', 'B']);
  const smiths = peopleNamed(people, 'last', 'Smith');
  assert.deepEqual(Object.keys(smiths), ['a', 'd', 'rex']);
  assert.ok(connected(smiths));
});

test('typed dates settle on MM-DD-YYYY, and older free text is left alone', () => {
  assert.deepEqual(['5/12/1932', '05121932', ' 5-1-1932 '].map(tidyDate), ['05-12-1932', '05-12-1932', '05-01-1932']);
  for (const kept of ['', '1932', 'August 2025', '12 May 1932', '25/12/1932']) assert.equal(tidyDate(kept), kept);
  assert.equal(isoDate('02-29-2024'), '2024-02-29');
  assert.deepEqual(['02-29-2023', '13-01-2000', '1932', ''].map(isoDate), ['', '', '', '']);
});

test('a direct bloodline runs outward through ancestors and descendants only', () => {
  const linkOf = bloodLinks(sample.people, 'mother');
  const parents = toGraph(sample.people).links.find(([, to]) => to === 'mother')![0];
  const own = toGraph(sample.people).links.find(([, to]) => to === 'you')![0];
  assert.deepEqual(linkOf(parents, 'mother'), { order: 0, up: true });
  assert.deepEqual(linkOf('mothers-father', parents), { order: 1, up: true });
  assert.deepEqual(linkOf('mother', own), { order: 0, up: false });
  assert.deepEqual(linkOf(own, 'you'), { order: 1, up: false });
  assert.deepEqual([linkOf('father', own), linkOf(parents, 'aunt')], [null, null]);
});

test('relationships name a mother or father, in English and German', () => {
  const [mother, unknown] = ['mother' as const, undefined];
  const roles = (who?: 'mother') => ['Parent', 'Step-parent', 'Great-grandparent', 'Sibling'].map(role => relation(role, who));
  assert.deepEqual(roles(mother), ['Mother', 'Stepmother', 'Great-grandmother', 'Sibling']);
  assert.deepEqual(roles(unknown), ['Parent', 'Step-parent', 'Great-grandparent', 'Sibling']);
  chooseLanguage('de');
  assert.deepEqual(roles(mother), ['Mutter', 'Stiefmutter', 'Urgroßmutter', 'Geschwister']);
  assert.equal(relation('Great-great-grandchild', unknown), 'Ururenkelkind');
  assert.equal(relation('Great-aunt or uncle', unknown), 'Großtante oder Großonkel');
  assert.equal(relation('Great-great-niece or nephew', unknown), 'Urgroßnichte oder Urgroßneffe');
  chooseLanguage('en');
});

test('a child has one mother and one father', () => {
  const people = { a: person({ parentAs: 'father' }), b: person({}), c: person({ parents: ['a', 'b'] }), d: person({ partners: ['a'] }) };
  assert.equal(parentAsLeft(people, ['c']), 'mother');
  assert.deepEqual(['a', 'b', 'c', 'd'].map(id => parentAsOf(people, id)), ['father', 'mother', undefined, undefined]);
});

test('siblings and step-siblings can be added to someone without parents', () => {
  const alone = { a: person({}) };
  const add = (people: People, between: Parameters<typeof addBetween>[1], added: Partial<Person>) => {
    const changed = applyChanges(people, addBetween(people, between));
    return applyChanges(changed, savePerson(changed, 'new', person(added)));
  };
  const siblings = add(alone, { child: 'a', parent: 'p' }, { parents: ['p'] });
  assert.equal(relationsOf(siblings, 'a').get('new'), 'Sibling');
  assert.equal(nameOf(siblings.p), 'Unknown');
  const named = applyChanges(siblings, savePerson(siblings, 'p', { ...siblings.p, name: 'Ada' }));
  assert.deepEqual([siblingsOf(named, 'a'), nameOf(named.p)], [['new'], 'Ada']);
  assert.deepEqual(savePerson(named, 'q', person({ partners: ['p'] }), 'a').new?.parents, ['p', 'q']);
  assert.equal(relationsOf(add(alone, { child: 'a', parent: 'p', stepParent: 's' }, { parents: ['s'] }), 'a').get('new'), 'Step-sibling');
  assert.equal(relationsOf(add(alone, { child: 'a', parent: 'p' }, { partners: ['p'] }), 'a').get('new'), 'Step-parent');
});
