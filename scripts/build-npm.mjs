/**
 * 把 node_modules 里的 TDesign 小程序组件库拷贝到 miniprogram/miniprogram_npm。
 *
 * 微信开发者工具要求 npm 包位于 miniprogram_npm 下，
 * 这里手工同步（project.config.json 里 packNpmManually=true），
 * 保证不依赖开发者工具的「构建 npm」菜单也能直接打开工程。
 */
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = join(root, 'node_modules', 'tdesign-miniprogram', 'miniprogram_dist');
const targetDir = join(root, 'miniprogram', 'miniprogram_npm', 'tdesign-miniprogram');

if (!existsSync(sourceDir)) {
  console.error('[build-npm] 找不到 ' + sourceDir + '，请先执行 npm install');
  process.exit(1);
}

const version = JSON.parse(readFileSync(join(root, 'node_modules', 'tdesign-miniprogram', 'package.json'), 'utf8')).version;

rmSync(targetDir, { recursive: true, force: true });
cpSync(sourceDir, targetDir, { recursive: true });

function measure(directory) {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      const nested = measure(full);
      files += nested.files;
      bytes += nested.bytes;
    } else {
      files += 1;
      bytes += info.size;
    }
  }
  return { files, bytes };
}

const total = measure(targetDir);
console.log('[build-npm] tdesign-miniprogram@' + version + ' -> miniprogram/miniprogram_npm/tdesign-miniprogram');
console.log('[build-npm] files ' + total.files + ', bytes ' + total.bytes);
