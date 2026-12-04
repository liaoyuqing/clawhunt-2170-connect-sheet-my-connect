/**
 * 反向对照：故意改坏实现，证明单元测试确实会变红。
 *
 * 每个变异点：写入坏实现 → 跑 vitest → 断言退出码非 0 → 逐字节还原 → 校验 sha256 → 记录日志。
 * 全部还原之后再跑一次完整套件，断言退出码为 0。
 * 日志写入 docs/checks/mutation-check.log。
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const MUTATIONS = [
  {
    id: 'M1',
    name: '去掉 10-300 字校验的下限（少于 10 字也放行）',
    file: 'miniprogram/utils/connect-view.ts',
    from: '  if (chars < INTENT_MIN_LENGTH) {',
    to: '  if (chars < 1) {',
    covers: 'tests/connect-view.spec.ts 少于 10 字不通过',
  },
  {
    id: 'M2',
    name: '去掉撤回的二次确认（点击撤回不再弹出确认态）',
    file: 'miniprogram/controller/my-connect-controller.ts',
    from: '      withdrawVisible: true,',
    to: '      withdrawVisible: false,',
    covers: 'tests/my-connect.spec.ts 点击撤回只打开二次确认',
  },
  {
    id: 'M3',
    name: '把 409 重复提交提示写成「提交成功」',
    file: 'miniprogram/utils/connect-view.ts',
    from: '    if (error.code === \'DUPLICATE_REQUEST\') {' + String.fromCharCode(10) + '      return DUPLICATE_MESSAGE;',
    to: '    if (error.code === \'DUPLICATE_REQUEST\') {' + String.fromCharCode(10) + '      return \'提交成功\';',
    covers: 'tests/connect-view.spec.ts 409 映射为「你已提交过意向」',
  },
  {
    id: 'M4',
    name: '撤回接口失败也把列表项改成本地「已撤回」（失败报成功）',
    file: 'miniprogram/controller/my-connect-controller.ts',
    from: '      return this.data;\n    }\n    this.lastWithdrawOk = true;',
    to: '      status = \'withdrawn\';\n    }\n    this.lastWithdrawOk = true;',
    covers: 'tests/my-connect.spec.ts 撤回接口失败保留原状态',
  },
];

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function runSuite() {
  const started = Date.now();
  const result = spawnSync(NPM, ['run', 'test', '--silent'], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  return {
    status: result.status === null ? 1 : result.status,
    output: (result.stdout || '') + (result.stderr || ''),
    seconds: seconds,
  };
}

function summarize(output) {
  const rows = output
    .split(/\r?\n/)
    .filter((line) => /Tests\s+\d/.test(line))
    .filter((line) => line.indexOf(String.fromCharCode(0x23af)) < 0)
    .map((line) => line.trim());
  return rows.length === 0 ? 'no summary line' : rows[rows.length - 1];
}

function unusedSummarize(output) {
  const matches = output.match(/Tests\s+[^\n]*/g);
  if (!matches || matches.length === 0) {
    return 'no summary line';
  }
  return matches[matches.length - 1].trim();
}

const lines = [];
lines.push('# 反向对照日志：每个变异点故意改坏实现，单测必须变红，随后逐字节还原');

let allRed = true;
let restoredAll = true;

for (const mutation of MUTATIONS) {
  const absolute = join(root, mutation.file);
  const original = readFileSync(absolute, 'utf8');
  const originalHash = sha256(original);
  // 检出副本可能被 git 的换行转换改成 CRLF，匹配前按检测到的行尾归一化成 LF，写回时还原，
  // 还原校验用原始字节的 sha256，保证逐字节一致。
  const eol = original.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
  const normalized = original.replace(/\r\n/g, '\n');
  if (normalized.indexOf(mutation.from) < 0) {
    lines.push(mutation.id + ' | ' + mutation.name + ' | ' + mutation.file + ' | 变异点未找到，脚本失败');
    allRed = false;
    continue;
  }
  const mutated = normalized.replace(mutation.from, mutation.to).replace(/\n/g, eol);
  writeFileSync(absolute, mutated, 'utf8');
  const run = runSuite();
  writeFileSync(absolute, original, 'utf8');
  const restoredHash = sha256(readFileSync(absolute, 'utf8'));
  const restored = restoredHash === originalHash;
  if (!restored) {
    restoredAll = false;
  }
  if (run.status === 0) {
    allRed = false;
  }
  lines.push(
    mutation.id +
      ' | ' +
      mutation.name +
      ' | ' +
      mutation.file +
      ' | 覆盖用例: ' +
      mutation.covers +
      ' | vitest exit_code=' +
      run.status +
      ' | ' +
      summarize(run.output) +
      ' | ' +
      (run.status === 0 ? '仍然全绿（未变红，失败）' : '已变红') +
      ' | 用时 ' +
      run.seconds +
      's | restored=' +
      String(restored),
  );
}

const finalRun = runSuite();
lines.push(
  'FINAL | 还原后复跑完整套件 | vitest exit_code=' +
    finalRun.status +
    ' | ' +
    summarize(finalRun.output) +
    ' | ' +
    finalRun.seconds +
    's | restored_all=' +
    String(restoredAll),
);

const passed = allRed && restoredAll && finalRun.status === 0;
lines.push('RESULT | ' + (passed ? 'PASS' : 'FAIL') + ' | mutations=' + MUTATIONS.length + ' | all_turned_red=' + String(allRed) + ' | restored_all=' + String(restoredAll) + ' | final_exit_code=' + finalRun.status);

mkdirSync(join(root, 'docs', 'checks'), { recursive: true });
writeFileSync(join(root, 'docs', 'checks', 'mutation-check.log'), lines.join(String.fromCharCode(10)) + String.fromCharCode(10), 'utf8');

for (const line of lines) {
  console.log(line);
}
console.log('mutation-check result: ' + (passed ? 'PASS' : 'FAIL') + ' (all ' + MUTATIONS.length + ' mutations turned the suite red)');
process.exit(passed ? 0 : 1);
