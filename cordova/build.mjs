#!/usr/bin/env node
// 把一个 Cordova（含 Ionic 的 Cordova 工程）开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → 装依赖 → 构建网页 → platform add、prepare → 编译。用法见下面的 USAGE（node cordova/build.mjs --help）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appsIn, cli, isMain, needCmd, readConf, row, say, stackUsage, upstreamOf } from '../lib/common.mjs';
import { CordovaBuild } from './lib/common.mjs';

const STACK_DIR = path.dirname(fileURLToPath(import.meta.url));

const USAGE = stackUsage('cordova', '把一个 Cordova（含 Ionic 的 Cordova 工程）开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → 装依赖 → 构建网页 → platform add、prepare → 编译。', {
  env: `  NODE_CMD_PREFIX     怎么切到项目要的 Node 版本，%s 是版本号，
                      例如 "mise exec node@%s --"；不设就用 PATH 上的 node`,
});

export function listApps() {
  row(['项目', 18], ['cordova-ios', 12], ['cordova', 9], ['Node', 9], ['上游']);
  for (const app of appsIn(STACK_DIR)) {
    const c = readConf(path.join(STACK_DIR, app, 'app.conf'));
    row([app, 18], [c.CORDOVA_IOS, 12], [c.CORDOVA, 9], [c.NODE, 9], [upstreamOf(c)]);
  }
}

/** 一个项目从克隆到编译的每一步。项目特有的步骤在 <项目>/prepare.mjs 里：beforeWeb、afterPrepare、afterDoctor */
async function flow(b) {
  const c = b.conf;
  say(`${b.app}：${c.REPO} @ ${b.commit7}，cordova-ios ${c.CORDOVA_IOS}，cordova ${c.CORDOVA}，Node ${c.NODE}`);
  console.log(`克隆：${b.srcDir}`);
  console.log(`日志：${b.appLogDir}`);
  b.checkSkips();
  needCmd('git', '请先安装 git。');
  b.refreshClone();
  b.fetchSource();
  b.applyPatch();
  b.applyWorkarounds();
  b.applyExtras();
  if (b.stopAfter === 'patch') return;

  b.checkTools();
  b.checkNode();
  b.installDeps();
  b.patchNodeModules();
  await b.hook('beforeWeb', '构建网页之前');
  b.buildWeb();
  b.addPlatform();
  b.cordovaPrepare();
  await b.hook('afterPrepare', 'cordova prepare 之后');
  b.podInstallIfNeeded();
  b.doctor();
  await b.hook('afterDoctor', 'doctor 之后');
  b.removeCaps();
  if (b.stopAfter === 'prepare') return;

  b.buildApp(b.buildArgs);
}

export const main = argv => cli({ stackDir: STACK_DIR, usage: USAGE, listApps, BuildClass: CordovaBuild, flow }, argv);
if (isMain(import.meta.url)) await main(process.argv.slice(2));
