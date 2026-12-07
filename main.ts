// Derby Days: Cup Run — main.ts
// The hand-in program (Node 22, standard library only). It copies this
// repository's game/ and screenshots/ into the grader's output directory and
// writes /output/dossier.json with buildDossier from the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES, DossierError, GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES, buildDossier, type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) cpSync(from, to);
  }
}

mkdirSync(outDir, { recursive: true });
copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
if (existsSync(join(repoRoot, 'screenshots'))) {
  copyTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// rest refuse an entry the scorer would refuse anyway (too many screenshots
// or one too big; too many files or bytes under game/; a path too long).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

try {
  const dossier = buildDossier(outDir, caps);
  if (Buffer.byteLength(dossier, 'utf8') > DOSSIER_MAX_BYTES) {
    throw new Error(`dossier is ${Buffer.byteLength(dossier, 'utf8')} bytes, over the ${DOSSIER_MAX_BYTES} cap`);
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`wrote ${join(outDir, 'dossier.json')} (${Buffer.byteLength(dossier, 'utf8')} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(listRefusals(outDir, caps, err));
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// Every refusal buildDossier would make of the output directory, one line
// each. buildDossier stops at its first refusal; this lists them all so a
// local run shows everything to fix at once.
function listRefusals(dir: string, caps: DossierCaps, first: DossierError): string {
  const lines: string[] = [`dossier: ${first.message}`];
  const gameDir = join(dir, 'game');
  const indexHtml = join(gameDir, 'index.html');
  if (existsSync(indexHtml) && statSync(indexHtml).size > INDEX_HTML_MAX_BYTES) {
    lines.push(`dossier cap: game/index.html is ${statSync(indexHtml).size} bytes, over ${INDEX_HTML_MAX_BYTES}`);
  }
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir)) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) {
        lines.push(`dossier cap: screenshots/${name} is ${size} bytes, over ${caps.screenshots.max_bytes}`);
      }
    }
  }
  const countFiles = (d: string): number => {
    let n = 0;
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      n += 1;
      if (entry.isDirectory()) n += countFiles(join(d, entry.name));
    }
    return n;
  };
  if (existsSync(gameDir)) {
    const n = countFiles(gameDir);
    if (n > caps.game_max_files) lines.push(`dossier cap: game/ holds ${n} files, over ${caps.game_max_files}`);
    const indexBytes = existsSync(indexHtml) ? readFileSync(indexHtml).length : 0;
    void indexBytes;
  }
  return lines.join('\n');
}
