import type { Person } from '@/types/family';

/** Nothing at all when there is no photo: the design has no placeholders. */
export default function Portrait({ person, fileUrl }: { person: Person; fileUrl: (id: string) => string }) {
  if (!person.portrait) return null;
  // eslint-disable-next-line @next/next/no-img-element -- private files, already scaled down on upload
  return <img className="portrait" src={fileUrl(person.portrait)} alt="" draggable={false} />;
}
