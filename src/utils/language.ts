import type { ParentAs } from '@/types/family';

export type Language = 'en' | 'de';

/** Everything the interface says, in English and German. {0} and {1} stand for names and numbers. */
const GERMAN = {
  ' and ': ' und ',
  '{0} file added.': '{0} Datei hinzugefügt.',
  '{0} files added.': '{0} Dateien hinzugefügt.',
  '{0}: choose from a calendar': '{0}: aus einem Kalender wählen',
  'A web address, such as https://example.com': 'Eine Webadresse, zum Beispiel https://example.com',
  'Add a child of {0}': 'Kind von {0} hinzufügen',
  'Add a parent of {0}': 'Elternteil von {0} hinzufügen',
  'Add a partner of {0}': 'Partner von {0} hinzufügen',
  'Add a person': 'Person hinzufügen',
  'Add a pet of {0}': 'Haustier von {0} hinzufügen',
  'Add a photo': 'Foto hinzufügen',
  'Add a relative': 'Verwandte hinzufügen',
  'Add a step-parent of {0}': 'Stiefelternteil von {0} hinzufügen',
  'Add a step-sibling of {0}': 'Stiefgeschwister von {0} hinzufügen',
  'Add certificates': 'Urkunden hinzufügen',
  'Add documents': 'Dokumente hinzufügen',
  'Add link': 'Link hinzufügen',
  'Add one person, then grow the tree from them: parents, partners, children and siblings.':
    'Füge eine Person hinzu und lass den Stammbaum von ihr aus wachsen: Eltern, Partner, Kinder und Geschwister.',
  'Add person': 'Person hinzufügen',
  'Add photos': 'Fotos hinzufügen',
  'Add the first person': 'Erste Person hinzufügen',
  'Add the step-parent first. A step-sibling is their child.': 'Füge zuerst den Stiefelternteil hinzu. Stiefgeschwister sind dessen Kinder.',
  'Add to tree': 'Hinzufügen',
  'Adding {0} of {1}…': '{0} von {1} wird hinzugefügt…',
  'b. {0}': '* {0}',
  Birthplace: 'Geburtsort',
  Born: 'Geboren',
  Cancel: 'Abbrechen',
  Certificates: 'Urkunden',
  'Change the name': 'Namen ändern',
  'Choose from a calendar': 'Aus einem Kalender wählen',
  'Clear them all': 'Alle entfernen',
  Close: 'Schließen',
  Current: 'Aktuell',
  'd. {0}': '† {0}',
  Date: 'Datum',
  Delete: 'Löschen',
  'Delete {0}': '{0} löschen',
  'Delete?': 'Löschen?',
  'Delete for good?': 'Endgültig löschen?',
  'Deleted {0}.': '{0} gelöscht.',
  Died: 'Gestorben',
  Documents: 'Dokumente',
  'Edit details': 'Angaben bearbeiten',
  Everyone: 'Alle',
  Family: 'Familie',
  'Family and pets': 'Familie und Haustiere',
  'Filter by name': 'Nach Namen filtern',
  'Find someone': 'Person suchen',
  'First name': 'Vorname',
  Fit: 'Einpassen',
  'Fold branch': 'Zweig einklappen',
  Former: 'Früher',
  'Full size': 'Volle Größe',
  'it is over the 32 MB limit': 'die Datei ist größer als 32 MB',
  'June 1954': 'Juni 1954',
  Language: 'Sprache',
  'Last name': 'Nachname',
  'Last name at birth, if different': 'Falls abweichend',
  'Link a partner': 'Partner verknüpfen',
  'Link someone already in the tree': 'Jemanden aus dem Stammbaum verknüpfen',
  'Loading the family…': 'Familie wird geladen…',
  'Make larger': 'Vergrößern',
  'Make smaller': 'Verkleinern',
  'Maiden name': 'Geburtsname',
  'MM-DD-YYYY or year': 'MM-TT-JJJJ oder Jahr',
  'Mother or father': 'Mutter oder Vater',
  'Woman or man': 'Frau oder Mann',
  Name: 'Name',
  'No last names yet.': 'Noch keine Nachnamen.',
  'No maiden names yet. Add one with Edit details.': 'Noch keine Geburtsnamen. Trage einen unter „Angaben bearbeiten“ ein.',
  'No one matches that.': 'Niemand gefunden.',
  None: 'Niemand',
  'Not added. {0}.': 'Nicht hinzugefügt. {0}.',
  'Open file': 'Datei öffnen',
  'Other owner': 'Weiterer Besitzer',
  'Other parent': 'Anderer Elternteil',
  Owners: 'Besitzer',
  Parents: 'Eltern',
  Partners: 'Partner',
  Password: 'Passwort',
  'Person details': 'Angaben zur Person',
  Photos: 'Fotos',
  'Placeholder relatives. Open one to rename or remove them.': 'Beispielverwandte. Öffne jemanden, um die Person umzubenennen oder zu entfernen.',
  'Portrait of {0}': 'Porträt von {0}',
  'Portrait updated.': 'Porträt aktualisiert.',
  'Remove all placeholders?': 'Alle Beispiele entfernen?',
  'Remove for good?': 'Endgültig entfernen?',
  'Remove for good, with {0} file?': 'Endgültig entfernen, mit {0} Datei?',
  'Remove for good, with {0} files?': 'Endgültig entfernen, mit {0} Dateien?',
  'Remove from tree': 'Aus dem Stammbaum entfernen',
  'Remove link {0}': 'Link {0} entfernen',
  'Role or years': 'Aufgabe oder Jahre',
  'Role or years, if any': 'Aufgabe oder Jahre, falls bekannt',
  Save: 'Speichern',
  'Save name': 'Namen speichern',
  'Save or cancel your changes first.': 'Speichere deine Änderungen zuerst oder brich sie ab.',
  'Saving…': 'Wird gespeichert…',
  'Sign in to claude.ai to open this family tree.': 'Melde dich bei claude.ai an, um diesen Stammbaum zu öffnen.',
  'Start with yourself': 'Beginne mit dir selbst',
  'Status with {0}': 'Beziehung zu {0}',
  Story: 'Geschichte',
  Text: 'Text',
  'That did not save: {0}': 'Das wurde nicht gespeichert: {0}',
  'The family cannot be reached yet. Still trying…': 'Die Familie ist noch nicht erreichbar. Neuer Versuch…',
  'the file': 'Die Datei',
  'the picture could not be read': 'das Bild konnte nicht gelesen werden',
  'The portrait was not changed: {0}': 'Das Porträt wurde nicht geändert: {0}',
  'the server answered {0}': 'der Server antwortete mit {0}',
  'The server could not be reached.': 'Der Server ist nicht erreichbar.',
  'The tree stopped updating: {0}': 'Der Stammbaum wird nicht mehr aktualisiert: {0}',
  Title: 'Titel',
  'Title or workplace': 'Titel oder Arbeitsplatz',
  'Unfold branch': 'Zweig ausklappen',
  'Unlink {0}': 'Verknüpfung mit {0} lösen',
  Untitled: 'Ohne Titel',
  'use a JPEG, PNG, WebP or GIF picture': 'verwende ein Bild als JPEG, PNG, WebP oder GIF',
  'use a PDF, a picture or a text file': 'verwende ein PDF, ein Bild oder eine Textdatei',
  'Use as portrait': 'Als Porträt verwenden',
  'Use MM-DD-YYYY, such as 05-12-1932, or only the year.': 'Bitte als MM-TT-JJJJ angeben, zum Beispiel 05-12-1932, oder nur das Jahr.',
  'Web address': 'Webadresse',
  Websites: 'Websites',
  'Websites and work': 'Websites und Beruf',
  'Zoom in': 'Vergrößern',
  'Zoom out': 'Verkleinern',

  // Accounts and approvals, with the messages the server sends.
  '{0}: add {1}': '{0}: {1} hinzufügen',
  '{0}: remove {1}': '{0}: {1} entfernen',
  Account: 'Konto',
  'Add certificate: {0}': 'Urkunde hinzufügen: {0}',
  'Add document: {0}': 'Dokument hinzufügen: {0}',
  'Add photo: {0}': 'Foto hinzufügen: {0}',
  'Add this person to the tree': 'Diese Person zum Stammbaum hinzufügen',
  'Add this pet to the tree': 'Dieses Haustier zum Stammbaum hinzufügen',
  'Almost there': 'Fast geschafft',
  'Another account is already connected to that person.': 'Mit dieser Person ist schon ein anderes Konto verbunden.',
  Approve: 'Freigeben',
  'Approve ({0})': 'Freigeben ({0})',
  'Back to the tree': 'Zurück zum Stammbaum',
  blank: 'leer',
  'Changes waiting for approval': 'Änderungen, die auf Freigabe warten',
  'Choose someone on the tree': 'Person im Stammbaum wählen',
  'Choose who this is first.': 'Wähle zuerst, wer das ist.',
  'Choose your own password': 'Eigenes Passwort wählen',
  'Choose your own password, not the family one.': 'Wähle ein eigenes Passwort, nicht das der Familie.',
  Decline: 'Ablehnen',
  Email: 'E-Mail',
  'Family members': 'Familienmitglieder',
  'Family password': 'Familienpasswort',
  'Fill in every field.': 'Fülle alle Felder aus.',
  'Fill in your name and email.': 'Gib deinen Namen und deine E-Mail-Adresse an.',
  'I already have an account': 'Ich habe schon ein Konto',
  'it does not fit the tree as it is now. Reload the page and try again': 'es passt nicht mehr zum aktuellen Stammbaum. Lade die Seite neu und versuche es noch einmal',
  'Join the family': 'Der Familie beitreten',
  'Join with the family password': 'Mit dem Familienpasswort beitreten',
  'My profile': 'Mein Profil',
  'New portrait': 'Neues Porträt',
  'No single match on the tree. Choose who they are, or add them to the tree first.': 'Keine eindeutige Übereinstimmung im Stammbaum. Wähle, wer das ist, oder füge die Person zuerst hinzu.',
  'nobody on the tree': 'niemand im Stammbaum',
  'Nobody is waiting.': 'Niemand wartet.',
  'Nothing is waiting.': 'Nichts wartet.',
  'On the tree': 'Im Stammbaum',
  'People asking to join': 'Beitrittsanfragen',
  'Remove account': 'Konto entfernen',
  'Remove from the tree, with all their files': 'Aus dem Stammbaum entfernen, mit allen Dateien',
  'Remove the portrait': 'Porträt entfernen',
  'Remove this account?': 'Dieses Konto entfernen?',
  'Rename {0} to {1}': '{0} umbenennen in {1}',
  'Sent for approval. It appears on the tree once it is approved.': 'Zur Freigabe gesendet. Es erscheint im Stammbaum, sobald es freigegeben ist.',
  'Sign in': 'Anmelden',
  'Sign out': 'Abmelden',
  'Someone who forgets their password can join again after you remove their account. Their place on the tree stays.': 'Wer sein Passwort vergisst, kann neu beitreten, nachdem du das Konto entfernt hast. Der Platz im Stammbaum bleibt.',
  'Thank you, {0}. Your place on the family tree is being confirmed. Come back later and this page will show the tree.': 'Danke, {0}. Dein Platz im Stammbaum wird gerade bestätigt. Komm später wieder, dann zeigt diese Seite den Stammbaum.',
  'That email already has an account. Sign in instead.': 'Für diese E-Mail-Adresse gibt es schon ein Konto. Melde dich stattdessen an.',
  'That email or password is not right.': 'E-Mail-Adresse oder Passwort stimmt nicht.',
  'That family password is not right.': 'Das Familienpasswort stimmt nicht.',
  'That has changed or is already dealt with. Reload the page.': 'Das hat sich geändert oder ist schon erledigt. Lade die Seite neu.',
  'This looks like the person below. Check that it is really them.': 'Das sieht nach der Person unten aus. Prüfe, ob sie es wirklich ist.',
  'This no longer fits the tree. Decline it, and ask them to make the change again.': 'Das passt nicht mehr zum Stammbaum. Lehne es ab und bitte darum, die Änderung noch einmal zu machen.',
  'Too many tries. Wait 15 minutes, then try again.': 'Zu viele Versuche. Warte 15 Minuten und versuche es dann noch einmal.',
  'Use at least 8 characters for your own password.': 'Dein eigenes Passwort braucht mindestens 8 Zeichen.',
  Website: 'Website',
  'You on the tree': 'Du im Stammbaum',
  'Your full name': 'Dein vollständiger Name',

  // What people are to each other. relation() adds "Great-".
  'Aunt or uncle': 'Tante oder Onkel',
  Child: 'Kind',
  Cousin: 'Cousin oder Cousine',
  'Family pet': 'Haustier',
  Father: 'Vater',
  'Former partner': 'Ex-Partner',
  Grandchild: 'Enkelkind',
  Grandfather: 'Großvater',
  Grandmother: 'Großmutter',
  Grandparent: 'Großelternteil',
  'Half-sibling': 'Halbgeschwister',
  Man: 'Mann',
  Mother: 'Mutter',
  'Niece or nephew': 'Nichte oder Neffe',
  Owner: 'Besitzer',
  Parent: 'Elternteil',
  Partner: 'Partner',
  Pet: 'Haustier',
  Sibling: 'Geschwister',
  'Step-parent': 'Stiefelternteil',
  'Step-sibling': 'Stiefgeschwister',
  Stepchild: 'Stiefkind',
  Stepfather: 'Stiefvater',
  Stepmother: 'Stiefmutter',
  Woman: 'Frau',
};
export type Text = keyof typeof GERMAN;

const KEY = 'family-tree-language';
let language: Language = 'en';
const listeners = new Set<() => void>();

export function chooseLanguage(next: Language) {
  language = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch { /* storage can be switched off; the choice then lasts until the page closes */ }
  listeners.forEach(listener => listener());
}

/** The first page is always English, as the server prepared it. The saved choice follows as soon as it is on screen. */
export function onLanguage(listener: () => void) {
  listeners.add(listener);
  try {
    if (language === 'en' && localStorage.getItem(KEY) === 'de') chooseLanguage('de');
  } catch { /* as above */ }
  return () => { listeners.delete(listener); };
}

export const currentLanguage = () => language;

export const t = (text: Text, ...values: (string | number)[]): string =>
  (language === 'de' && GERMAN[text] || text).replace(/\{(\d)\}/g, (_, i) => String(values[i]));

const capital = (word: string) => word[0].toUpperCase() + word.slice(1).toLowerCase();

/** What someone is to the open person, such as "Great-grandparent", as mother or father when that is known. */
export function relation(role: string, parentAs?: ParentAs): string {
  const known = parentAs ? capital(role.replace(/-?parent$/i, parentAs)) : role;
  if (language === 'en') return known;
  const greats = known.match(/great-/gi)?.length ?? 0;
  const word = t(capital(known.replace(/great-/gi, '')) as Text);
  if (!greats) return word;
  // Urgroßmutter and Urenkelkind, but Großtante and then Urgroßtante.
  const prefix = /aunt|niece/i.test(known) ? 'Ur'.repeat(greats - 1) + 'Groß' : 'Ur'.repeat(greats);
  return word.split(' oder ').map(each => capital(prefix + each)).join(' oder ');
}
