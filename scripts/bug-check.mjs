// Plants one bug at a time and confirms the suite goes red as a product bug, not as something to heal.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readReport } from './classify.mjs';

const BUGS = ['tax', 'shipping', 'coupon', 'stock', 'double-charge', 'decline'];
let missed = 0;
for (const [i, bug] of BUGS.entries()) {
  // PORT differs from the default so a server you already have running is never reused.
  spawnSync('npx', ['playwright', 'test', '--project=ui', '--project=api', '--reporter=json'], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, CI: '', BUG: bug, PORT: String(4300 + i), PLAYWRIGHT_JSON_OUTPUT_NAME: 'results/bug-check.json' },
  });
  const { failures, errors } = readReport(JSON.parse(readFileSync('results/bug-check.json', 'utf8')));
  const caught = failures.filter((f) => f.category === 'product');
  const wrong = failures.filter((f) => f.category !== 'product');
  const ok = caught.length > 0 && wrong.length === 0 && errors.length === 0;
  if (!ok) missed++;
  console.log(`${ok ? 'caught' : 'MISSED'}  ${bug.padEnd(14)} ${failures.map((f) => `${f.title.split(' › ').at(-1)} [${f.category}]`).join('; ') || errors[0] || 'nothing failed'}`);
}
console.log(`${BUGS.length - missed}/${BUGS.length} planted bugs caught`);
process.exit(missed ? 1 : 0);
