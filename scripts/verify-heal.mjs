// After a heal: queued tests must pass 5 times in a row, and nothing that used to pass may break.
// Usage: node scripts/verify-heal.mjs <report from before the heal>
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { readReport } from './classify.mjs';

const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const run = (name, args) => {
  const out = `results/${name}.json`;
  spawnSync('npx', ['playwright', 'test', '--retries=0', '--reporter=json', ...args], {
    stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: out },
  });
  const report = json(out);
  if (report.errors?.length) throw new Error(report.errors[0].message);
  return { failed: new Set(readReport(report).failures.map(key)), ran: report.stats.expected + report.stats.unexpected };
};
const key = (f) => `${f.file}:${f.line}`;

const queue = json('results/heal-queue.json');
const before = new Set(readReport(json(process.argv[2])).failures.map(key));
const where = [...new Set(queue.map((f) => `tests/${key(f)}`))];
const repeat = run('verify-repeat', ['--project=ui', '--repeat-each=5', ...where]);
if (repeat.ran < where.length * 5) throw new Error('Queued tests did not all run');
const full = run('verify-full', ['--project=ui', '--project=api']);

const healed = queue.filter((f) => !repeat.failed.has(key(f)) && !full.failed.has(key(f)));
const broken = [...full.failed].filter((k) => !before.has(k));
const complete = healed.length === queue.length;
console.log(`\n**Verified:** ${healed.length}/${queue.length} healed tests passed 5 runs in a row. New failures: ${broken.join(', ') || 'none'}.`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `complete=${complete}\n`);
process.exit(healed.length > 0 && broken.length === 0 ? 0 : 1);
