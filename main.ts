// Token Launch Radar — entry program, rewritten in this session.
//
// What this file does, in five stages:
//   1. Find the sealed snapshot: a directory holding snapshot.json, or the
//      file itself. The snapshot is DefiLlama protocol data frozen on
//      2026-11-14: 758 protocols at or above $50M TVL, 40 on the watchlist.
//   2. Score it with the model in lib/model.ts. The model ranks only
//      protocols that record no token — no market cap, no CoinGecko id,
//      no symbol — and that are not a wrapped, staked or bridged product
//      of a token that trades. "Records no token" is a statement about
//      the record, not proof a token does not exist.
//   3. Check the board before writing anything the gate would refuse:
//      every watchlist slug covered, ranks 1..n, values in descending
//      order, and a farm plan of 3–12 steps on every row.
//   4. Write the outputs: board.json, data.js for the dashboard, a copy
//      of dashboard/ and screenshots/, and finally dossier.json.
//   5. Print a one-line summary so a human running it can see what happened.
//
// The implied value on each row is the model's own estimate — TVL times
// a category comp multiple drawn from live-token protocols in the same
// snapshot, adjusted for growth, age, chain spread and risk. It is not
// a prediction that a token will launch, or when, or at what price.
// No protocol name is special-cased anywhere in this program.
//
// Run it outside the grader like this:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|dir>
// Inside the grader, --input defaults to /input and the output defaults
// to /output. Node 22, standard library only, no build step, no install.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

// Where this file lives, so dashboard/ and screenshots/ can be found
// next to it no matter where the program is invoked from.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// The gate's caps, kept in one place so a change cannot drift apart:
// the dossier text cap shapes bytes, the others only refuse.
const LIMITS = {
  dossierTextBytes: 65_536,
  screenshotMaxCount: 4,
  screenshotMaxBytes: 524_288,
  dashboardMaxFiles: 400,
  dashboardMaxBytes: 4_194_304,
  minScreenshots: 3,
} as const;

// A screenshot name the dossier will accept: a letter, digit or
// underscore first, then letters, digits and . _ -, 1 to 128 chars.
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Print a failure to stderr and stop with the given exit code. */
function fail(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/**
 * Read a `--name value` or `--name=value` flag out of argv, or fall
 * back when the flag is absent. Only the first match is used.
 */
function flagValue(argv: string[], name: string, fallback: string): string {
  const spaced = argv.indexOf(`--${name}`);
  if (spaced >= 0 && spaced + 1 < argv.length) return argv[spaced + 1]!;
  const joined = argv.find((entry) => entry.startsWith(`--${name}=`));
  if (joined !== undefined) return joined.slice(name.length + 3);
  return fallback;
}

/** Turn an --input value into the snapshot file it points at. */
function snapshotPath(inputArg: string): string {
  return inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
}

/**
 * Copy every regular file from one directory into another, skipping
 * dotfiles, and return the copied names in sorted order. The target
 * directory is created if it does not exist yet.
 */
function copyDirectory(fromDir: string, toDir: string): string[] {
  if (!existsSync(fromDir)) return [];
  mkdirSync(toDir, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(fromDir).sort()) {
    if (name.startsWith('.')) continue;
    const source = join(fromDir, name);
    if (!statSync(source).isFile()) continue;
    copyFileSync(source, join(toDir, name));
    copied.push(name);
  }
  return copied;
}

/** Check the screenshots we just copied: enough of them, named well. */
function checkScreenshots(names: string[]): void {
  if (names.length < LIMITS.minScreenshots) {
    fail(
      `screenshots/ holds ${names.length} image${names.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`,
      1,
    );
  }
  for (const name of names) {
    if (!SHOT_NAME.test(name)) {
      fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`, 1);
    }
  }
}

function main(): void {
  const argv = process.argv.slice(2);

  // Stage 1 — find and parse the snapshot.
  const inputFile = snapshotPath(flagValue(argv, 'input', '/input'));
  if (!existsSync(inputFile)) {
    fail(
      `no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input`,
      2,
    );
  }
  const outputDir = resolve(flagValue(argv, 'output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output'));
  const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));

  // Stage 2 — score it. buildRadar returns the full board plus the
  // compact radar data the dashboard renders from data.js.
  const { board, radar } = buildRadar(snapshot);

  // Stage 3 — refuse a board the gate would refuse, before writing it.
  const problem = boardIssue(board, snapshot);
  if (problem !== null) {
    fail(`the model wrote a board the gate refuses: ${problem}`, 1);
  }

  // Stage 4a — write the board and the dashboard's data file.
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(outputDir, 'data.js'), dataScript(radar));

  // Stage 4b — copy the dashboard and its screenshots beside them.
  const dashboardFiles = copyDirectory(join(repoRoot, 'dashboard'), join(outputDir, 'dashboard'));
  const shotNames = copyDirectory(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));
  checkScreenshots(shotNames);

  // Stage 4c — the dossier goes last, because the scorer rebuilds it
  // from this output directory and compares bytes. It must see the
  // finished dashboard and screenshots, not a half-written copy.
  writeFileSync(
    join(outputDir, 'dossier.json'),
    buildDossier(outputDir, {
      text_max_bytes: LIMITS.dossierTextBytes,
      screenshots: { max: LIMITS.screenshotMaxCount, max_bytes: LIMITS.screenshotMaxBytes },
      dashboard: { max_files: LIMITS.dashboardMaxFiles, max_bytes: LIMITS.dashboardMaxBytes },
    }),
  );

  // Stage 5 — say what happened, in numbers a runner can check.
  const earlyRows = radar.early_size;
  const liveRows = radar.live_size;
  process.stdout.write(
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${earlyRows} early, ${liveRows} live set aside)\n` +
      `token radar: wrote ${join(outputDir, 'board.json')}, ${join(outputDir, 'data.js')}, ${join(outputDir, 'dashboard')} (${dashboardFiles.length} files), ${join(outputDir, 'screenshots')} (${shotNames.length} images) and ${join(outputDir, 'dossier.json')}\n`,
  );
}

main();
