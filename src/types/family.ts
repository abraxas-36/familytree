export type FileKind = 'photo' | 'document' | 'certificate';

export interface FamilyFile {
  id: string;
  thumb?: string;
  kind: FileKind;
  type: string;
  size: number;
  title: string;
  date: string;
}

export interface WebLink {
  title: string;
  /** Such as a role, or the years someone worked there. */
  note: string;
  url: string;
}

export type ParentAs = 'mother' | 'father';

export interface Person {
  /** Missing for people. A pet's parents are its owners. */
  kind?: 'pet';
  /** The full name. */
  name: string;
  /** The end of the full name. Missing until someone saves it; read it through lastNameOf(). */
  lastName?: string;
  birthName: string;
  /** Missing until someone chooses it; read it through parentAsOf(). A partner without children is asked whether they are a woman or a man. */
  parentAs?: ParentAs;
  /** Free text, because family dates are often partial: "1932", "June 1954". */
  born: string;
  died: string;
  birthplace: string;
  notes: string;
  /** At most two ids. Children and siblings are derived from this. */
  parents: string[];
  /** Stored on either side of the couple; read it through partnersOf(). */
  partners: string[];
  /** The subset of partners that are separated or divorced. */
  former: string[];
  portrait?: string;
  /** The photo the portrait was made from, so that deleting one deletes both. */
  portraitOf?: string;
  files: FamilyFile[];
  links?: WebLink[];
  sample?: boolean;
}

export type People = Record<string, Person>;

export interface Tree {
  people: People;
}

/** People to write, by id. null deletes the person. */
export type Changes = Record<string, Person | null>;
