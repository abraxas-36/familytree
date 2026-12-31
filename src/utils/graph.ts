import type { FamilyTree } from '@benportner/js_family_tree';
import type { ParentAs, People } from '@/types/family';
import { bloodlineOf, childrenOf, descendantsOf, homePetsOf, isFormer, ownerOf, parentAsOf, parentsOf, partnersOf, kinOf, year } from './family';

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
  // Pets are drawn beside their owner instead, so they take no place among the generations.
  const ids = Object.keys(people).filter(id => !ownerOf(people, id));
  const persons = Object.fromEntries(ids.map(id => [id, {
    name: people[id].name, birthyear: Number(year(people[id].born)) || undefined, pets: homePetsOf(people, id), parentAs: parentAsOf(people, id),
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
      [...parentsOf(people, id), ...partnersOf(people, id), ...descendantsOf(people, id)].forEach(other => branch.add(other));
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

/** The links to thicken while someone is open: the ones that join two of their relatives, or a relative to them. */
export function litLinks(people: People, id: string): (from: string, to: string) => boolean {
  const kin = kinOf(people, id).set(id, '');
  return (from, to) => {
    const isDown = from.startsWith('u:');
    const [union, person] = isDown ? [from, to] : [to, from];
    if (!kin.has(person)) return false;
    const parents = union.slice(2).split('+');
    if (isDown) return parents.some(parent => kin.has(parent));
    return parents.some(parent => parent !== person && kin.has(parent))
      || Object.keys(people).some(child => kin.has(child) && !people[child].kind && unionOf(parentsOf(people, child)) === union);
  };
}

/** The links along someone's direct bloodline, numbered outward from them. Those to ancestors run up, against their own direction. */
export function bloodLinks(people: People, id: string): (from: string, to: string) => { order: number; up: boolean } | null {
  const line = bloodlineOf(people, id);
  const childrenIn = (union: string) => [...line.keys()].filter(child => unionOf(parentsOf(people, child)) === union).map(child => line.get(child)!);
  return (from, to) => {
    const isDown = from.startsWith('u:');
    const steps = line.get(isDown ? to : from);
    if (steps === undefined) return null;
    if (isDown) return steps > 0 ? { order: 2 * steps - 1, up: false } : { order: 2 * Math.abs(steps), up: true };
    const children = childrenIn(to);
    if (steps < 0) return children.some(child => child <= 0) ? { order: -2 * steps - 1, up: true } : null;
    return children.some(child => child > 0) ? { order: 2 * steps, up: false } : null;
  };
}

type Spot = Parameters<NonNullable<Options['decross']>>[0][number][number];

/** The others in this generation who share a union with this one: partners, or people who only share children. */
const matesOf = (spot: Spot) => [...new Set([...spot.children()].flatMap(union => [...union.parents()]))].filter(other => other !== spot);

const nodeOf = (spot: Spot) => (spot.data.role === 'node' ? spot.data.node.data as unknown as TreeNode : null);

/** Above 0 when a row of partners has mothers on the left and fathers on the right, below 0 when it should turn around. Parents of the same children count double. */
const lean = (row: Spot[]) => {
  const side = (spot: Spot) => ({ mother: -1, father: 1, '': 0 })[(nodeOf(spot)?.data as { parentAs?: ParentAs }).parentAs ?? ''];
  return row.slice(1).reduce((sum, spot, i) => {
    const haveChildren = [...spot.children()].some(union => [...union.parents()].includes(row[i]) && [...union.children()].length);
    return sum + (side(spot) - side(row[i])) * (haveChildren ? 2 : 1);
  }, 0);
};

/**
 * Orders each generation: couples side by side, near their parents and children, mothers on the left.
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
    const rows = rowsOf(layer).map(row => ({ row: (lean(row) || pull(row.slice(-1)) - pull(row.slice(0, 1))) < 0 ? row.reverse() : row, at: pull(row) }));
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

  /**
   * Another order to start from, for when mothers on the left keep the first one from working out:
   * every row of partners stands between the families they come from, above their children's families.
   */
  const unfold = () => {
    const layerOf = new Map(layers.flatMap((layer, i) => layer.map(spot => [spot, i])));
    const rowOf = new Map(layers.flatMap(rowsOf).flatMap(row => {
      const turned = lean(row) < 0 ? row.reverse() : row;
      return turned.map(spot => [spot, turned]);
    }));
    const seen = new Set<Spot>();
    const join = (families: Spot[][][]) => layers.map((_, i) => families.flatMap(family => family[i]));
    const only = (spots: Spot[]) => layers.map((_, i) => spots.filter(spot => layerOf.get(spot) === i));
    /** A child whose partner has a family of their own goes to the end nearest to that family. */
    const outward = (child: Spot) => {
      const row = rowOf.get(child)!;
      return row.some(mate => mate !== child && [...mate.parents()].length) ? (row.indexOf(child) < row.length / 2 ? 1 : -1) : 0;
    };
    const familyOf = (spot: Spot): Spot[][] => {
      if (seen.has(spot)) return only([]);
      const row = rowOf.get(spot)!;
      const unions = [...new Set(row.flatMap(each => [...each.children()]))].filter(union => !seen.has(union));
      [...row, ...unions].forEach(each => seen.add(each));
      const middle = (union: Spot) => average([...union.parents()].map(parent => row.indexOf(parent)));
      unions.sort((a, b) => middle(a) - middle(b));
      const origins = (spots: Spot[]) => spots.flatMap(each => [...each.parents()]).flatMap(union => [...union.parents()]).map(familyOf);
      const half = Math.ceil(row.length / 2);
      const [left, right] = [origins(row.slice(0, half)), origins(row.slice(half))];
      const children = unions.flatMap(union => [...union.children()].sort((a, b) => outward(a) - outward(b)));
      const leftmost = children.filter(child => outward(child) < 0);
      return join([...left, ...leftmost.map(familyOf), only([...row, ...unions]), ...children.map(familyOf), ...right]);
    };
    const people = layers.flat().filter(spot => nodeOf(spot)?.isPerson);
    const families = join([only(layers.flat().filter(spot => !nodeOf(spot)?.isPerson && ![...spot.parents()].length)), ...people.map(familyOf)]);
    layers.forEach((layer, i) => { layer.splice(0, layer.length, ...families[i]); settle(layer); });
  };

  layers.forEach(settle);
  let fewest = straighten();
  /** Keeps a change only when it frees a line, settled or as it is, because settling can also undo a good order. */
  const attempt = (change: () => void) => {
    if (!fewest) return;
    let best = layers.map(layer => [...layer]);
    const compare = (now: number) => {
      if (now >= fewest) return;
      fewest = now;
      best = layers.map(layer => [...layer]);
    };
    change();
    compare(crossings());
    compare(straighten());
    layers.forEach((layer, i) => { layer.splice(0, layer.length, ...best[i]); settle(layer); });
  };
  attempt(unfold);
  // Turning a row of partners around can free lines that are still crossed. In a very large family it takes seconds, so it is left out.
  if (layers.flat().length > 200) return;
  for (const layer of layers) {
    for (const row of rowsOf(layer).filter(row => row.length > 1 && !lean(row))) {
      const turn = () => {
        const spots = row.map(spot => layer.indexOf(spot)).sort((a, b) => a - b);
        const turned = spots.map(i => layer[i]).reverse();
        spots.forEach((i, n) => { layer[i] = turned[n]; });
        settle(layer);
      };
      attempt(turn);
      attempt(() => { turn(); unfold(); });
    }
  }
};

export const RADIUS = 48;
export const PET_RADIUS = 26;
export const radiusOf = (node: TreeNode) => (node.isUnion ? 0 : RADIUS);
/** Between the middles of two partners, and the extra room around a couple. */
export const SPACE = 240;
const MARGIN = 30;
/** Pets stand beyond their owner's name, a little lower than the owner. */
const PET = { x: 124, y: 38, next: 92, room: 64 };
export const petPlace = (side: number, i: number) => ({ x: side * (PET.x + i * PET.next), y: PET.y });
const petCount = (node: TreeNode) => (node.data as { pets?: string[] }).pets?.length ?? 0;
const roomOn = (node: TreeNode, side: number, petSide: number) =>
  (petCount(node) && side === petSide ? PET.x + (petCount(node) - 1) * PET.next + PET.room : SPACE / 2);

/** Pets go on the side away from the partner. */
export function petSideOf(node: TreeNode): number {
  const mates = (node.visibleChildren as TreeNode[]).flatMap(union => union.visibleParents as TreeNode[]).filter(mate => mate !== node);
  return mates.length && mates.every(mate => mate.x > node.x) ? -1 : 1;
}
/** How far someone and their pets reach to the left and right. */
export const edgesOf = (node: TreeNode) => [node.x - roomOn(node, -1, petSideOf(node)), node.x + roomOn(node, 1, petSideOf(node))];

/**
 * Places each generation from left to right. A couple all but touches, which is the least space the library accepts; a step-parent or former partner stands apart, joined by a line.
 * Everyone else moves as close to their parents and children as the space allows.
 */
export const placeTogether: NonNullable<Options['coord']> = layers => {
  const areMates = (a: Spot | undefined, b: Spot | undefined) => !!a && !!b && matesOf(a).includes(b);
  const room = new Map<Spot, number[]>();
  for (const layer of layers) {
    layer.forEach((spot, i) => {
      const node = nodeOf(spot);
      const petSide = areMates(spot, layer[i + 1]) && !areMates(layer[i - 1], spot) ? -1 : 1;
      room.set(spot, node?.isPerson ? [roomOn(node, -1, petSide), roomOn(node, 1, petSide)] : [6, 6]);
    });
  }
  const apart = (a: Spot, b: Spot) => room.get(a)![1] + room.get(b)![0] + (areMates(a, b) ? 0 : MARGIN);

  // Partners move as one block, so whatever pulls on one of them moves both.
  const rows = layers.map(layer => {
    const blocks: { spot: Spot; offset: number }[][] = [];
    layer.forEach((spot, i) => {
      const last = blocks[blocks.length - 1];
      const before = layer[i - 1];
      if (areMates(before, spot)) last.push({ spot, offset: last[last.length - 1].offset + apart(before, spot) });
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
  const left = Math.min(...spots.map(spot => x.get(spot)! - room.get(spot)![0]));
  spots.forEach(spot => { spot.x = x.get(spot)! - left; });
  return Math.max(...spots.map(spot => spot.x + room.get(spot)![1]));
};

export const BELOW_NAME = 116;

/** How far below a couple their two lines have become one. */
const MERGE = 60;
/** How far sideways a line takes to turn. */
const TURN = 64;

/** Partners' lines curve down into one, which leads to their children. A couple without children, on a straight line, has no turn. */
export function familyLine({ source, target }: Parameters<NonNullable<Options['linkPathFunction']>>[0]): string {
  /** Down, across at a slight slope and down again, with wide turns between. The slope keeps lines of different couples apart. */
  const path = (x0: number, y0: number, straight: number, x1: number, y1: number) => {
    const y = y0 + straight;
    const part = Math.min(.5, TURN / Math.abs(x1 - x0));
    // A line that hardly moves sideways turns earlier, or it would show a kink.
    const turn = (y1 - y) * (.25 + .15 * Math.min(1, Math.abs(x1 - x0) / TURN / 2));
    const [turn0, turn1] = [y + turn, y1 - turn];
    const across = (at: number) => `${x0 + (x1 - x0) * at} ${turn0 + (turn1 - turn0) * at}`;
    return `M ${x0} ${y0} L ${x0} ${y} Q ${x0} ${turn0}, ${across(part)} L ${across(1 - part)} Q ${x1} ${turn1}, ${x1} ${y1}`;
  };
  /** Where the line to the children starts. A single parent's starts at their circle and runs behind the name. */
  const middle = (union: TreeNode) => {
    const parents = union.visibleParents as TreeNode[];
    if (!parents.length) return { x: union.x, y: union.y, merge: 0, drop: 0 };
    const xs = parents.map(parent => parent.x);
    const merge = parents.length > 1 && union.visibleChildren.length ? MERGE : 0;
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: Math.max(...parents.map(parent => parent.y)), merge, drop: BELOW_NAME - merge };
  };
  // While people grow or fold away, the library passes bare points instead of people.
  const [from, to] = [source as TreeNode, target as TreeNode];
  if (to.isUnion) {
    const { x, y, merge, drop } = middle(to);
    if (!drop) return path(from.x, y, 0, x, y);
    const turn = x - Math.sign(x - from.x) * MERGE;
    return `M ${from.x} ${from.y} L ${turn} ${y} C ${(turn + x) / 2} ${y}, ${x} ${y + merge / 2}, ${x} ${y + merge}`;
  }
  if (from.isUnion) {
    const { x, y, merge, drop } = middle(from);
    return path(x, y + merge, drop, to.x, to.y - radiusOf(to));
  }
  return path(from.x, from.y, 0, to.x, to.y);
}
