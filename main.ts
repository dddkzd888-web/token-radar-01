import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, copyFileSync, lstatSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { buildRadar, parseSnapshot, boardIssue, dataScript, MODEL_VERSION } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

/**
 * The radar's build: the snapshot in, the ranked board, the dashboard and the dossier out.
 *
 * Run it from the repo root, or anywhere, as:
 *   node main.ts --input <snapshot.json> --output <dir>
 *
 * It reads the snapshot, scores every protocol the house's exclusion rule keeps, and writes:
 *   board.json    the ranked board the gate reads
 *   data.js       the dashboard's whole dataset, as one script the page loads
 *   dashboard/    the page itself: index.html, app.css and app.js
 *   screenshots/  the three dashboard screenshots, copied in
 *   dossier.json  the cover the server grades, byte for byte from buildDossier
 *
 * The scorer runs main.ts with --input /input/snapshot.json --output /output; the page loads
 * data.js as ../data.js, so the dashboard must sit in a dashboard/ directory beside it.
 */

const root = process.cwd();

/** The two flags main.ts takes, with defaults for a local run. */
function args(): { input: string; output: string } {
  const a = process.argv.slice(2);
  const input = flag(a, '--input') ?? '/input/snapshot.json';
  const output = flag(a, '--output') ?? join(root, 'out');
  return { input, output };
}

/** The value after a `--name value` flag, or null where the flag is absent. */
function flag(a: string[], name: string): string | null {
  const i = a.indexOf(name);
  return i === -1 || i + 1 >= a.length ? null : (a[i + 1] as string);
}

/** A directory listing of a file, or null where the file cannot be read. */
function fileInfo(path: string): { size: number; ext: string } | null {
  try {
    return { size: lstatSync(path).size, ext: path.slice(path.lastIndexOf('.')) };
  } catch {
    return null;
  }
}

/** Copy a directory tree: files only, and a fresh empty directory where the source is empty. */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from)) {
    const src = join(from, entry);
    const dest = join(to, entry);
    if (lstatSync(src).isDirectory()) copyTree(src, dest);
    else copyFileSync(src, dest);
  }
}

/** The dashboard's files, in the order the dossier reads them. */
function dashboardFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => !f.startsWith('.') && lstatSync(join(dir, f)).isFile())
    .sort();
}

function main(): void {
  const { input, output } = args();
  const snapshot = parseSnapshot(readFileSync(input, 'utf8'));
  const { board, radar } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) throw new Error(`board is not one the gate will take: ${issue}`);
  if (board.length < 100 || board.length > 4000) throw new Error(`board has ${board.length} rows`);
  const dataJs = dataScript(radar);
  mkdirSync(output, { recursive: true });

  const boardPath = join(output, 'board.json');
  writeFileSync(boardPath, JSON.stringify({ rows: board }, null, 2));
  const boardBytes = lstatSync(boardPath).size;
  if (boardBytes > 8 * 1024 * 1024) throw new Error(`board.json is ${boardBytes} bytes: the gate's 8 MiB cap`);

  const dataPath = join(output, 'data.js');
  writeFileSync(dataPath, dataJs);

  const dashFrom = join(root, 'dashboard');
  const dashTo = join(output, 'dashboard');
  if (!existsSync(dashFrom)) throw new Error(`no dashboard/ directory beside main.ts`);
  copyTree(dashFrom, dashTo);
  const copied = dashboardFiles(dashTo);
  if (copied.length < 3) throw new Error(`dashboard/ has ${copied.length} files`);
  const dashBytes = copied.reduce((sum, f) => sum + (fileInfo(join(dashTo, f))?.size ?? 0), 0);
  if (copied.some((f) => !['.html', '.css', '.js'].includes(fileInfo(join(dashTo, f))?.ext ?? ''))) {
    throw new Error('dashboard/ holds a file that is not .html, .css or .js');
  }

  const shotsFrom = join(root, 'screenshots');
  const shotsTo = join(output, 'screenshots');
  if (!existsSync(shotsFrom)) throw new Error(`no screenshots/ directory beside main.ts`);
  copyTree(shotsFrom, shotsTo);
  const shots = readdirSync(shotsTo).filter((f) => /\.(png|jpe?g)$/i.test(f));
  if (shots.length < 3) throw new Error(`screenshots/ has ${shots.length} images: the gate needs at least three`);

  const dossier = buildDossier(output, { text_max_bytes: 65536 });
  if (dossier.length > 1.5 * 1024 * 1024) throw new Error(`dossier is ${dossier.length} bytes: the gate's 1.5 MiB cap`);
  writeFileSync(join(output, 'dossier.json'), dossier);

  const lines = [
    `Token radar (${MODEL_VERSION}): ${snapshot.as_of}, floor $${snapshot.floor_usd.toLocaleString('en-US')}`,
    `  snapshot: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} watchlist slugs`,
    `  board: ${board.length} rows (${radar.watchlist_size} watchlist, ${radar.early_size} early), ` +
      `top implied value $${board[0]!.implied_value_usd.toLocaleString('en-US')}`,
    `  dashboard: ${copied.length} files, ${(dashBytes / 1024).toFixed(1)} KiB source`,
    `  screenshots: ${shots.length} images, dossier ${(dossier.length / 1024).toFixed(1)} KiB`,
    `  wrote ${output}`,
  ];
  console.log(lines.join('\n'));
}

main();
