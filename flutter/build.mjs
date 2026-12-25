#!/usr/bin/env node
// 把一个 Flutter 开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → 准备 → 编译。用法见下面的 USAGE（node flutter/build.mjs --help）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appsIn, cli, isMain, needCmd, readConf, row, say, stackUsage, upstreamOf } from '../lib/common.mjs';
import { FlutterBuild } from './lib/common.mjs';

const STACK_DIR = path.dirname(fileURLToPath(import.meta.url));

const USAGE = stackUsage('flutter', '把一个 Flutter 开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → 准备 → 编译。', {
  patchOnly: '只克隆、打补丁、放文件',
  env: `  FLUTTER_CMD_PREFIX  怎么切到项目要的 Flutter 版本，%s 是版本号，
                      例如 "mise exec flutter@%s --"；不设就用 PATH 上的 flutter`,
});

export function listApps() {
  row(['项目', 34], ['Flutter', 8], ['上游']);
  for (const app of appsIn(STACK_DIR)) {
    const c = readConf(path.join(STACK_DIR, app, 'app.conf'));
    row([app, 34], [c.FLUTTER, 8], [upstreamOf(c)]);
  }
}

/** 一个项目从克隆到编译的每一步。项目特有的步骤在 <项目>/prepare.mjs 里：beforeDoctor、afterDoctor */
async function flow(b) {
  say(`${b.app}：${b.conf.REPO} @ ${b.commit7}，Flutter ${b.conf.FLUTTER}`);
  console.log(`克隆：${b.srcDir}`);
  console.log(`日志：${b.appLogDir}`);
  b.checkSkips();
  needCmd('git', '请先安装 git。');
  b.refreshClone();
  b.fetchSource();
  b.applyPatch();
  b.applyWorkarounds();
  b.applyExtras();
  b.copyFiles();
  if (b.stopAfter === 'patch') return;

  b.checkTools();
  b.checkFlutter();
  await b.hook('beforeDoctor', 'doctor 之前');
  b.doctor();
  b.fixProject();
  await b.hook('afterDoctor', 'doctor 之后');
  b.podInstall();
  b.removeCaps();
  if (b.stopAfter === 'prepare') return;

  b.buildApp(b.buildArgs);
}

export const main = argv => cli({ stackDir: STACK_DIR, usage: USAGE, listApps, BuildClass: FlutterBuild, flow }, argv);
if (isMain(import.meta.url)) await main(process.argv.slice(2));
