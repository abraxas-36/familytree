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

People and uploads are saved in the `data` folder, which Git ignores. **To back up the family, copy that folder.**
Photos can be JPEG, PNG, WebP or GIF. Documents and certificates can also be PDF, text, CSV or Markdown. The limit is 32 MB a file.

## Put it on a server

Copy `.env.local.example` to `.env.local` and set `FAMILY_PASSWORD`. Then:

```bash
npm run build
npm start
```

Without a password the server refuses to show anything. It must be reached over HTTPS, and its disk must be
permanent, so hosts that wipe the disk (such as Vercel) will lose the data. Set `DATA_DIR` to keep the data elsewhere.

## Working on the code

- [js_family_tree](https://github.com/BenPortner/js_family_tree) arranges and draws the tree. `src/utils/graph.ts` turns the family into the data it reads.
- `src/utils/family.ts` works out who is related to whom.
- `npm test`, `npm run lint` and `npx tsc --noEmit` check it.
- `npm run build:hosted` builds the same interface as a private claude.ai page, from `hosted/`.

Based on an open-source family tree by its original authors; see [LICENSE](./LICENSE).
js_family_tree is licensed under GPL-3.0. If you give a built copy of this app to someone else, the GPL's terms apply to that copy.
Set in Familjen Grotesk, under the [SIL Open Font License](./src/app/fonts/familjen-grotesk-LICENSE.txt).
