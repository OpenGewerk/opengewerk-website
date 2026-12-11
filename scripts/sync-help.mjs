// Copies the quick guides and the manual from a checkout of opengewerk into
// src/hilfe (#269 of opengewerk), or from a checkout of opengewerk-haustechnik
// into src/hilfe-haustechnik (#631 of opengewerk-haustechnik). The help ships
// with the application and is read there without a network; these pages are
// a copy of the same files for whoever has no instance at hand, so the
// application is the source and this is run after a change there:
//
//   node scripts/sync-help.mjs ../opengewerk
//   node scripts/sync-help.mjs ../opengewerk-haustechnik haustechnik
//
// Files that are gone there are removed here, and the script names every file
// it changed.
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const checkout = process.argv[2];
// Which application the texts are of: the craft software without a second
// argument, the one for buildings with "haustechnik".
const application = process.argv[3] ?? '';

if (!checkout || !existsSync(join(checkout, 'packages/web/help')) || !['', 'haustechnik'].includes(application)) {
  console.error(
    'Aufruf: node scripts/sync-help.mjs <Pfad zu einem Checkout von opengewerk>, oder mit einem Checkout von opengewerk-haustechnik und dahinter haustechnik',
  );
  process.exit(1);
}

const folders = { guides: 'kurzanleitungen', manual: 'handbuch' };

// The checkout has to be of the application the texts are for: one of the
// other would replace the help of this one and take out its other texts.
const expected = application === '' ? 'opengewerk' : `opengewerk-${application}`;
const named = existsSync(join(checkout, 'package.json'))
  ? JSON.parse(readFileSync(join(checkout, 'package.json'), 'utf8')).name
  : undefined;

if (named !== expected) {
  console.error(`${checkout} ist kein Checkout von ${expected}, sein package.json nennt ${named ?? 'keinen Namen'}.`);
  process.exit(1);
}

// Only what really lies in the checkout is copied: no link, to a folder or a
// file, brings in what stands somewhere else on the machine. A link stops the
// script before it copies anything.
const home = realpathSync(checkout);

function inCheckout(path, kind) {
  const stat = lstatSync(path);
  const fits = kind === 'folder' ? stat.isDirectory() : stat.isFile();
  const inside = relative(home, realpathSync(path));

  if (!fits || stat.isSymbolicLink() || inside.startsWith('..') || isAbsolute(inside)) {
    console.error(`${path} ist kein ${kind === 'folder' ? 'Ordner' : 'Text'} im Checkout, sondern ein Link oder etwas anderes.`);
    process.exit(1);
  }
}

for (const from of Object.keys(folders)) {
  const source = join(checkout, 'packages/web/help', from);
  inCheckout(source, 'folder');
  for (const name of readdirSync(source).filter((entry) => entry.endsWith('.md'))) {
    inCheckout(join(source, name), 'file');
  }
}

// The texts of this website, wherever the script is called from: anchored at
// the script, as check-links.mjs anchors its dist.
const help = fileURLToPath(new URL(application === '' ? '../src/hilfe/' : `../src/hilfe-${application}/`, import.meta.url));

for (const [from, to] of Object.entries(folders)) {
  const source = join(checkout, 'packages/web/help', from);
  const target = join(help, to);
  mkdirSync(target, { recursive: true });
  const wanted = readdirSync(source).filter((name) => name.endsWith('.md'));

  for (const name of wanted) {
    const before = existsSync(join(target, name)) ? readFileSync(join(target, name), 'utf8') : null;
    copyFileSync(join(source, name), join(target, name));
    if (before !== readFileSync(join(target, name), 'utf8')) console.log(`geändert: ${to}/${name}`);
  }

  for (const name of readdirSync(target)) {
    if (!wanted.includes(name)) {
      rmSync(join(target, name));
      console.log(`entfernt: ${to}/${name}`);
    }
  }
}
