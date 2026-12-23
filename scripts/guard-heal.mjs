// Judges a heal by comparing two checkouts: node scripts/guard-heal.mjs <original> <healed>
//   auto    only ordinary locators changed
//   review  acceptable shape, but a person must look
//   reject  touched something the healer may not touch (exit 1)
import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { children, parseTs, walk } from './ast.mjs';

// Locators that read money, prove an outcome or trigger payment. A wrong heal here could hide a real bug.
const PROTECTED = new Set(['total', 'lineTotal', 'tax', 'discount', 'shipping', 'error', 'placeOrder', 'complete3ds', 'fail3ds', 'confirmed', 'receipt', 'emptyMessage']);
const LOCATORS = new Set(['getByRole', 'getByLabel', 'getByTestId', 'getByText', 'getByPlaceholder', 'getByAltText', 'getByTitle', 'filter']);
const SAFE_ARGS = new Set(['StringLiteral', 'TemplateLiteral', 'TemplateElement', 'Identifier', 'ObjectExpression', 'ObjectProperty', 'BooleanLiteral']);
const BANNED = new Set(['expect', 'skip', 'fixme', 'only', 'force', 'waitForTimeout', 'evaluate', 'route', 'request', 'dispatchEvent', 'setContent', 'TryStatement', 'IfStatement', 'ConditionalExpression', 'LogicalExpression']);

const locatorCall = (n) => n?.type === 'CallExpression' && n.callee.type === 'MemberExpression' && LOCATORS.has(n.callee.property.name);
function argsAreSafe(call) {
  let ok = true;
  walk(call.arguments, (n) => { if (!SAFE_ARGS.has(n.type)) ok = false; });
  return ok;
}

// The file's structure with locator expressions blanked out, plus the locators found in each member.
function outline(code) {
  const locators = new Map();
  const banned = new Map();
  const ast = parseTs(code);
  walk(ast, (n) => {
    for (const k of [n.type, n.type === 'Identifier' ? n.name : null]) if (BANNED.has(k)) banned.set(k, (banned.get(k) ?? 0) + 1);
  });
  const shape = (n, member) => {
    if (Array.isArray(n)) return n.map((x) => shape(x, member));
    if (!n || typeof n !== 'object') return n;
    if (n.type === 'ClassMethod' || n.type === 'ClassProperty') member = n.key.name;
    if (locatorCall(n)) {
      let base = n, safe = true;
      const params = new Set();
      while (locatorCall(base)) {
        safe &&= argsAreSafe(base);
        walk(base.arguments, (x) => {
          if (x.type === 'ObjectProperty') walk(x.value, (v) => v.type === 'Identifier' && params.add(v.name));
          if (x.type === 'TemplateLiteral') x.expressions.forEach((v) => params.add(v.name));
        });
        base.arguments.forEach((a) => a.type === 'Identifier' && params.add(a.name));
        base = base.callee.object;
      }
      if (safe) {
        locators.set(member, [...(locators.get(member) ?? []), code.slice(n.start, n.end)]);
        return { LOCATOR: [...params].sort(), base: shape(base, member) };
      }
    }
    const scalars = Object.entries(n).filter(([k, v]) => !['start', 'end'].includes(k) && (v === null || typeof v !== 'object'));
    return Object.fromEntries([...scalars, ...children(n).map(([k, v]) => [k, shape(v, member)])]);
  };
  return { shape: JSON.stringify(shape(ast)), locators, banned };
}

export function judge(before, after) {
  const a = outline(before), b = outline(after);
  for (const [k, n] of b.banned) if (n > (a.banned.get(k) ?? 0)) return { verdict: 'reject', why: `added ${k}`, changes: [] };
  const changes = [];
  for (const member of new Set([...a.locators.keys(), ...b.locators.keys()])) {
    const [x, y] = [a.locators.get(member) ?? [], b.locators.get(member) ?? []].map((l) => l.join('; '));
    if (x !== y) changes.push({ member, from: x, to: y });
  }
  if (a.shape !== b.shape) return { verdict: 'review', why: 'changed more than locator text', changes };
  const risky = changes.filter((c) => PROTECTED.has(c.member)).map((c) => c.member);
  if (risky.length) return { verdict: 'review', why: `changed protected locator: ${risky.join(', ')}`, changes };
  return { verdict: 'auto', why: 'only ordinary locators changed', changes };
}

if (import.meta.filename === process.argv[1]) {
  const [original, healed] = process.argv.slice(2);
  const status = execFileSync('git', ['-C', healed, 'status', '--porcelain', '-z', '--untracked-files=all'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const results = status.map((line) => {
    const [code, file] = [line.slice(0, 2).trim(), line.slice(3)];
    if (code !== 'M' || !/^tests\/pages\/[\w.-]+\.ts$/.test(file)) return { file, verdict: 'reject', why: 'outside tests/pages, or added or deleted', changes: [] };
    try {
      return { file, ...judge(readFileSync(`${original}/${file}`, 'utf8'), readFileSync(`${healed}/${file}`, 'utf8')) };
    } catch (e) { return { file, verdict: 'reject', why: `does not parse: ${e.message}`, changes: [] }; }
  });
  const rank = ['auto', 'review', 'reject'];
  const verdict = results.length ? rank[Math.max(...results.map((r) => rank.indexOf(r.verdict)))] : 'none';
  const tick = '`';
  console.log([`**Guard verdict: ${verdict}**`, '', ...results.flatMap((r) => [
    `- ${tick}${r.file}${tick}: ${r.why}`,
    ...r.changes.map((c) => `  - ${c.member}: ${tick}${c.from}${tick} → ${tick}${c.to}${tick}`)])].join('\n'));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `verdict=${verdict}\n`);
  if (verdict === 'reject') process.exit(1);
}
