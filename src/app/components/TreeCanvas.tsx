import type { FamilyTree } from '@benportner/js_family_tree';
import { KeyboardEvent, MouseEvent, PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { People } from '@/types/family';
import { bloodlineOf, homePetsOf, initialsOf, kinOf, lifespan, nameOf, ownerOf, parentAsOf, relationsOf } from '@/utils/family';
import { relation, t, type Text } from '@/utils/language';
import {
  BELOW_NAME, bloodLinks, edgesOf, familyLine, JOIN, type Join, keepCouplesTogether, litLinks, PET_RADIUS, petPlace, petSideOf, placeTogether, RADIUS, radiusOf, toGraph,
  type TreeNode,
} from '@/utils/graph';
import { useLanguage } from './LanguageSwitch';

interface Props {
  people: People;
  /** Also those a filter hides, to tell them from people who were removed. */
  everyone: People;
  selected: string | null;
  fileUrl: (id: string) => string;
  onSelect: (id: string | null) => void;
}

interface Transform { x: number; y: number; k: number; translate(x: number, y: number): Transform; scale(k: number): Transform }
/** The parts of the library's d3 renderer that move the view. It keeps them private and offers nothing else. */
interface View {
  svg: { transition(): { duration(ms: number): unknown }; node(): SVGSVGElement & { __zoom: Transform } };
  zoom: { transform(on: unknown, to: Transform): void; translateTo: () => void; clickDistance(pixels: number): void; interpolate(between: (from: number[], to: number[]) => (at: number) => number[]): void };
}
interface Drawn { source?: TreeNode; target?: TreeNode; data: { id: string; join?: Join; type: 'person' | 'union' } }

const LINE = 18;
/** The pads of a paw: x, y, width and height. Not one path, because the library takes every path it finds for a line. */
export const PAW = [[0, 4.5, 5.8, 4.8], [-7.6, -1.3, 2.2, 2.9], [-2.9, -5.8, 2.2, 3], [2.9, -5.8, 2.2, 3], [7.6, -1.3, 2.2, 2.9]];
const NOTHING = { start: '', persons: {}, unions: {}, links: [] };
const drawnAs = (element: Element) => (element as Element & { __data__: Drawn }).__data__;
const personAt = (target: EventTarget) => (target as Element).closest<SVGGElement>('[data-person]')?.dataset.person ?? null;
const elementsOf = (tree: FamilyTree) => tree.renderer.container.querySelectorAll<SVGElement>('svg > g > :not(.trace)');
const nodesOf = (tree: FamilyTree) => tree.nodes as TreeNode[];
const viewOf = (tree: FamilyTree) => tree.renderer as unknown as View;

function svgElement<Kind extends SVGElement = SVGElement>(name: string, attributes: Record<string, string | number>, text = '') {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name) as Kind;
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  element.textContent = text;
  return element;
}

/** Puts a line on top of the other lines, which would cover the part they share. */
function raise(line: Element) {
  const first = line.parentElement!.querySelector(':scope > g');
  if (!first) return;
  // Moving a line within the page stops its transition, so its colour and width carry on by hand.
  const { stroke, strokeWidth } = getComputedStyle(line);
  first.before(line);
  if (strokeWidth !== getComputedStyle(line).strokeWidth) line.animate([{ stroke, strokeWidth }, {}], { duration: 300, easing: 'ease' });
}

/** Whoever stays exactly where they are during the next change, while the others move around them. */
let anchor: { id: string; x: number; y: number } | null = null;

function renderAround(tree: FamilyTree, node: TreeNode, place: { x: number; y: number }) {
  anchor = { id: node.data.id, x: place.x, y: place.y };
  tree.render(node);
  anchor = null;
}

/** Gives a new family to the library. It animates people who stay, and grows new ones out of someone they know. */
function load(tree: FamilyTree, people: People, selected: string | null) {
  const before = new Map(nodesOf(tree).filter(node => node.data.visible).map(node => [node.data.id, { x: node.x, y: node.y }]));
  tree.data = toGraph(people);
  // Importing also draws, but only the first person. Hold that back until everyone is unfolded.
  tree.render = () => {};
  tree.reimportData();
  delete (tree as Partial<FamilyTree>).render;
  if (!tree.root) return tree.renderer.render({ nodes: [], links: [], orientation: 'vertical' });
  unfoldAll(tree);
  const known = selected ? [selected, ...relationsOf(people, selected).keys()].find(id => before.has(id)) : undefined;
  const origin = (nodesOf(tree).find(node => node.data.id === known) ?? tree.root) as TreeNode;
  const place = before.get(origin.data.id);
  Object.assign(origin, place ?? { x: 0, y: 0 });
  if (place) renderAround(tree, origin, place);
  else tree.render(origin);
}

/** Cuts the lines of people who were removed and throws them out of the side they are nearest to. */
function throwOut(tree: FamilyTree, removed: string[], middle: number) {
  const { container } = tree.renderer;
  const isGone = (id: string) => id.replace(/^u:/, '').split('+').some(each => removed.includes(each));
  for (const id of removed) {
    const person = container.querySelector(`[data-person="${CSS.escape(id)}"]`);
    if (!person || matchMedia('(prefers-reduced-motion: reduce)').matches) continue;
    const { a: scale, e: x, f: y } = person.querySelector('circle')!.getScreenCTM()!;
    const thrown = document.createElement('div');
    thrown.className = 'svg-container thrown';
    Object.assign(thrown.style, { left: `${x}px`, top: `${y}px` });
    const svg = svgElement('svg', {});
    const drawn = svgElement('g', { transform: `scale(${scale})`, 'data-state': (person as SVGElement).dataset.state ?? '' });
    drawn.append(...[...person.children].filter(part => !part.matches('.pet, .leash')).map(part => part.cloneNode(true)));
    svg.append(drawn);
    thrown.append(svg);
    // Beside the drawing, which the library keeps to itself.
    container.parentElement!.append(thrown);
    const side = x < middle ? -1 : 1;
    const way = (side < 0 ? x : innerWidth - x) + 200 * scale;
    thrown.animate([
      { transform: 'none', easing: 'ease-out' },
      { transform: `translateX(${-side * 24}px) rotate(${-side * 8}deg)`, offset: .25, easing: 'cubic-bezier(.5, 0, .9, .6)' },
      { transform: `translateX(${side * way}px) rotate(${side * 60}deg)` },
    ], 700).onfinish = () => thrown.remove();
  }
  for (const element of elementsOf(tree)) {
    const { source, target, data } = drawnAs(element);
    if (source && target ? isGone(source.data.id) || isGone(target.data.id) : isGone(data.id)) element.remove();
  }
}

function unfoldAll(tree: FamilyTree) {
  for (let hidden = true; hidden;) {
    const folded = nodesOf(tree).filter(node => node.data.visible && node.isPerson && node.extendable);
    folded.forEach(node => node.showNeighbors(true));
    hidden = folded.length > 0;
  }
}

/** Dresses what the library drew: photo or initials, name, dates, and how each person relates to the open one. */
function dress(tree: FamilyTree, people: People, selected: string | null, fileUrl: (id: string) => string) {
  const open = selected && people[selected] ? selected : null;
  const relations = open ? kinOf(people, open) : null;
  const isLit = open ? litLinks(people, open) : null;
  const stateOf = (id: string) => (!open ? '' : id === open ? 'open' : relations!.has(id) ? 'lit' : 'faded');

  const dressOne = (element: SVGElement, id: string, radius: number) => {
    const person = people[id];
    const name = nameOf(person);
    const role = relations?.has(id) ? relation(relations.get(id)!, parentAsOf(people, id)) : '';
    element.dataset.person = id;
    element.dataset.state = stateOf(id);
    element.toggleAttribute('data-new', arriving.has(id));
    // Without a time of its own, a pet follows its owner.
    if (arriving.has(id)) element.style.setProperty('--at', `${arriving.get(id)}ms`);
    else element.style.removeProperty('--at');
    element.setAttribute('role', 'button');
    element.setAttribute('tabindex', '0');
    element.setAttribute('aria-pressed', String(id === open));
    element.setAttribute('aria-label', [name, role].filter(Boolean).join(', '));

    // What is the same as before stays, so that its colour changes gradually.
    const circle = element.querySelector('circle')!;
    const face = person.portrait ?? person.kind ?? initialsOf(person);
    if (element.dataset.face !== face) {
      element.dataset.face = face;
      element.querySelectorAll(':scope > :is(image, .paw, .initials)').forEach(old => old.remove());
      circle.after(...(person.portrait ? [svgElement('image', {
        href: fileUrl(person.portrait), x: -radius, y: -radius, width: radius * 2, height: radius * 2, preserveAspectRatio: 'xMidYMid slice',
        style: `clip-path: circle(${radius - 2}px)`,
      })] : person.kind ? PAW.map(([cx, cy, rx, ry]) => svgElement('ellipse', { class: 'paw', cx, cy, rx, ry, transform: 'scale(1.4)' }))
        : [svgElement('text', { class: 'initials', y: 12 }, initialsOf(person))]));
    }

    // Names longer than one line break at the space nearest the middle.
    const middle = name.length / 2;
    const spaces = [...name.matchAll(/\s/g)].map(match => match.index).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    const lines = name.length > (person.kind ? 9 : 16) && spaces.length ? [name.slice(0, spaces[0]), name.slice(spaces[0] + 1)] : [name];
    const label = element.querySelector<SVGTextElement>('.node-label')!;
    const rows = [
      ...lines.map((line, i) => ({ y: radius + 24 + i * LINE, class: 'name', line })),
      ...[role || lifespan(person)].filter(Boolean).map(line => ({ y: radius + 26 + lines.length * LINE, class: '', line })),
    ];
    while (label.childElementCount > rows.length) label.lastElementChild!.remove();
    rows.forEach(({ y, class: name, line }, i) => {
      const row = label.children[i] ?? label.appendChild(svgElement('tspan', { x: 0 }));
      row.setAttribute('y', String(y));
      row.setAttribute('class', name);
      if (row.textContent !== line) row.textContent = line;
    });
    // Behind the name: black for the open person, otherwise white, so that a line to a child does not run through it.
    let bar = element.querySelector<SVGElement>(':scope > .name-bar');
    if (id !== open && person.kind) bar?.remove();
    else {
      if (!bar) label.before(bar = svgElement('rect', { class: 'name-bar' }));
      const { x, y, width, height } = label.getBBox();
      const edge = id === open ? 8 : 3;
      Object.entries({ x: x - edge, y: y - 5, width: width + 2 * edge, height: height + 10 }).forEach(([key, value]) => bar!.setAttribute(key, String(value)));
    }
  };

  for (const element of elementsOf(tree)) {
    const { source, target, data } = drawnAs(element);
    if (source && target) {
      const [from, to] = [source.data.id, target.data.id];
      element.dataset.state = from === JOIN ? 'hidden' : !isLit ? '' : isLit(from, to) ? 'lit' : 'faded';
      if (element.dataset.state === 'lit') raise(element);
      element.dataset.join = (target.data as Drawn['data']).join ?? '';
      continue;
    }
    if (data.type === 'union' || !people[data.id]) continue;
    // The library grows a circle once and stops halfway when the family changes meanwhile, which would leave someone without one.
    element.querySelector('circle')!.setAttribute('r', String(RADIUS));
    dressOne(element, data.id, RADIUS);

    const pets = homePetsOf(people, data.id);
    element.querySelectorAll<SVGElement>('.pet, .leash').forEach(old => { if (!pets.includes((old.dataset.person ?? old.dataset.to)!)) old.remove(); });
    const node = drawnAs(element) as unknown as TreeNode;
    pets.forEach((pet, i) => {
      const { x, y } = petPlace(petSideOf(node), i);
      const from = i ? petPlace(petSideOf(node), i - 1) : { x: 0, y: 0 };
      // Kept from one time to the next, so that a pet changes as gradually as its owner.
      let drawn = element.querySelector<SVGElement>(`[data-person="${CSS.escape(pet)}"]`);
      let leash = element.querySelector<SVGElement>(`[data-to="${CSS.escape(pet)}"]`);
      if (!drawn || !leash) {
        // Not a group, because the library takes every group for a person.
        drawn = svgElement('svg', { class: 'pet' });
        drawn.append(svgElement('circle', { r: PET_RADIUS }), svgElement('text', { class: 'node-label' }));
        leash = svgElement('line', { class: 'leash' });
        leash.dataset.to = pet;
        element.prepend(leash);
        element.append(drawn);
      }
      // To the other side of its owner, because a partner came or went.
      if (drawn.hasAttribute('x') && Number(drawn.getAttribute('x')) * x < 0) [drawn, leash].forEach(part => part.animate({ opacity: [0, 1] }, 500));
      Object.entries({ x, y }).forEach(([key, value]) => drawn.setAttribute(key, String(value)));
      Object.entries({ x1: from.x, y1: from.y, x2: x, y2: y }).forEach(([key, value]) => leash.setAttribute(key, String(value)));
      leash.dataset.state = stateOf(pet);
      leash.style.cssText = arriving.has(pet) ? `--at: ${arriving.get(pet)}ms; transform-origin: ${from.x}px ${from.y}px` : '';
      leash.toggleAttribute('data-new', arriving.has(pet));
      dressOne(drawn, pet, PET_RADIUS);
    });
  }
}

/** How far the line runs in a second, and the longest it may take to reach the end of a large family. */
const SPEED = 1000;
const LONGEST = 1.6;

/** New people and pets, and when the line to them arrives. They stay here until they have arrived, because they can be dressed again on the way. */
const arriving = new Map<string, number>();
const MOVE = 750;
const linksOf = (tree: FamilyTree) => [...elementsOf(tree)].flatMap(element => {
  const { source, target } = drawnAs(element);
  return source && target ? [{ path: element as unknown as SVGPathElement, source, target, key: `${source.data.id}>${target.data.id}` }] : [];
});
const shapesOf = (tree: FamilyTree) => new Map(linksOf(tree).map(({ key, path }) => [key, path.getAttribute('d')!]));

/** Follows lines outward from whoever is in `away`, and adds how far everyone else is along them. `up` lines run towards their own start. */
function spread(links: ReturnType<typeof linksOf>, away: Map<string, number>) {
  const left = [...links];
  const found = [];
  for (let next; (next = left.findIndex(({ source, target }) => away.has(source.data.id) || away.has(target.data.id))) >= 0;) {
    const [link] = left.splice(next, 1);
    const up = !away.has(link.source.data.id);
    const [near, far] = up ? [link.target, link.source] : [link.source, link.target];
    const start = away.get(near.data.id)!;
    const length = svgElement<SVGPathElement>('path', { d: familyLine(link) }).getTotalLength();
    if (!away.has(far.data.id)) away.set(far.data.id, start + length);
    found.push({ ...link, up, start, length });
  }
  return found;
}

/** Before a branch folds away, its lines draw back into the person it hangs from, and everyone on it goes as the line leaves them. Starts from however far the branch had come out. */
function drawBack(tree: FamilyTree, id: string): Animation[] {
  const away = new Map([[id, 0]]);
  const lines = spread(linksOf(tree).filter(({ source, target }) => !source.data.visible || !target.data.visible), away);
  const farthest = Math.max(1, ...away.values());
  const time = Math.min(farthest * .7, 700);
  const until = (distance: number) => (1 - distance / farthest) * time;
  const animations: Animation[] = [];
  const play = (part: Element, property: 'scale' | 'opacity' | 'strokeDashoffset', to: number, timing: { delay: number; duration: number }, extra = {}) => {
    const now = parseFloat(getComputedStyle(part)[property]);
    // What it was still doing would otherwise tidy up after itself in the middle of this.
    part.getAnimations().forEach(animation => { animation.onfinish = null; });
    animations.push(part.animate({ [property]: [isNaN(now) ? Number(property === 'scale') : now, to], ...extra }, { ...timing, fill: 'both' }));
  };
  for (const { path, up, start, length } of lines) {
    const timing = { delay: until(start + length), duration: length / farthest * time };
    if (path.dataset.join) {
      play(path, 'opacity', 0, timing);
      continue;
    }
    path.setAttribute('pathLength', '1');
    play(path, 'strokeDashoffset', up ? -1 : 1, timing, { strokeDasharray: ['1', '1'] });
  }
  for (const element of elementsOf(tree)) {
    const { source, data } = drawnAs(element);
    if (source || data.type === 'union' || !away.get(data.id)) continue;
    const timing = { delay: until(away.get(data.id)!), duration: 180 };
    element.querySelectorAll(':scope > :not(.pet, .leash), .pet > *').forEach(part => play(part, 'scale', 0, timing));
    element.querySelectorAll('.leash').forEach(leash => play(leash, 'opacity', 0, timing));
  }
  return animations;
}

/** Fades something in or out in one place. The library would pile up everyone a filter shows or hides on one person. */
function fade(element: Element, place: Keyframe, shown: boolean) {
  element.animate([place, place], MOVE * 1.2);
  // Lines leave first and come last, because they would show through a circle that is half faded.
  const [delay, duration] = element.tagName === 'path' ? (shown ? [.75, .3] : [0, .15]) : (shown ? [.5, .5] : [.05, .45]);
  element.animate({ opacity: shown ? [0, 1] : [1, 0] }, { delay: MOVE * delay, duration: MOVE * duration, easing: 'ease-out', fill: shown ? 'backwards' : 'both' });
}

/** After a change, lines that only changed shape bend into their new one, and new lines sprout out of whoever was there before. A filter fades them instead. */
function sprout(tree: FamilyTree, people: People, before: Map<string, string>, known: string[], filtered: boolean) {
  const now = new Set((tree.data.links as string[][]).map(link => link.join('>')));
  const links = linksOf(tree).filter(({ key, path }) => {
    // Whatever is left of the change before this one.
    path.getAnimations().forEach(animation => animation.cancel());
    if (!now.has(key) && filtered) fade(path, { d: `path("${path.getAttribute('d')}")` }, false);
    else if (!now.has(key)) path.remove();
    return now.has(key) && !before.has(key);
  });
  const childrenIn = (keys: Iterable<string>, union: string) => [...keys].filter(key => key.startsWith(`${union}>`)).map(key => key.split('>')[1]);
  const oldUnions = [...new Set([...before.keys()].map(key => key.split('>')[0]).filter(id => id.startsWith('u:')))];
  /** The union that stood in this one's place, before a parent of the same child came or went. */
  const formerly = (union: string) => oldUnions.find(old => childrenIn(before.keys(), old).some(child => childrenIn(now, union).includes(child)));

  const away = new Map([...known, ...oldUnions].map(id => [id, 0]));
  const fresh = links.filter(({ path, source, target }) => {
    const [from, to] = [source.data.id, target.data.id];
    const union = from.startsWith('u:') ? from : to;
    const old = formerly(union);
    if (old) away.set(union, 0);
    const shape = old && before.get(union === from ? `${old}>${to}` : `${from}>${old}`);
    // Safari cannot bend a line, so there it stays away until it has its new shape.
    if (shape && !CSS.supports('d', 'path("M0 0")')) path.animate({ opacity: [0, 0, 1], offset: [0, .8, 1] }, MOVE * 1.2);
    else if (shape) path.animate({ d: [`path("${shape}")`, `path("${familyLine({ source, target })}")`] }, { duration: MOVE, easing: 'cubic-bezier(.65, 0, .35, 1)' });
    return !shape;
  });
  if (filtered) {
    fresh.forEach(({ path, source, target }) => fade(path, { d: `path("${familyLine({ source, target })}")` }, true));
    for (const element of elementsOf(tree)) {
      const { source, data } = drawnAs(element);
      if (source || data.type === 'union') continue;
      const { x, y } = drawnAs(element) as unknown as TreeNode;
      const { transform } = getComputedStyle(element);
      element.getAnimations().forEach(animation => animation.cancel());
      if (!people[data.id]) fade(element, { transform }, false);
      else if (!known.includes(data.id)) fade(element, { transform: `translate(${x}px, ${y}px)` }, true);
    }
    return;
  }
  const sources = new Set(fresh.flatMap(({ source, target }) => [source.data.id, target.data.id]).filter(id => away.has(id)));
  const moving = [...elementsOf(tree)].filter(element => {
    const { source, data } = drawnAs(element);
    if (source || !away.has(data.id)) return false;
    const { e, f } = new DOMMatrix(getComputedStyle(element).transform);
    const { x, y } = drawnAs(element) as unknown as TreeNode;
    return Math.hypot(x - e, y - f) > 2;
  }).map(element => drawnAs(element).data.id);
  // A line starts at once, a little later when others make room for it, and last when the person it comes from moves too.
  const wait = MOVE * (moving.some(id => sources.has(id)) ? .85 : moving.length ? .35 : 0);

  const grown = spread(fresh, away);
  const speed = Math.max(SPEED, Math.max(...away.values()) / LONGEST);
  for (const { path, source, target, up, start, length } of grown) {
    const shape = familyLine({ source, target });
    const timing = { delay: wait + start / speed * 1000, duration: length / speed * 1000, fill: 'backwards' } as const;
    path.animate({ d: [`path("${shape}")`, `path("${shape}")`] }, { duration: MOVE + timing.delay + timing.duration });
    if (path.dataset.join) {
      path.animate({ opacity: [0, 1] }, timing);
      continue;
    }
    path.setAttribute('pathLength', '1');
    path.animate({ strokeDasharray: ['1', '1'], strokeDashoffset: [up ? -1 : 1, 0] }, timing).onfinish = () => path.removeAttribute('pathLength');
  }

  // The library lets new people fly to their place. They wait there instead, for the line to reach them.
  for (const element of elementsOf(tree)) {
    const { source, data } = drawnAs(element);
    if (source || known.includes(data.id)) continue;
    const { x, y } = drawnAs(element) as unknown as TreeNode;
    const transform = `translate(${x}px, ${y}px)`;
    element.animate([{ transform }, { transform }], MOVE * 1.2);
  }
  Object.keys(people).filter(id => !known.includes(id)).forEach(id => {
    const owner = ownerOf(people, id);
    // A pet that comes with its owner follows a moment later.
    const arrival = wait + (away.get(owner ?? id) ?? 0) / speed * 1000 + (owner && !known.includes(owner) ? 250 : 0);
    arriving.set(id, arrival);
    // Whoever has arrived stays, also when they are dressed again.
    setTimeout(() => arriving.delete(id), arrival + 500);
  });
}

/** While the mouse is over someone, one line flows outward from them through their ancestors and descendants. */
function trace(tree: FamilyTree, people: People, id: string | null) {
  const { container } = tree.renderer;
  container.querySelectorAll('.trace').forEach(old => {
    old.animate({ opacity: 0 }, 250).onfinish = () => old.remove();
  });
  const over = id && people[id] && !people[id].kind ? id : null;
  container.toggleAttribute('data-tracing', !!over);
  const elements = [...elementsOf(tree)];
  elements.forEach(element => element.removeAttribute('data-blood'));
  if (!over) return;

  const linkOf = bloodLinks(people, over);
  const links = elements.flatMap(element => {
    const { source, target } = drawnAs(element);
    const link = source && target && linkOf(source.data.id, target.data.id);
    return link ? [{ ...link, path: element as unknown as SVGPathElement, ends: [source.data.id, target.data.id] }] : [];
  }).sort((a, b) => a.order - b.order);
  // The way from the person to everyone else, measured along the lines, so that the speed stays the same throughout.
  const away = new Map([[over, 0]]);
  const lines = links.map(({ path, up, ends }) => {
    const [near, far] = up ? [...ends].reverse() : ends;
    const [start, length] = [away.get(near) ?? 0, path.getTotalLength()];
    away.set(far, start + length);
    const count = Math.ceil(length / 5) || 1;
    const points = Array.from({ length: count + 1 }, (_, i) => path.getPointAtLength(length * (up ? 1 - i / count : i / count)));
    // Not a path, because the library takes every path for one of its own.
    return { start, length, line: svgElement('polyline', { pathLength: 1, points: points.map(({ x, y }) => `${x},${y}`).join(' ') }) };
  });
  const speed = Math.max(SPEED, Math.max(...away.values()) / LONGEST);
  const drawing = svgElement('svg', { class: 'trace' });
  drawing.append(...lines.map(({ start, length, line }) => {
    line.style.setProperty('--at', `${start / speed}s`);
    line.style.setProperty('--for', `${length / speed}s`);
    return line;
  }));
  elements.find(element => element.tagName === 'g')!.before(drawing);

  const line = bloodlineOf(people, over);
  for (const element of elements) {
    const { source, data } = drawnAs(element);
    if (source || !line.has(data.id)) continue;
    element.style.setProperty('--at', `${(away.get(data.id) ?? 0) / speed}s`);
    element.dataset.blood = data.id === over ? 'start' : 'line';
  }
}

export default function TreeCanvas({ people, everyone, selected, fileUrl, onSelect }: Props) {
  const language = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const [tree, setTree] = useState<FamilyTree | null>(null);
  const [fold, setFold] = useState<Text | ''>('');
  const loaded = useRef<People | null>(null);
  const open = useRef(selected);
  const family = useRef(everyone);
  /** The width the tree had until now. Removing someone closes the panel, which widens it. */
  const width = useRef(0);
  /** Does the rest of a fold at once, when something else needs the tree. */
  const finishFold = useRef(() => {});
  const takeBack = useRef<(() => void) | null>(null);

  // The library needs a browser, so it cannot load while the server prepares the page.
  useEffect(() => {
    const container = box.current!;
    let gone = false;
    import('@benportner/js_family_tree/dist/js_family_tree.esm.js').then(({ FamilyTree }) => {
      if (gone) return;
      loaded.current = null;
      const drawing = new FamilyTree(NOTHING, container, {
        orientation: 'vertical',
        transitionDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750,
        // Only the least the library accepts: placeTogether decides the real distances.
        nodeSize: node => (node.data.isPerson ? [100, 120] : [10, 120]),
        decross: keepCouplesTogether,
        coord: placeTogether,
        linkPathFunction: familyLine,
        nodeSizeFunction: radiusOf,
        nodeLabelFunction: () => [],
        nodeClickFunction: () => {},
        // The default puts names into the page as HTML, which would run any code typed into one.
        nodeTooltipFunction: () => undefined,
      });
      // A hand that shakes while it clicks is not dragging the tree.
      viewOf(drawing).zoom.clickDistance(6);
      // Straight, like everyone on the tree moves, so that someone can stay in place while the tree changes around them.
      viewOf(drawing).zoom.interpolate((from, to) => at => from.map((value, i) => value + (to[i] - value) * at));
      // Where to look is decided here, after everyone has a place.
      viewOf(drawing).zoom.translateTo = () => {};
      const { renderer } = drawing;
      const draw = renderer.render.bind(renderer);
      renderer.render = (layout, ...rest) => {
        const still = anchor && (layout.nodes as TreeNode[]).find(node => node.data.id === anchor!.id);
        if (still) {
          const [x, y] = [anchor!.x - still.x, anchor!.y - still.y];
          (layout.nodes as TreeNode[]).forEach(node => Object.assign(node, { x: node.x + x, y: node.y + y }));
        }
        draw(layout, ...rest);
      };
      setTree(drawing);
    });
    return () => {
      gone = true;
      container.replaceChildren();
    };
  }, []);

  const move = useCallback((scale: number, x: number, y: number) => {
    const { svg, zoom } = viewOf(tree!);
    const now = svg.node().__zoom;
    const { width, height } = svg.node().getBoundingClientRect();
    zoom.transform(svg.transition().duration(750),
      now.scale(1 / now.k).translate(width / 2 - x * scale - now.x, height / 2 - y * scale - now.y).scale(scale));
  }, [tree]);

  /** Shows all these people, or the area around one of them when names would get too small to read. */
  const frame = useCallback((shown: TreeNode[], middle: TreeNode, largest: number, smallest: number) => {
    const svg = viewOf(tree!).svg.node();
    const strip = parseFloat(getComputedStyle(svg).getPropertyValue('--strip'));
    const { width, height: full } = svg.getBoundingClientRect();
    const height = full - strip;
    const [left, right] = [Math.min(...shown.map(n => edgesOf(n)[0])), Math.max(...shown.map(n => edgesOf(n)[1]))];
    const [top, bottom] = [Math.min(...shown.map(n => n.y)) - RADIUS, Math.max(...shown.map(n => n.y)) + BELOW_NAME];
    // Clear of the buttons in the lowest 56 pixels.
    const [across, down] = [(width - 40) / (right - left), (height - 72) / (bottom - top)];
    const scale = Math.max(smallest, Math.min(largest, across, down));
    move(scale,
      scale > across ? middle.x : (left + right) / 2,
      (scale > down ? Math.max(middle.y, top + (height / 2 - 16) / scale) : (top + bottom) / 2 + 20 / scale) - strip / 2 / scale);
  }, [tree, move]);
  const fit = useCallback((smallest = 0) => {
    if (tree!.root) frame(nodesOf(tree!).filter(node => node.data.visible), tree!.root as TreeNode, 1.25, smallest);
  }, [tree, frame]);

  const nodeOf = useCallback((id: string | null) => nodesOf(tree!).find(node => node.data.id === (people[id ?? ''] && ownerOf(people, id!) || id)), [tree, people]);
  const showFold = useCallback(() => {
    const node = nodeOf(selected);
    setFold(!node ? '' : node.extendable ? 'Unfold branch' : node.insertedNodes.length ? 'Fold branch' : '');
  }, [nodeOf, selected]);

  useEffect(() => {
    if (!tree) return;
    finishFold.current();
    if (loaded.current !== people) {
      const [known, before] = [Object.keys(loaded.current ?? {}), shapesOf(tree)];
      throwOut(tree, known.filter(id => !everyone[id]), width.current / 2);
      load(tree, people, selected);
      // The first family has nobody to sprout from.
      if (known.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        dress(tree, people, selected, fileUrl);
        sprout(tree, people, before, known, family.current === everyone);
      }
      family.current = everyone;
    }
    loaded.current = people;
    open.current = selected;
    width.current = box.current!.clientWidth;
    const node = nodeOf(selected);
    if (node && !node.data.visible) {
      unfoldAll(tree);
      tree.render(tree.root as TreeNode);
    }
    dress(tree, people, selected, fileUrl);
    showFold();
    if (node) {
      const relations = kinOf(people, selected!);
      const near = nodesOf(tree).filter(other => other === node || (other.data.visible && relations.has(other.data.id)));
      frame(near, node, Math.max(.6, viewOf(tree).svg.node().__zoom.k), .5);
    } else fit(.6);
  }, [tree, people, everyone, selected, fileUrl, nodeOf, showFold, frame, fit]);

  // Names stay where they are when only the language changes.
  useEffect(() => {
    if (tree && loaded.current) dress(tree, loaded.current, open.current, fileUrl);
  }, [tree, fileUrl, language]);

  const toggleFold = () => {
    if (takeBack.current) return takeBack.current();
    finishFold.current();
    const node = nodeOf(selected)!;
    const visible = () => Object.fromEntries(Object.entries(people).filter(([id]) => nodesOf(tree!).some(each => each.data.visible && each.data.id === (ownerOf(people, id) ?? id))));
    const [known, before, place] = [Object.keys(visible()), shapesOf(tree!), { x: node.x, y: node.y }];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFolding = !node.extendable;
    node.click();
    showFold();
    const redraw = () => {
      finishFold.current = () => {};
      takeBack.current = null;
      renderAround(tree!, node, place);
      if (isFolding) {
        for (const element of elementsOf(tree!)) {
          const { source, target, data } = drawnAs(element) as unknown as { source?: TreeNode; target?: TreeNode; data: { visible?: boolean } };
          if (source && target ? !source.data.visible || !target.data.visible : !data.visible) element.remove();
        }
      }
      dress(tree!, people, selected, fileUrl);
      if (!isFolding && !still) {
        sprout(tree!, visible(), before, known, false);
        dress(tree!, people, selected, fileUrl);
      }
    };
    if (!isFolding || still) return redraw();

    const animations = drawBack(tree!, node.data.id);
    const last = Math.max(0, ...animations.map(animation => Number(animation.effect!.getComputedTiming().endTime)));
    const timer = setTimeout(redraw, last);
    finishFold.current = () => {
      clearTimeout(timer);
      redraw();
    };
    // Pressed again before the branch is gone: it turns around and comes back out.
    takeBack.current = () => {
      clearTimeout(timer);
      finishFold.current = () => {};
      takeBack.current = null;
      node.click();
      showFold();
      animations.forEach(animation => {
        animation.onfinish = () => {
          animation.cancel();
          (animation.effect as KeyframeEffect).target!.removeAttribute('pathLength');
        };
        animation.reverse();
      });
    };
  };
  const hovered = useRef<string | null>(null);
  const hover = (event: PointerEvent) => {
    const id = event.type === 'pointerleave' ? null : personAt(event.target);
    if (!tree || event.pointerType !== 'mouse' || event.buttons || id === hovered.current) return;
    hovered.current = id;
    trace(tree, people, id);
  };
  // A finger cannot hover, so holding it on someone does the same until it lets go.
  const holding = useRef({ timer: 0, x: 0, y: 0, shown: false });
  const hold = (event: PointerEvent) => {
    const { current } = holding;
    if (!tree || event.pointerType === 'mouse') return;
    if (event.type === 'pointermove') {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 8) clearTimeout(current.timer);
      return;
    }
    clearTimeout(current.timer);
    if (event.type !== 'pointerdown') return current.shown ? trace(tree, people, null) : undefined;
    const id = event.isPrimary ? personAt(event.target) : null;
    // A second finger is there to zoom.
    if (!event.isPrimary && current.shown) trace(tree, people, null);
    Object.assign(current, {
      x: event.clientX, y: event.clientY, shown: false,
      timer: id ? window.setTimeout(() => {
        current.shown = true;
        trace(tree, people, id);
      }, 350) : 0,
    });
  };
  const click = (event: MouseEvent) => {
    if (holding.current.shown) {
      holding.current.shown = false;
      return;
    }
    if (tree) trace(tree, people, null);
    onSelect(personAt(event.target));
  };
  const press = (event: KeyboardEvent) => {
    const id = personAt(event.target);
    if (!id || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onSelect(id);
  };
  /** Where the last press on a zoom button leads, so that quick presses add up instead of cutting each other short. */
  const zooming = useRef({ scale: 1, until: 0 });
  const zoomBy = (factor: number) => {
    const { svg, zoom } = viewOf(tree!);
    const now = svg.node().__zoom;
    const { width, height } = svg.node().getBoundingClientRect();
    const scale = (performance.now() < zooming.current.until ? zooming.current.scale : now.k) * factor;
    zooming.current = { scale, until: performance.now() + 300 };
    const [x, y] = [(width / 2 - now.x) / now.k, (height / 2 - now.y) / now.k];
    zoom.transform(svg.transition().duration(300), now.translate(x, y).scale(scale / now.k).translate(-x, -y));
  };

  return (
    <>
      <div className="tree" onClick={click} onKeyDown={press} onPointerOver={hover} onPointerLeave={hover}
        onPointerDown={hold} onPointerMove={hold} onPointerUp={hold} onPointerCancel={hold} onContextMenu={event => { if (holding.current.timer) event.preventDefault(); }}><div ref={box} /></div>
      {tree && (
        <div className="zoom">
          {fold && <button onClick={toggleFold}>{t(fold)}</button>}
          <button data-zoom aria-label={t('Zoom out')} onClick={() => zoomBy(1 / 1.3)}>−</button>
          <button data-zoom aria-label={t('Zoom in')} onClick={() => zoomBy(1.3)}>+</button>
          <button data-zoom onClick={() => fit()}>{t('Fit')}</button>
        </div>
      )}
    </>
  );
}
