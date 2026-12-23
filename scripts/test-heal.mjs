// npm run test:heal. Runs the suite, and if locators broke: heal, guard, re-check, then apply.
// The healer works on a temporary copy, so your files change only after a fix is proven.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, appendFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { playwright } from './playwright.mjs';

const root = process.cwd();
const say = (s) => console.log(`\n==> ${s}`);
const stop = (s) => { say(s); process.exit(1); };
const node = (cwd, args, env = {}) => spawnSync(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } }).status === 0;

rmSync('results', { recursive: true, force: true });
rmSync('heal.patch', { force: true });
rmSync('heal-notes.md', { force: true });

say('Running tests');
if (playwright(['test', '--project=ui', '--project=api'], { stdio: 'inherit' }).status === 0) {
  say('All tests passed. Nothing to heal.');
  process.exit(0);
}
if (!existsSync('results/report.json')) stop('Playwright did not produce a report. See the error above.');

say('Sorting failures');
if (!node(root, ['scripts/classify.mjs'])) stop('Could not sort the failures.');
const queue = JSON.parse(readFileSync('results/heal-queue.json', 'utf8'));
if (queue.length === 0) stop('Nothing here is safe to heal. See the next step for each test above.');
if (spawnSync('claude', ['--version'], { shell: process.platform === 'win32' }).status !== 0) {
  stop('Claude Code is not installed. Run: npm install --global @anthropic-ai/claude-code');
}

const copy = realpathSync(mkdtempSync(join(tmpdir(), 'heal-')));
process.on('exit', () => rmSync(copy, { recursive: true, force: true }));
process.on('SIGINT', () => process.exit(130));
const SKIP = new Set(['node_modules', '.git', 'playwright-report', 'test-results']);
cpSync(root, copy, {
  recursive: true,
  filter: (src) => {
    const top = relative(root, src).split(/[\\/]/)[0];
    return !SKIP.has(top) && !basename(src).startsWith('.env');
  },
});
symlinkSync(join(root, 'node_modules'), join(copy, 'node_modules'), 'junction');
const git = (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=heal', '-c', 'user.email=heal@localhost', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: copy, encoding: 'utf8' });
  if (r.status !== 0) stop(`git ${args[0]} failed: ${r.stderr}`);
  return r.stdout;
};
git('init', '-q');
appendFileSync(join(copy, '.git/info/exclude'), '\nnode_modules\n');
git('add', '--all');
git('commit', '-qm', 'before heal');

say(`Healing ${queue.length} test(s) in a temporary copy. This can take a few minutes.`);
const { STRIPE_SECRET_KEY, ...healEnv } = process.env; // the healer has no use for it
const healer = spawnSync('bash', ['scripts/heal.sh'], { cwd: copy, stdio: 'inherit', env: healEnv });
if (existsSync(join(copy, 'heal-notes.md'))) copyFileSync(join(copy, 'heal-notes.md'), 'heal-notes.md');
if (healer.status !== 0) stop('The healer did not finish. No files were changed.');

const patch = git('diff', '--binary');
if (!git('status', '--porcelain').trim()) stop('The healer changed nothing. Its reasons are in heal-notes.md.');

say('Checking the change');
const output = join(copy, '.git/outputs');
writeFileSync(output, '');
// Run the original guard, never the copy the healer could reach.
if (!node(root, ['scripts/guard-heal.mjs', root, copy], { GITHUB_OUTPUT: output })) stop('Rejected. No files were changed.');

say('Re-running healed tests 5 times, then the full suite');
copyFileSync('results/report.json', join(copy, 'results/before.json'));
const proven = node(copy, ['scripts/check-tests.mjs'])
  && node(copy, ['scripts/verify-heal.mjs', 'results/before.json'], { GITHUB_OUTPUT: output });
if (!proven) stop('The fix did not hold up. No files were changed.');

const result = readFileSync(output, 'utf8');
if (!result.includes('verdict=auto')) {
  writeFileSync('heal.patch', patch);
  stop('The fix works but touches something sensitive, so it was not applied.\n    Read heal.patch. To accept it, run: git apply heal.patch');
}
const files = git('diff', '--name-only').trim().split('\n');
for (const f of files) {
  if (readFileSync(f, 'utf8') !== git('show', `HEAD:${f}`)) {
    writeFileSync('heal.patch', patch);
    stop(`${f} changed while healing ran, so nothing was applied. The fix is in heal.patch.`);
  }
}
for (const f of files) copyFileSync(join(copy, f), f);
const left = JSON.parse(readFileSync(join(copy, 'results/verify-full.json'), 'utf8')).stats.unexpected;
say(`Healed and applied: ${files.join(', ')}. Review it with: git diff tests/pages`);
if (left > 0) stop(`${left} test(s) still fail and need a person. See the table above.`);