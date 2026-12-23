// Fails if a test is switched off, forced, asserts nothing, or hides a locator outside the page objects.
import { globSync, readFileSync } from 'node:fs';
import { parseTs, walk } from './ast.mjs';

const root = process.argv[2] ?? '.';
const OFF = new Set(['skip', 'fixme', 'only', 'fail']);
const LOCATOR = /^(getBy\w+|locator|frameLocator)$/;
const problems = [];

for (const file of globSync('tests/**/*.ts', { cwd: root }).sort()) {
  const say = (node, message) => problems.push(`${file}:${node.loc.start.line} ${message}`);
  const isSpec = file.endsWith('.spec.ts');
  walk(parseTs(readFileSync(`${root}/${file}`, 'utf8')), (n) => {
    if (n.type === 'MemberExpression') {
      const name = n.property.name ?? n.property.value;
      let base = n.object;
      while (base.type === 'MemberExpression') base = base.object;
      if (OFF.has(name) && ['test', 'base'].includes(base.name)) say(n, `test.${name} is not allowed. Fix the test or file a bug.`);
      if (name === 'waitForTimeout') say(n, 'waitForTimeout is not allowed. Wait for a visible state.');
      if (isSpec && LOCATOR.test(name)) say(n, 'Raw locator in a spec. Move it to tests/pages.');
    }
    if (n.type === 'ObjectProperty' && n.key.name === 'force' && n.value.value === true) say(n, 'force: true hides real problems.');
    if (n.type === 'CallExpression' && n.callee.name === 'test' && n.arguments.length > 1) {
      let asserts = 0;
      walk(n.arguments.at(-1), (c) => { if (c.type === 'CallExpression' && c.callee.name === 'expect') asserts++; });
      if (!asserts) say(n, 'Test has no expect().');
    }
  });
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Test rules OK');
