// The Lanternkeeper — hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/ (open game/index.html in a
// desktop browser; it needs no network and no build). This program hands it
// in: it copies game/ and screenshots/ into the output directory and writes
// dossier.json there with the vendored make.fun library, exactly as the
// bounty's scorer will rebuild it.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// (In the grader's container the output directory is /output and
// MAKEFUN_OUTPUT_DIR is unset.)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's own caps for this bounty: the dossier text budget, at most 4
// screenshots of at most 256 KiB each, and game/ held to 993 entries and
// 48 MiB so the whole output stays inside the platform's 1,000-entry cap.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    // The refusal names the cap or file at fault; a local run is where the
    // maker reads it, since the grader keeps a run's output to itself.
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
