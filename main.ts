// SAPUAN's entry program (Node 22, standard library only). It hands in the game as it stands: game/
// (static files, index.html at its root, nothing fetched over the network) and the screenshots
// beside it are copied to the output folder, and dossier.json is written there by the vendored
// make.fun library. Nothing here reads the clock, the host or a random source, so two runs write
// the same bytes.
//   node serve.ts                              play it on http://localhost:8080
//   MAKEFUN_OUTPUT_DIR=out node main.ts        build the hand-in locally

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's limits for this bounty: four screenshots of at most 256 KiB, a game folder of at
// most 993 entries and 48 MiB, paths of at most 1000 bytes, and the dossier's text budget.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: dossier refused - ${err.message}`);
  process.exitCode = 1;
}
