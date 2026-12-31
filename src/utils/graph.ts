import type { FamilyTree } from '@benportner/js_family_tree';
import type { People } from '@/types/family';
import { childrenOf, descendantsOf, isFormer, parentsOf, partnersOf, petsOf, relationsOf, year } from './family';

type Options = NonNullable<ConstructorParameters<typeof FamilyTree>[2]>;
export type TreeNode = Parameters<FamilyTree['nodeClickHandler']>[0];

/** Ties unrelated branches together, unseen. */
export const JOIN = 'u:';

const unionOf = (parents: string[]) => `u:${[...parents].sort().join('+')}`;

export type Join = '' | 'step' | 'former';

/** How a couple's line is drawn. A step-parent's marriage is one where only the other half's children, or their own, came along. */
function joinOf(people: People, [a, b]: string[]): Join {
  if (!b) return '';
  if (isFormer(people, a, b)) return 'former';
  const [ofA, ofB] = [childrenOf(people, a), childrenOf(people, b)];
  return ofA.length + ofB.length && !ofA.some(child => ofB.includes(child)) ? 'step' : '';
}

/** The data js_family_tree reads: people linked through unions. It writes into these objects, so they are always new. */
export function toGraph(people: People) {
  const ids = Object.keys(people);
  const persons = Object.fromEntries(ids.map(id => [id, {
    name: people[id].name, birthyear: Number(year(people[id].born)) || undefined, pet: !!people[id].kind,
  }]));
  const unions: Record<string, { id: string; join: Join }> = {};
  const links: [string, string][] = [];
  const addUnion = (parents: string[]) => {
    const union = unionOf(parents);
    if (!unions[union]) {
      unions[union] = { id: union, join: joinOf(people, parents) };
      parents.forEach(parent => links.push([parent, union]));
    }
    return union;
  };
  for (const id of ids) {
    const parents = parentsOf(people, id);
    if (parents.length) links.push([addUnion(parents), id]);
    partnersOf(people, id).forEach(partner => addUnion([id, partner]));
  }

  // The library draws only what it can reach from one person, so separate branches hang from a hidden union.
  const unseen = new Set(ids);
  const tops: string[] = [];
  while (unseen.size) {
    const branch = new Set([[...unseen][0]]);
    for (const id of branch) {
      [...parentsOf(people, id), ...partnersOf(people, id), ...descendantsOf(people, id), ...petsOf(people, id)].forEach(other => branch.add(other));
    }
    branch.forEach(id => unseen.delete(id));
    tops.push([...branch].find(id => !parentsOf(people, id).length) ?? [...branch][0]);
  }
  if (tops.length > 1) {
    unions[JOIN] = { id: JOIN, join: '' };
    tops.forEach(id => links.push([JOIN, id]));
  }
  return { start: 'you' in people ? 'you' : ids[0], persons, unions, links };
}

/** The links to thicken while someone is open: the ones that join them to their direct relatives. */
export function litLinks(people: People, id: string): (from: string, to: string) => boolean {
  const relations = relationsOf(people, id);
  const unions = new Set([...partnersOf(people, id)].map(partner => unionOf([id, partner])));
  for (const person of [id, ...relations.keys()]) {
    const role = relations.get(person) ?? '';
    if (person === id || /sibling|child|pet/i.test(role)) unions.add(unionOf(parentsOf(people, person)));
    if (role === 'Step-parent') {
      partnersOf(people, person).filter(other => relations.get(other) === 'Parent').forEach(parent => unions.add(unionOf([person, parent])));
    }
  }
  return (from, to) => {
    const [union, person] = from.startsWith('u:') ? [from, to] : [to, from];
    return unions.has(union) && (person === id || relations.has(person));
  };
}

type Spot = Parameters<NonNullable<Options['decross']>>[0][number][number];

/** The others in this generation who share a union with this one: partners, or people who only share children. */
const matesOf = (spot: Spot) => [...new Set([...spot.children()].flatMap(union => [...union.parents()]))].filter(other => other !== spot);

/**
 * Orders each generation: couples side by side, near their parents and children.
 * The library's own order lets partners drift apart and the lines of two families cross.
 */
export const keepCouplesTogether: NonNullable<Options['decross']> = layers => {
  const place = new Map<Spot, number>();
  const settle = (layer: Spot[]) => layer.forEach((spot, i) => place.set(spot, (i + .5) / layer.length));
  const average = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;

  /** Partners in a row. Someone married twice stands between the two. */
  const rowsOf = (layer: Spot[]) => {
    const rows: Spot[][] = [];
    const seen = new Set<Spot>();
    const walk = (spot: Spot, row: Spot[]) => {
      if (seen.has(spot)) return row;
      seen.add(spot);
      row.push(spot);
      matesOf(spot).forEach(mate => walk(mate, row));
      return row;
    };
    for (const spot of [...layer].sort((a, b) => matesOf(a).length - matesOf(b).length)) {
      if (!seen.has(spot)) rows.push(walk(spot, []));
    }
    return rows;
  };

  const arrange = (layer: Spot[], near: (spot: Spot) => Iterable<Spot>) => {
    const pull = (row: Spot[]) => {
      const places = row.flatMap(spot => [...near(spot)].map(other => place.get(other)!));
      return average(places.length ? places : row.map(spot => place.get(spot)!));
    };
    const rows = rowsOf(layer).map(row => ({ row: pull(row.slice(0, 1)) > pull(row.slice(-1)) ? row.reverse() : row, at: pull(row) }));
    layer.splice(0, layer.length, ...rows.sort((a, b) => a.at - b.at).flatMap(({ row }) => row));
    settle(layer);
  };

  const crossings = () => layers.reduce((total, layer) => {
    const lines = layer.flatMap(spot => [...spot.children()].map(child => [place.get(spot)!, place.get(child)!]));
    return total + lines.filter(([a, b], i) => lines.slice(i).some(([c, d]) => (a - c) * (b - d) < 0)).length;
  }, 0);

  /** Settles everyone near their relatives, then swaps neighbouring rows while that frees a line. Returns the lines still crossed. */
  const straighten = () => {
    for (let pass = 0; pass < 3; pass++) {
      for (const layer of layers.slice(1)) arrange(layer, spot => spot.parents());
      for (const layer of layers.slice(0, -1).reverse()) arrange(layer, spot => [...spot.parents(), ...spot.children()]);
    }
    let fewest = crossings();
    for (let last = Infinity; fewest && fewest < last;) {
      last = fewest;
      for (const layer of layers) {
        const rows = rowsOf(layer).map(row => row.sort((a, b) => place.get(a)! - place.get(b)!)).sort((a, b) => place.get(a[0])! - place.get(b[0])!);
        for (let i = 1; i < rows.length; i++) {
          const swap = () => {
            [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]];
            layer.splice(0, layer.length, ...rows.flat());
            settle(layer);
          };
          swap();
          if (crossings() < fewest) fewest = crossings();
          else swap();
        }
      }
    }
    return fewest;
  };

  layers.forEach(settle);
  let fewest = straighten();
  // Turning a row of partners around can free lines that are still crossed. In a very large family it takes seconds, so it is left out.
  if (layers.flat().length > 200) return;
  for (const layer of layers) {
    for (const row of rowsOf(layer).filter(row => row.length > 1)) {
      if (!fewest) return;
      const before = layers.map(each => [...each]);
      const spots = row.map(spot => layer.indexOf(spot)).sort((a, b) => a - b);
      const turned = spots.map(i => layer[i]).reverse();
      spots.forEach((i, n) => { layer[i] = turned[n]; });
      settle(layer);
      const now = straighten();
      if (now < fewest) fewest = now;
      else layers.forEach((each, i) => { each.splice(0, each.length, ...before[i]); settle(each); });
    }
  }
};

export const RADIUS = 48;
export const PET_RADIUS = 24;
export const radiusOf = (node: TreeNode) => (node.isUnion ? 0 : (node.data as { pet?: boolean }).pet ? PET_RADIUS : RADIUS);
/** From the middle of a circle to below its name. */
export const BELOW_NAME = 98;
const GAP = 44;

/**
 * Places each generation from left to right. A couple all but touches, which is the least space the library accepts; a step-parent or former partner stands apart, joined by a line.
 * Everyone else moves as close to their parents and children as the space allows.
 */
export const placeTogether: NonNullable<Options['coord']> = layers => {
  const nodeOf = (spot: Spot) => (spot.data.role === 'node' ? spot.data.node.data as unknown as TreeNode : null);
  const halfOf = (spot: Spot) => (nodeOf(spot)?.isPerson ? RADIUS : 6);
  const areCouple = (a: Spot, b: Spot) => [...a.children()].some(union =>
    [...union.parents()].includes(b) && !(nodeOf(union)?.data as { join?: Join } | undefined)?.join);
  const apart = (a: Spot, b: Spot) => halfOf(a) + halfOf(b) + (areCouple(a, b) ? 2 : nodeOf(a)?.isPerson && nodeOf(b)?.isPerson ? GAP : 12);

  // Partners move as one block, so whatever pulls on one of them moves both.
  const rows = layers.map(layer => {
    const blocks: { spot: Spot; offset: number }[][] = [];
    layer.forEach((spot, i) => {
      const last = blocks[blocks.length - 1];
      const before = layer[i - 1];
      if (before && matesOf(before).includes(spot)) last.push({ spot, offset: last[last.length - 1].offset + apart(before, spot) });
      else blocks.push([{ spot, offset: 0 }]);
    });
    return blocks;
  });
  const x = new Map<Spot, number>();

  const settle = (blocks: (typeof rows)[number]) => {
    // Nearest places to where each block wants to be, without overlaps: neighbours that collide merge and share the average.
    const groups: { sum: number; weight: number; blocks: { block: (typeof blocks)[number]; from: number }[] }[] = [];
    let from = 0;
    blocks.forEach((block, i) => {
      if (i) {
        const before = blocks[i - 1][blocks[i - 1].length - 1];
        from += before.offset + apart(before.spot, block[0].spot);
      }
      const pulls = block.flatMap(({ spot, offset }) => [...spot.parents(), ...spot.children()].flatMap(other => (x.has(other) ? [x.get(other)! - offset] : [])));
      const weight = pulls.length || .1;
      const wanted = pulls.length ? pulls.reduce((a, b) => a + b) / pulls.length : x.get(block[0].spot) ?? from;
      let group = { sum: (wanted - from) * weight, weight, blocks: [{ block, from }] };
      while (groups.length && groups[groups.length - 1].sum / groups[groups.length - 1].weight > group.sum / group.weight) {
        const left = groups.pop()!;
        group = { sum: left.sum + group.sum, weight: left.weight + group.weight, blocks: [...left.blocks, ...group.blocks] };
      }
      groups.push(group);
    });
    for (const { sum, weight, blocks: merged } of groups) {
      for (const { block, from: start } of merged) block.forEach(({ spot, offset }) => x.set(spot, sum / weight + start + offset));
    }
  };
  for (let pass = 0; pass < 40; pass++) {
    rows.forEach(settle);
    [...rows].reverse().forEach(settle);
  }

  const spots = layers.flat();
  const left = Math.min(...spots.map(spot => x.get(spot)! - halfOf(spot)));
  spots.forEach(spot => { spot.x = x.get(spot)! - left; });
  return Math.max(...spots.map(spot => spot.x + halfOf(spot)));
};

/** Children curve down from between their parents, clear of the names. */
export function familyLine({ source, target }: Parameters<NonNullable<Options['linkPathFunction']>>[0]): string {
  const path = (x0: number, y0: number, straight: number, x1: number, y1: number) => {
    const y = y0 + straight;
    const bend = (y + y1) / 2;
    return `M ${x0} ${y0} L ${x0} ${y} C ${x0} ${bend}, ${x1} ${bend}, ${x1} ${y1}`;
  };
  const middle = (union: TreeNode) => {
    const parents = union.visibleParents as TreeNode[];
    if (!parents.length) return { x: union.x, y: union.y, drop: 0 };
    const xs = parents.map(parent => parent.x);
    const y = Math.max(...parents.map(parent => parent.y));
    const alone = parents.length === 1;
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: alone ? y + BELOW_NAME + 14 : y, drop: alone ? 0 : BELOW_NAME };
  };
  // While people grow or fold away, the library passes bare points instead of people.
  const [from, to] = [source as TreeNode, target as TreeNode];
  if (to.isUnion) {
    const { x, y, drop } = middle(to);
    return path(from.x, drop ? from.y : y, 0, x, y);
  }
  if (from.isUnion) {
    const { x, y, drop } = middle(from);
    return path(x, y, drop, to.x, to.y - radiusOf(to));
  }
  return path(from.x, from.y, 0, to.x, to.y);
}
