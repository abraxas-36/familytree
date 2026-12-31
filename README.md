# Thum family tree

An interactive family tree in black and white. Drag to move, scroll to zoom, and open anyone to see
their details, relatives, photos, documents and certificates.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. In this mode the app only listens on your own computer, so it needs no password.

The tree starts with placeholder relatives. Open one to rename it or remove it, or clear them all at once.

## Your family's data stays out of Git

People, accounts and uploads are saved in the `data` folder, which Git ignores. **To back up the family, copy that folder.**
Photos can be JPEG, PNG, WebP or GIF. Documents and certificates can also be PDF, text, CSV or Markdown. The limit is 32 MB a file.

## Put it on a server

Copy `.env.local.example` to `.env.local` and set `FAMILY_PASSWORD`. Then:

```bash
npm run build
npm start
```

Then open the site and join **before you give anyone else the family password: the first account becomes the owner**.
On the Account page, choose who you are on the tree.

- Relatives join with the family password, their name, their email and a password of their own.
  They see nothing until the owner confirms who they are on the tree.
- They can add straight away to themselves, their partner, parents, children, brothers and sisters, grandparents and
  great-grandparents, grandchildren and great-grandchildren, aunts and uncles, great-aunts and great-uncles, nieces and
  nephews, first and second cousins, their parents' first cousins, step-parents, step-siblings and stepchildren, and the pets of all of these.
- Everything else waits for the owner on the Account page. So does removing a person, a family link, or a file from
  someone else's profile, and linking people in a way that would bring more relatives within reach.
- Everyone who is confirmed can see the whole tree and its files.

The site sends no email. Someone who forgets their password joins again after the owner removes their account.

Without a family password the server refuses to show anything. It must be reached over HTTPS, and its disk must be
permanent, so hosts that wipe the disk (such as Vercel) will lose the data. Set `DATA_DIR` to keep the data elsewhere.

## Working on the code

- [js_family_tree](https://github.com/BenPortner/js_family_tree) arranges and draws the tree. `src/utils/graph.ts` turns the family into the data it reads.
- `src/utils/family.ts` works out who is related to whom.
- `src/utils/permissions.ts` decides what a relative may change without approval.
- `npm test`, `npm run lint` and `npx tsc --noEmit` check it.
- `npm run build:hosted` builds the same interface as a private claude.ai page, from `hosted/`.

Based on an open-source family tree by its original authors; see [LICENSE](./LICENSE).
js_family_tree is licensed under GPL-3.0. If you give a built copy of this app to someone else, the GPL's terms apply to that copy.
Set in Familjen Grotesk, under the [SIL Open Font License](./src/app/fonts/familjen-grotesk-LICENSE.txt).
