// Reads Playwright's JSON report and decides which failures the healer may look at.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const MAX_CAUSES = Number(process.env.MAX_HEAL_CAUSES ?? 5);
// Drops colour codes and the quoted source lines, which can contain expect() calls that did not fail.
const strip = (s) => s.replace(/\u001b\[[0-9;]*m/g, '').replace(/^>?\s*(\d+)?\s*\|.*$/gm, '');

export function classify(message) {
  const m = strip(message);
  if (/\[seed\]/.test(m)) return 'data';
  if (/ERR_CONNECTION|ECONNREFUSED|ECONNRESET|net::ERR|Target .*closed|browser has been closed|Executable doesn't exist/.test(m)) return 'environment';
  if (/strict mode violation|element\(s\) not found/.test(m)) return 'locator';
  if (/expect\(/.test(m)) return 'product'; // the element was found, but its value or state was wrong
  if (/waiting for (getBy|locator)/.test(m)) return /locator resolved to/.test(m) ? 'product' : 'locator';
  return 'unknown';
}
const cause = (message) =>
  /(?:waiting for|violation:|Locator:)\s+((?:getBy|locator).*)/.exec(strip(message))?.[1].replace(/ to be .*$/, '').trim() ?? 'unknown';

export function readReport(report) {
  const out = { failures: [], flaky: [], errors: (report.errors ?? []).map((e) => strip(e.message ?? '')) };
  const visit = (suite, path = []) => {
    for (const s of suite.suites ?? []) visit(s, [...path, s.title]);
    for (const spec of suite.specs ?? []) for (const t of spec.tests) {
      const base = { title: [...path.slice(1), spec.title].join(' › '), file: spec.file, line: spec.line, project: t.projectName };
      if (t.status === 'flaky') out.flaky.push(base);
      if (t.status !== 'unexpected') continue;
      const result = t.results.at(-1);
      const message = (result.errors ?? []).map((e) => e.message ?? '').find((x) => !/^Test timeout/.test(strip(x))) ?? result.error?.message ?? '';
      out.failures.push({ ...base, category: classify(message), cause: cause(message), message: strip(message).slice(0, 1500) });
    }
  };
  visit(report);
  return out;
}

if (import.meta.filename === process.argv[1]) {
  const r = readReport(JSON.parse(readFileSync(process.argv[2] ?? 'results/report.json', 'utf8')));
  const heal = r.failures.filter((f) => f.category === 'locator' && f.project === 'ui');
  const causes = new Set(heal.map((f) => f.cause));
  const tooMany = causes.size > MAX_CAUSES; // a mass break is an outage or a redesign, not drift
  const healable = heal.length > 0 && !tooMany && r.errors.length === 0;
  writeFileSync('results/heal-queue.json', JSON.stringify(healable ? heal : [], null, 2));

  const lines = ['## Test triage', ''];
  if (r.errors.length) lines.push(`Run error: ${r.errors[0].slice(0, 300)}`, '');
  if (r.failures.length) {
    lines.push('| Test | Category | Next step |', '| --- | --- | --- |');
    const next = { locator: tooMany ? 'Too many distinct breaks, needs a person' : 'Sent to healer', product: '**Likely product bug, needs a person**', data: 'Fix test data', environment: 'Check environment, re-run', unknown: 'Needs a person' };
    for (const f of r.failures) lines.push(`| ${f.title.replaceAll('|', '\\|')} | ${f.category} | ${next[f.category]} |`);
  } else lines.push('No failures.');
  if (r.flaky.length) lines.push('', `Flaky (passed on retry): ${r.flaky.map((f) => f.title).join(', ')}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `healable=${healable}\n`);
}
