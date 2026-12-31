import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FamilyFile, People, Person } from '../src/types/family';
import { addBetween, applyChanges, type Between, deletePeople, EMPTY_PERSON, savePerson } from '../src/utils/family';
import { describeChanges } from '../src/utils/describe';
import { closeTo, isChanges, makesSense, matchName, mayApply, mergeChanges } from '../src/utils/permissions';

const person = (parents: string[] = [], part: Partial<Person> = {}): Person => ({ ...EMPTY_PERSON, name: 'x', parents, ...part });
const file = (id: string): FamilyFile => ({ id: `${id.repeat(36).slice(0, 36)}.jpg`, kind: 'photo', type: 'image/jpeg', size: 1, title: id, date: '' });

/** Four generations up from me and three down, with a cousin of each degree. */
const family: People = {
  gg4: person(), gg: person(['gg4']), g: person(['gg']), mum: person(['g'], { partners: ['stepdad'] }), dad: person(),
  me: person(['mum', 'dad'], { partners: ['wife'] }), sister: person(['mum', 'dad']), kid: person(['me', 'wife']),
  grandkid: person(['kid']), greatgrandkid: person(['grandkid']), gggkid: person(['greatgrandkid']),
  aunt: person(['g'], { partners: ['uncle', 'exUncle'], former: ['exUncle'] }), uncle: person(), exUncle: person(),
  cousin: person(['aunt']), cousinsKid: person(['cousin']), niece: person(['sister']), grandniece: person(['niece']),
  greatAunt: person(['gg'], { partners: ['greatUncle'] }), greatUncle: person(), mumsCousin: person(['greatAunt']), secondCousin: person(['mumsCousin'], { partners: ['theirWife'] }), theirWife: person(),
  far: person(['gg4']), farther: person(['far']), wife: person(['wifesMum']), wifesMum: person(),
  stepdad: person(), stepsister: person(['stepdad']), rex: person(['cousin'], { kind: 'pet' }), stranger: person(),
};
const close = ['me', 'wife', 'mum', 'dad', 'stepdad', 'sister', 'stepsister', 'g', 'gg', 'kid', 'grandkid', 'greatgrandkid',
  'aunt', 'uncle', 'cousin', 'secondCousin', 'niece', 'rex', 'greatAunt', 'greatUncle', 'mumsCousin'];
const may = (changes: Parameters<typeof mayApply>[2]) => mayApply(family, 'me', changes);

test('exactly the relatives Tyler listed can be added to without approval', () => {
  assert.deepEqual([...closeTo(family, 'me')].sort(), [...close].sort());
  assert.equal(closeTo(family, undefined).size, 0);
  assert.equal(closeTo(family, 'gone').size, 0);
});

test('adding to close relatives is direct, and to anyone else is not', () => {
  for (const id of Object.keys(family)) {
    assert.equal(may({ [id]: { ...family[id], files: [file('a')] } }), close.includes(id), id);
    assert.equal(may({ baby: person([id]) }), close.includes(id), `child of ${id}`);
  }
  assert.ok(may(savePerson(family, 'new', person([], { partners: ['g'] }), 'mum')), 'a second parent for mum');
  assert.ok(!may({ new: person() }), 'someone connected to nobody');
  assert.ok(!mayApply(family, undefined, { baby: person(['me']) }));
});

test('siblings and step relatives of close relatives can be added through unnamed parents', () => {
  const add = (between: Between, added: Partial<Person>) => {
    const unnamed = addBetween(family, between);
    return { ...unnamed, ...savePerson(applyChanges(family, unnamed), 'new', person([], { name: 'New', ...added })) };
  };
  assert.ok(may(add({ child: 'dad', parent: 'p' }, { parents: ['p'] })), 'sibling');
  assert.ok(may(add({ child: 'dad', parent: 'p' }, { partners: ['p'] })), 'step-parent');
  assert.ok(may(add({ child: 'dad', parent: 'p', stepParent: 's' }, { parents: ['s'] })), 'step-sibling');
  assert.ok(!may(add({ child: 'stranger', parent: 'p' }, { parents: ['p'] })));
  assert.ok(!may({ p: person(['me']), new: person(['p']) }), 'a named person in between is a distant relative of their own');
  assert.ok(!may({ p: person([], { name: '?' }), new: person(['p']) }), 'unnamed people who lead nowhere');
});

test('a new parent also reaches distant brothers and sisters, and nothing else about them', () => {
  const people = { ...family, wifesBrother: person(['wifesMum']) };
  const changes = savePerson(people, 'new', person([], { partners: ['wifesMum'] }), 'wife');
  assert.deepEqual(changes.wifesBrother?.parents, ['wifesMum', 'new']);
  assert.ok(mayApply(people, 'me', changes), 'the other parent may become the partner of wifesMum');
  assert.ok(!mayApply(people, 'me', { new: person([], { partners: ['wifesMum'] }) }), 'but nobody else may');
  const alone = savePerson(people, 'new', person(), 'wife');
  assert.ok(mayApply(people, 'me', alone));
  assert.ok(!mayApply(people, 'me', { ...alone, wifesBrother: { ...alone.wifesBrother!, notes: 'x' } }));
  assert.ok(!mayApply(people, 'me', { new: person(), wifesBrother: alone.wifesBrother! }));
});

test('saving a close relative who has a distant partner is direct', () => {
  assert.ok(may(savePerson(family, 'secondCousin', { ...family.secondCousin, notes: 'hello' })));
  assert.ok(may(savePerson(family, 'aunt', { ...family.aunt, partners: ['uncle', 'exUncle'], former: ['exUncle'], notes: 'hello' })));
  assert.ok(!may(savePerson(family, 'theirWife', { ...family.theirWife, partners: ['secondCousin'], notes: 'hello' })));
});

test('removing people, links or files waits, except files on your own profile', () => {
  const people = { ...family, me: { ...family.me, files: [file('a')] }, sister: { ...family.sister, files: [file('b')] } };
  assert.ok(!mayApply(people, 'me', deletePeople(people, ['kid'])));
  assert.ok(mayApply(people, 'me', { me: family.me }));
  assert.ok(!mayApply(people, 'me', { sister: family.sister }));
  assert.ok(!may({ kid: person(['me']) }));
  assert.ok(!may(savePerson(family, 'me', { ...family.me, partners: [] })));
});

test('nobody can bring distant relatives within reach by linking', () => {
  assert.ok(!may({ me: { ...family.me, partners: ['wife', 'stranger'] } }));
  assert.ok(!may({ kid: { ...family.kid, partners: ['stranger'] } }));
  assert.ok(!may({ dad: person(['secondCousin']) }), 'secondCousin is close, but as a grandparent brings others in');
  assert.ok(!may({ baby: person(['me', 'stranger']) }));
  assert.ok(!may({ dad: person(['bridge']), bridge: person(['far']) }));
  assert.ok(!may({ baby: person(['me']), stranger: { ...family.stranger, notes: 'x' } }), 'one direct change does not carry another');
});

test('two edits of one person both survive', () => {
  const was = { a: person([], { notes: 'old', files: [file('a'), file('b')] }) };
  const now = { a: { ...was.a, born: '1950', files: [file('a'), file('b'), file('c')] } };
  const merged = mergeChanges(now, was, { a: { ...was.a, notes: 'new', files: [file('b'), file('d')] } });
  assert.equal(merged.a!.born, '1950');
  assert.equal(merged.a!.notes, 'new');
  assert.deepEqual(merged.a!.files.map(each => each.title), ['b', 'c', 'd']);
  assert.deepEqual(mergeChanges({}, was, { a: was.a }), {}, 'someone removed stays removed');
  assert.deepEqual(mergeChanges({}, {}, { n: was.a }), { n: was.a });
});

test('only well-formed people are accepted', () => {
  const good = JSON.parse(JSON.stringify({ a: person([], { files: [file('a')] }), b: null }));
  assert.ok(isChanges(good));
  const bad = (part: object) => assert.ok(!isChanges({ a: { ...good.a, ...part } }), JSON.stringify(part));
  bad({ name: ' ' });
  bad({ notes: {} });
  bad({ surprise: 1 });
  bad({ parentAs: 'aunt' });
  assert.ok(isChanges({ a: { ...good.a, parentAs: 'mother' } }));
  bad({ parents: ['a', 'b', 'c'] });
  bad({ files: [{ ...file('a'), id: '../tree.json' }] });
  bad({ links: [{ title: '', note: '', url: 'javascript:alert(1)' }] });
  assert.ok(!isChanges(JSON.parse('{"__proto__": null}')));
  assert.ok(!makesSense(family, { g: person(['me']) }), 'nobody is their own ancestor');
});

test('names are matched whatever the accents, capitals or maiden name', () => {
  const people = { a: person([], { name: 'José Ruiz' }), b: person([], { name: 'Ann Mary Thum', birthName: 'Berg' }), rex: person([], { name: 'Jose Ruiz', kind: 'pet' }) };
  assert.deepEqual(matchName(people, ' jose  RUIZ'), ['a']);
  assert.deepEqual(matchName(people, 'Ann Thum'), ['b']);
  assert.deepEqual(matchName(people, 'Ann Mary Berg'), ['b']);
  assert.deepEqual(matchName(people, 'Ann'), []);
  assert.deepEqual(matchName({ u: person([], { name: '?', birthName: 'Berg' }) }, '?'), []);
  assert.deepEqual(matchName({ u: person([], { name: '?', birthName: 'Berg' }) }, 'Berg'), []);
});

test('the owner reads what a change would do', () => {
  const said = describeChanges(family, { far: { ...family.far, name: 'Zed', files: [file('a')] }, stranger: null });
  assert.deepEqual(said.map(each => [each.who, each.lines, each.files.length]), [['Zed', ['Name: x → Zed'], 1], ['x', ['Remove from the tree, with all their files'], 0]]);
  assert.deepEqual(applyChanges(family, {}), family);
});
