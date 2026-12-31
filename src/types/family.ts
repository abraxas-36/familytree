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

export interface Person {
  name: string;
  birthName: string;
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
  files: FamilyFile[];
  sample?: boolean;
}

export type People = Record<string, Person>;

export interface Tree {
  people: People;
}

/** People to write, by id. null deletes the person. */
export type Changes = Record<string, Person | null>;
