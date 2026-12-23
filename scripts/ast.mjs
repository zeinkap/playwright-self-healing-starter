import { parse } from '@babel/parser';

export const parseTs = (code) => parse(code, { sourceType: 'module', plugins: ['typescript'] }).program;

const META = new Set(['start', 'end', 'loc', 'extra', 'leadingComments', 'trailingComments', 'innerComments', 'range']);
export const children = (node) =>
  Object.entries(node).filter(([k, v]) => !META.has(k) && v && typeof v === 'object');

export function walk(node, visit) {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const [, v] of children(node)) walk(v, visit);
}
