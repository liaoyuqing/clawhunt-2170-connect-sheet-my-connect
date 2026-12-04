/**
 * 自检：按顺序真实执行构建、类型检查、单元测试与反向对照，把真实退出码写进 docs/checks/selftest.log。
 * 任何一步退出码非 0 就判定自检失败（进程退出码 1），日志照常落盘。
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const STEPS = [
  { label: 'npm install --no-audit --no-fund', command: NPM, args: ['install', '--no-audit', '--no-fund'] },
  { label: 'node scripts/build-npm.mjs', command: process.execPath, args: ['scripts/build-npm.mjs'] },
  { label: 'npx tsc --noEmit', command: NPM, args: ['exec', '--', 'tsc', '--noEmit'] },
  { label: 'npx vitest run', command: NPM, args: ['exec', '--', 'vitest', 'run'] },
  { label: 'node scripts/mutation-check.mjs', command: process.execPath, args: ['scripts/mutation-check.mjs'] },
];

function runStep(step) {
  const started = Date.now();
  const result = spawnSync(step.command, step.args, {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    env: { ...process.env, CI: '1' },
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const output = ((result.stdout || '') + (result.stderr || '')).split(/\r?\n/).filter((line) => line.trim() !== '');
  // 优先取「Tests N passed」这类汇总行，其次取「files/bytes」这类脚本输出行，最后退回末行
  const summary =
    output.filter((line) => /Tests\s+\d/.test(line) && line.indexOf(String.fromCharCode(0x23af)) < 0).pop() ||
    output.filter((line) => /^\[build-npm\]/.test(line) || /^mutation-check result:/.test(line)).pop() ||
    output[output.length - 1] ||
    '';
  return {
    exitCode: result.status === null ? 1 : result.status,
    seconds: seconds,
    tail: summary.trim() === '' ? '(no output)' : summary.trim(),
  };
}

const lines = [
  '# 本单自检日志：每一步都是本机实跑，退出码为本脚本捕获的真实退出码',
  '# 由 scripts/selftest.mjs 生成，末尾一行是汇总判定',
];

let failed = 0;
for (const step of STEPS) {
  const outcome = runStep(step);
  if (outcome.exitCode !== 0) {
    failed += 1;
  }
  lines.push(
    'STEP | $ ' +
      step.label +
      ' | exit_code=' +
      outcome.exitCode +
      ' | ' +
      outcome.seconds +
      's | ' +
      outcome.tail,
  );
}

lines.push('RESULT | ' + (failed === 0 ? 'PASS' : 'FAIL') + ' | steps=' + STEPS.length + ' | failed=' + failed);

mkdirSync(join(root, 'docs', 'checks'), { recursive: true });
writeFileSync(join(root, 'docs', 'checks', 'selftest.log'), lines.join('\n') + '\n', 'utf8');
for (const line of lines) {
  console.log(line);
}
process.exit(failed === 0 ? 0 : 1);
