import type { People } from '@/types/family';
import { byBirth, parentsOf, partnersOf, year } from './family';

/*
 * The family is one line that divides, running left to right with a column per
 * generation. A couple shares a line: one name sits on it, partners sit below.
 * A line is as thick as the branches it carries, so what leaves a line always adds
 * up to the line itself. When both partners' parents are known, two lines join.
 */
export const RUN = 212;
const CURVE = 96;
const NAME_HEIGHT = 44;
const ABOVE = 58;
const BELOW = 14;
const TRUNK = 26;
/** Measures of the word "Thum" in font units. The stem of its T is the trunk. */
const WORD = { stem: 154, stemX: 345, nameX: 767, width: 2977, drop: 616, bend: 332, overlap: 700, height: 800 };

export interface Stroke { path: string; width: number }

export interface Layout {
  /** Top left corner of each name. */
  names: Map<string, { x: number; y: number; isPartner: boolean }>;
  lines: Stroke[];
  /** One person's own strand: back through every ancestor and on to every descendant. */
  strandOf: (id: string) => Stroke[];
  word: { y: number; scale: number };
  bounds: { top: number; width: number; height: number };
}

/** A person and their partners, on one line. y is the centre of the line. */
interface Group {
  members: string[];
  column: number;
  x: number;
  y: number;
  width: number;
  from: Link[];
  to: Link[];
}

/** The branch from a couple to one child. The offsets say where it sits within the thicker lines it joins. */
interface Link { person: string; parent: Group; child: Group; width: number; leave: number; arrive: number }

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const total = (links: Link[]) => links.reduce((sum, link) => sum + link.width, 0);
const spaceAbove = (group: Group) => group.width / 2 + ABOVE;
const spaceBelow = (group: Group) => group.width / 2 + (group.members.length - 1) * NAME_HEIGHT + BELOW;

/** Assigns a column to everyone: partners share one, children sit after both parents. */
function findGenerations(people: People, partners: Map<string, Set<string>>, children: Map<string, string[]>) {
  const generation = new Map<string, number>();
  for (const start of Object.keys(people)) {
    if (generation.has(start)) continue;
    generation.set(start, 0);
    const family = [start];
    for (const id of family) {
      const visit = (other: string, step: number) => {
        if (generation.has(other)) return;
        generation.set(other, generation.get(id)! + step);
        family.push(other);
      };
      partners.get(id)!.forEach(other => visit(other, 0));
      parentsOf(people, id).forEach(other => visit(other, -1));
      children.get(id)!.forEach(other => visit(other, 1));
    }
    // Marriages across generations can contradict the walk above; push people right until they fit.
    // Bounded, because bad data (a loop of parents) would never settle.
    for (let round = 0, moved = true; moved && round < family.length; round++) {
      moved = false;
      for (const id of family) {
        const parents = parentsOf(people, id);
        const wanted = Math.max(
          generation.get(id)!,
          ...parents.map(p => generation.get(p)! + 1),
          ...[...partners.get(id)!]
            .filter(p => !parents.includes(p) && !parentsOf(people, p).includes(id))
            .map(p => generation.get(p)!),
        );
        if (wanted > generation.get(id)!) {
          generation.set(id, wanted);
          moved = true;
        }
      }
    }
    const first = Math.min(...family.map(id => generation.get(id)!));
    family.forEach(id => generation.set(id, generation.get(id)! - first));
  }
  return generation;
}

function findGroups(people: People): { columns: Group[][]; groupOf: Map<string, Group> } {
  const ids = Object.keys(people);
  const partners = new Map(ids.map(id => [id, new Set<string>()]));
  const children = new Map(ids.map(id => [id, [] as string[]]));
  for (const id of ids) {
    const parents = parentsOf(people, id);
    parents.forEach(parent => children.get(parent)!.push(id));
    const couples = partnersOf(people, id).map(partner => [id, partner]);
    if (parents.length === 2) couples.push(parents);
    couples.forEach(([a, b]) => {
      partners.get(a)!.add(b);
      partners.get(b)!.add(a);
    });
  }
  const generation = findGenerations(people, partners, children);
  const columns: Group[][] = Array.from({ length: Math.max(-1, ...generation.values()) + 1 }, () => []);
  const groupOf = new Map<string, Group>();
  const oldestFirst = byBirth(people);

  for (const start of [...ids].sort(oldestFirst)) {
    if (groupOf.has(start)) continue;
    const column = generation.get(start)!;
    const near = (id: string) => [...partners.get(id)!].filter(other => generation.get(other) === column);
    const members = [start];
    for (const id of members) members.push(...near(id).filter(other => !members.includes(other)));
    // On the line itself goes whoever has parents here, then whoever has the most partners.
    const rank = (id: string) => (parentsOf(people, id).length ? 100 : 0) + near(id).length;
    members.sort((a, b) => rank(b) - rank(a) || oldestFirst(a, b));
    const group: Group = { members, column, x: 0, y: 0, width: 0, from: [], to: [] };
    members.forEach(id => groupOf.set(id, group));
    columns[column].push(group);
  }
  for (const id of ids) {
    const parents = parentsOf(people, id).map(parent => groupOf.get(parent)!);
    const child = groupOf.get(id)!;
    const parent = parents.sort((a, b) => b.column - a.column)[0];
    if (!parent || parent.column >= child.column) continue;
    const link = { person: id, parent, child, width: 0, leave: 0, arrive: 0 };
    parent.to.push(link);
    child.from.push(link);
  }
  return { columns, groupOf };
}

/** Widths flow from the youngest back to the oldest, then scale so that the trunk is thick enough. */
function setWidths(columns: Group[][]): Group | undefined {
  for (const group of [...columns].reverse().flat()) {
    group.width = total(group.to) || 1;
    group.from.forEach(link => { link.width = group.width / group.from.length; });
  }
  const root = [...columns[0] ?? []].sort((a, b) => b.width - a.width)[0];
  if (!root) return undefined;
  const unit = Math.max(1.5, TRUNK / root.width);
  for (const group of columns.flat()) {
    group.width *= unit;
    group.from.forEach(link => { link.width *= unit; });
  }
  return root;
}

/** Puts groups as close as possible to where they want to be, keeping order and spacing. */
function place(column: Group[], wanted: number[]) {
  const offsets: number[] = [];
  const blocks: { sum: number; groups: number[] }[] = [];
  column.forEach((group, i) => {
    offsets[i] = i ? offsets[i - 1] + spaceBelow(column[i - 1]) + spaceAbove(group) : 0;
    let block = { sum: wanted[i] - offsets[i], groups: [i] };
    while (blocks.length) {
      const last = blocks[blocks.length - 1];
      if (last.sum / last.groups.length <= block.sum / block.groups.length) break;
      blocks.pop();
      block = { sum: last.sum + block.sum, groups: [...last.groups, ...block.groups] };
    }
    blocks.push(block);
  });
  for (const { sum, groups } of blocks) {
    groups.forEach(i => { column[i].y = sum / groups.length + offsets[i]; });
  }
}

/** Sweeps right then left, sorting each column by its neighbours, and keeps the tidiest result. */
function arrange(columns: Group[][], people: People) {
  const byParents = (group: Group) => (group.from.length ? mean(group.from.map(link => link.parent.y)) : null);
  const byChildren = (group: Group) => {
    const ys = group.to.map(link => link.child.y);
    return ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : null;
  };
  const birth = (group: Group) => Number(year(people[group.members[0]].born)) || 9999;
  const cost = () => {
    const links = columns.flat().flatMap(group => group.from);
    let sum = links.reduce((s, { parent, child }) => s + Math.abs(parent.y - child.y), 0);
    links.forEach((a, i) => links.slice(i + 1).forEach(b => {
      if (a.child.column === b.child.column && (a.parent.y - b.parent.y) * (a.child.y - b.child.y) < 0) sum += 1000;
    }));
    return sum;
  };

  columns.forEach(column => place(column, column.map(() => 0)));
  let best = Infinity;
  let kept = columns.map(column => column.map(group => ({ group, y: group.y })));
  for (let round = 0; round < 24; round++) {
    const wanted = round % 2 === 0 ? byParents : byChildren;
    for (const column of round % 2 === 0 ? columns : [...columns].reverse()) {
      const key = new Map(column.map(group => [group, wanted(group) ?? group.y]));
      column.sort((a, b) => {
        const gap = key.get(a)! - key.get(b)!;
        return Math.abs(gap) > 1 ? gap : birth(a) - birth(b);
      });
      place(column, column.map(group => key.get(group)!));
    }
    const now = cost();
    if (now < best - 1) {
      best = now;
      kept = columns.map(column => column.map(group => ({ group, y: group.y })));
    }
  }
  kept.forEach((column, i) => {
    columns[i] = column.map(({ group, y }) => Object.assign(group, { y }));
  });
  for (let round = 0; round < 30; round++) {
    for (const column of round % 2 ? columns : [...columns].reverse()) {
      place(column, column.map(group => {
        const wanted = [byParents(group), byChildren(group)].filter(y => y !== null);
        return wanted.length ? mean(wanted) : group.y;
      }));
    }
  }
  // Between two sets of parents, the name on the line belongs to the upper one.
  for (const { from, members } of columns.flat()) {
    if (from.length < 2) continue;
    from.sort((a, b) => a.parent.y - b.parent.y);
    members.splice(members.indexOf(from[0].person), 1);
    members.unshift(from[0].person);
  }
}

/** Stacks the branches side by side across the end of a line. */
function setOffsets(groups: Group[]) {
  for (const group of groups) {
    group.to.sort((a, b) => a.child.y - b.child.y);
    let edge = -total(group.to) / 2;
    for (const link of group.to) {
      link.leave = edge + link.width / 2;
      edge += link.width;
    }
    edge = -group.width / 2;
    for (const link of group.from) {
      link.arrive = edge + link.width / 2;
      edge += link.width;
    }
  }
}

/** A branch, moved sideways by `off` so that a thinner strand can be drawn inside it. */
function curve({ parent, child, leave, arrive }: Link, off = 0): string {
  const [x0, y0, x1, y1] = [parent.x + RUN, parent.y + leave, child.x, child.y + arrive];
  const mid = (x0 + x1) / 2;
  const points = [`${x0 - 2} ${y0 + off}`];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const u = 1 - t;
    const x = u * u * u * x0 + 3 * u * t * mid + t * t * t * x1;
    const y = u * u * (u + 3 * t) * y0 + t * t * (t + 3 * u) * y1;
    const dx = 3 * u * u * (mid - x0) + 3 * t * t * (x1 - mid);
    const dy = 6 * u * t * (y1 - y0);
    const length = Math.hypot(dx, dy) || 1;
    points.push(`${(x - dy / length * off).toFixed(2)} ${(y + dx / length * off).toFixed(2)}`);
  }
  return `M${points.join('L')}H${x1 + 2}`;
}

export function layoutTree(people: People): Layout {
  const { columns, groupOf } = findGroups(people);
  const root = setWidths(columns);
  arrange(columns, people);
  const groups = columns.flat();
  setOffsets(groups);

  const scale = (root?.width ?? TRUNK) / WORD.stem;
  let x = WORD.nameX * scale;
  for (const column of columns) {
    column.forEach(group => { group.x = x; });
    x += RUN + CURVE + Math.max(...column.map(group => group.width));
  }
  const names = new Map(groups.flatMap(({ members, x, y, width }) => members.map((id, i) =>
    [id, { x, y: i ? y + width / 2 + 5 + (i - 1) * NAME_HEIGHT : y - width / 2 - 49, isPartner: i > 0 }] as const)));

  // The word stands clear above whatever runs beneath it.
  const under = groups.filter(group => group.x < WORD.width * scale).map(group => group.y - spaceAbove(group));
  const wordY = Math.min((root?.y ?? 0) - WORD.drop * scale, ...under);
  const top = Math.min(wordY - WORD.height * scale, ...groups.map(group => group.y - spaceAbove(group)));
  const bottom = Math.max(0, ...groups.map(group => group.y + spaceBelow(group)));
  const right = Math.max(WORD.width * scale, ...groups.map(group => group.x + RUN));

  const straight = (group: Group, off = 0) => `M${group.x - 1} ${group.y + off}h${RUN + 2}`;
  /** Down the stem of the T, round the corner and along the first line. */
  const trunk = (group: Group, off = 0) => {
    const stem = WORD.stemX * scale - off;
    const y = group.y + off;
    const bend = WORD.bend * scale + off;
    return `M${stem} ${wordY - WORD.overlap * scale}V${y - bend}A${bend} ${bend} 0 0 0 ${stem + bend} ${y}H${group.x + RUN}`;
  };
  const own = (group: Group, off = 0) => (group === root ? trunk(group, off) : straight(group, off));

  const lines = groups.flatMap(group => [
    { path: own(group), width: group.width },
    ...group.from.map(link => ({ path: curve(link), width: link.width })),
  ]);

  const strandOf = (id: string): Stroke[] => {
    const start = groupOf.get(id)!;
    const strokes: Stroke[] = [{ path: own(start), width: start.width }];
    const back = (group: Group, off: number, width: number) => {
      // Where two families join, the strand is everything both of them carry.
      const joined = group.from.length > 1;
      strokes.push({ path: own(group, joined ? 0 : off), width: joined ? group.width : width });
      for (const link of group.from) {
        const [inner, size] = joined ? [0, link.width] : [off, width];
        strokes.push({ path: curve(link, inner), width: size });
        back(link.parent, link.leave + inner, size);
      }
    };
    const onward = (group: Group) => group.to.forEach(link => {
      strokes.push({ path: curve(link), width: link.width }, { path: own(link.child), width: link.child.width });
      onward(link.child);
    });
    start.from.filter(link => link.person === id).forEach(link => {
      strokes.push({ path: curve(link), width: link.width });
      back(link.parent, link.leave, link.width);
    });
    onward(start);
    // The word never fades, and its T is missing a stem without this.
    if (root) {
      strokes.push({ path: `M${WORD.stemX * scale} ${wordY - WORD.overlap * scale}V${wordY}`, width: root.width });
    }
    return strokes;
  };

  return { names, lines, strandOf, word: { y: wordY, scale }, bounds: { top, width: right, height: bottom - top } };
}
