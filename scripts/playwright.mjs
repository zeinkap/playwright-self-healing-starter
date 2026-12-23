import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

// Calls Playwright through node rather than npx, so it also works on Windows.
export const playwright = (args, options) =>
  spawnSync(process.execPath, [createRequire(`${process.cwd()}/package.json`).resolve('@playwright/test/cli'), ...args], options);