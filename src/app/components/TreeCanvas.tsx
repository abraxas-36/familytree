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
  zoom: { scaleBy(on: unknown, k: number): void; transform(on: unknown, to: Transform): void; clickDistance(pixels: number): void; interpolate(between: (from: number[], to: number[]) => (at: number) => number[]): void };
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
const raise = (line: Element) => line.parentElement!.querySelector(':scope > g')?.before(line);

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
  Object.assign(origin, before.get(origin.data.id) ?? { x: 0, y: 0 });
  tree.render(origin);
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

    element.querySelectorAll('image, .paw, .initials, .name-bar').forEach(old => old.remove());
    if (person.portrait) {
      element.querySelector('circle')!.after(svgElement('image', {
        href: fileUrl(person.portrait), x: -radius, y: -radius, width: radius * 2, height: radius * 2, preserveAspectRatio: 'xMidYMid slice',
        style: `clip-path: circle(${radius - 2}px)`,
      }));
    } else if (person.kind) {
      element.querySelector('circle')!.after(...PAW.map(([cx, cy, rx, ry]) => svgElement('ellipse', { class: 'paw', cx, cy, rx, ry, transform: 'scale(1.4)' })));
    } else {
      element.querySelector('circle')!.after(svgElement('text', { class: 'initials', y: 12 }, initialsOf(person)));
    }

    // Names longer than one line break at the space nearest the middle.
    const middle = name.length / 2;
    const spaces = [...name.matchAll(/\s/g)].map(match => match.index).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    const lines = name.length > (person.kind ? 9 : 16) && spaces.length ? [name.slice(0, spaces[0]), name.slice(spaces[0] + 1)] : [name];
    const label = element.querySelector<SVGTextElement>('.node-label')!;
    label.replaceChildren(
      ...lines.map((line, i) => svgElement('tspan', { x: 0, y: radius + 24 + i * LINE, class: 'name' }, line)),
      ...[role || lifespan(person)].filter(Boolean).map(line => svgElement('tspan', { x: 0, y: radius + 26 + lines.length * LINE }, line)),
    );
    // Behind the name: black for the open person, otherwise white, so that a line to a child does not run through it.
    if (id === open || !person.kind) {
      const { x, y, width, height } = label.getBBox();
      const edge = id === open ? 8 : 3;
      label.before(svgElement('rect', { class: 'name-bar', x: x - edge, y: y - 5, width: width + 2 * edge, height: height + 10 }));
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
const LONGEST = 2;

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

/** Before a branch folds away, its lines draw back into the person it hangs from, and everyone on it goes as the line leaves them. Returns how long that takes. */
function drawBack(tree: FamilyTree, id: string): number {
  const away = new Map([[id, 0]]);
  const lines = spread(linksOf(tree).filter(({ source, target }) => !source.data.visible || !target.data.visible), away);
  const farthest = Math.max(1, ...away.values());
  const time = Math.min(farthest / SPEED * 700, 800);
  const until = (distance: number) => (1 - distance / farthest) * time;
  for (const { path, up, start, length } of lines) {
    const timing = { delay: until(start + length), duration: length / farthest * time, fill: 'both' } as const;
    if (path.dataset.join) {
      path.animate({ opacity: [1, 0] }, timing);
      continue;
    }
    path.setAttribute('pathLength', '1');
    path.animate({ strokeDasharray: ['1', '1'], strokeDashoffset: [0, up ? -1 : 1] }, timing);
  }
  for (const element of elementsOf(tree)) {
    const { source, data } = drawnAs(element);
    if (source || data.type === 'union' || !away.get(data.id)) continue;
    const timing = { delay: until(away.get(data.id)!), duration: 200, easing: 'ease-in', fill: 'both' } as const;
    element.querySelectorAll(':scope > :not(.pet, .leash), .pet > *').forEach(part => part.animate({ scale: [1, 0] }, timing));
    element.querySelectorAll('.leash').forEach(leash => leash.animate({ opacity: [1, 0] }, timing));
  }
  return time + 200;
}

/** Fades something in or out in one place. The library would pile up everyone a filter shows or hides on one person. */
function fade(element: Element, place: Keyframe, shown: boolean) {
  element.animate([place, place], MOVE * 1.2);
  // Lines leave first and come last, because they would show through a circle that is half faded.
  const [delay, duration] = element.tagName === 'path' ? (shown ? [.75, .3] : [0, .15]) : (shown ? [.5, .5] : [.05, .45]);
  element.animate({ opacity: shown ? [0, 1] : [1, 0] }, { delay: MOVE * delay, duration: MOVE * duration, easing: 'ease-out', fill: shown ? 'backwards' : 'both' });
}

/** After a change, lines that only changed shape bend into their new one, and new lines sprout out of whoever was there before. A filter fades them instead. */
function sprout(tree: FamilyTree, people: People, before: Map<string, string>, known: string[], filtered = false, wait = MOVE * .85) {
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
  const grown = spread(fresh, away);
  const speed = Math.max(SPEED, Math.max(...away.values()) / LONGEST);
  for (const { path, source, target, up, start, length } of grown) {
    const shape = familyLine({ source, target });
    // The others have nearly made room by then.
    const timing = { delay: wait + start / speed * 1000, duration: length / speed * 1000, fill: 'backwards' } as const;
    path.animate({ d: [`path("${shape}")`, `path("${shape}")`] }, { duration: MOVE + timing.delay + timing.duration });
    if (path.dataset.join) {
      path.animate({ opacity: [0, 1] }, timing);
      continue;
    }
    path.setAttribute('pathLength', '1');
    path.animate({ strokeDasharray: ['1', '1'], strokeDashoffset: [up ? -1 : 1, 0] }, timing).onfinish = () => path.removeAttribute('pathLength');
  }

  Object.keys(people).filter(id => !known.includes(id)).forEach(id => {
    const arrival = wait + (away.get(ownerOf(people, id) ?? id) ?? 0) / speed * 1000;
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
    finishFold.current();
    const node = nodeOf(selected)!;
    const visible = () => Object.fromEntries(Object.entries(people).filter(([id]) => nodesOf(tree!).some(each => each.data.visible && each.data.id === (ownerOf(people, id) ?? id))));
    const [known, before, { x, y }] = [Object.keys(visible()), shapesOf(tree!), node];
    const places = new Map(nodesOf(tree!).filter(each => each.data.visible).map(each => [each, each.x - x]));
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFolding = !node.extendable;
    node.click();
    showFold();
    const finish = () => {
      clearTimeout(timer);
      finishFold.current = () => {};
      tree!.render(node);
      if (isFolding) {
        for (const element of elementsOf(tree!)) {
          const { source, target, data } = drawnAs(element) as unknown as { source?: TreeNode; target?: TreeNode; data: { visible?: boolean } };
          if (source && target ? !source.data.visible || !target.data.visible : !data.visible) element.remove();
        }
      }
      dress(tree!, people, selected, fileUrl);
      if (!isFolding && !still) {
        const makesRoom = [...places].some(([each, from]) => Math.abs(each.x - node.x - from) > 20);
        sprout(tree!, visible(), before, known, false, makesRoom ? undefined : 100);
        dress(tree!, people, selected, fileUrl);
      }
      const { svg, zoom } = viewOf(tree!);
      zoom.transform(svg.transition().duration(still ? 0 : MOVE), svg.node().__zoom.translate(x - node.x, y - node.y));
    };
    const timer = setTimeout(finish, isFolding && !still ? drawBack(tree!, node.data.id) : 0);
    finishFold.current = finish;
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
  const zoomBy = (scale: number) => viewOf(tree!).zoom.scaleBy(viewOf(tree!).svg.transition().duration(200), scale);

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
