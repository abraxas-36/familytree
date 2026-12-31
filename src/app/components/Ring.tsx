import type { Person } from '@/types/family';
import { initialsOf } from '@/utils/family';
import { PAW } from './TreeCanvas';

/** Someone as they are drawn on the tree: a photo, a paw or initials. */
export default function Ring({ person, fileUrl }: { person: Person; fileUrl: (id: string) => string }) {
  return (
    <span className="node">
      {/* eslint-disable-next-line @next/next/no-img-element -- private files, already scaled down on upload */}
      {person.portrait ? <img src={fileUrl(person.portrait)} alt="" />
        : !person.kind ? initialsOf(person) : <svg viewBox="-20 -20 40 40" aria-hidden="true">{PAW.map(([cx, cy, rx, ry]) => <ellipse key={cx} {...{ cx, cy, rx, ry }} />)}</svg>}
    </span>
  );
}
