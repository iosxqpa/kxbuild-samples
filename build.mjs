#!/usr/bin/env node
// 编译这个仓库里的一个项目：按技术栈交给那个目录里的 build.mjs。用法见下面的 USAGE（node build.mjs --help）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { die, runMain } from './lib/common.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

const USAGE = `编译这个仓库里的一个项目：按技术栈交给那个目录里的 build.mjs。

  node build.mjs --list                     列出所有项目
  node build.mjs <技术栈>/<项目> [参数...]   例如 node build.mjs flutter/flutter-tetris --install
  node build.mjs <项目> [参数...]            不写技术栈也行，按项目名找

参数和环境变量见各技术栈的 build.mjs（比如 node flutter/build.mjs --help）。`;

/** 有自己 build.mjs 的子目录就是一个技术栈 */
const stacks = () => fs.readdirSync(ROOT, { withFileTypes: true })
  .filter(e => e.isDirectory() && fs.existsSync(path.join(ROOT, e.name, 'build.mjs'))).map(e => e.name).sort();

const stackModule = s => import(pathToFileURL(path.join(ROOT, s, 'build.mjs')).href);

/** 找到项目在哪个技术栈：参数是 <技术栈>/<项目> 或 <项目>、而且有这个项目的目录，才算项目名 */
function findApp(arg) {
  const hasApp = (s, a) => fs.existsSync(path.join(ROOT, s, 'build.mjs')) && fs.existsSync(path.join(ROOT, s, a, 'app.conf'));
  if (arg.includes('/')) {
    const [s, ...rest] = arg.split('/'), a = rest.join('/');
    return hasApp(s, a) ? { stack: s, name: a } : null;
  }
  const s = stacks().find(s => hasApp(s, arg));
  return s ? { stack: s, name: arg } : null;
}

await runMain(async () => {
  // 这里只认项目名，别的参数（连同它们的值）原样交给技术栈的 build.mjs，由它来解析
  const argv = process.argv.slice(2), rest = [];
  let app = null;
  for (const a of argv) {
    const found = !app && !a.startsWith('-') && findApp(a);
    if (found) app = found;
    else rest.push(a);
  }
  if (app) {
    const { main } = await stackModule(app.stack);
    await main([app.name, ...rest]);
    return;
  }
  for (const a of argv) {
    if (a === '--list') {
      for (const s of stacks()) {
        console.log(`\n[${s}]`);
        (await stackModule(s)).listApps();
      }
      return;
    }
    if (a === '-h' || a === '--help') { console.log(USAGE); return; }
    if (!a.startsWith('-')) die(`没有这个项目：${a}。用 node build.mjs --list 看有哪些。`);
  }
  console.log(USAGE);
  process.exitCode = 1;
});
