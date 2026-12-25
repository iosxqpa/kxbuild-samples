#!/usr/bin/env node
// 把一个 React Native / Expo 开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → 装依赖 → 准备 → 编译。用法见下面的 USAGE（node react-native/build.mjs --help）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appsIn, cli, isMain, needCmd, readConf, row, say, stackUsage, upstreamOf } from '../lib/common.mjs';
import { ReactNativeBuild } from './lib/common.mjs';

const STACK_DIR = path.dirname(fileURLToPath(import.meta.url));

const USAGE = stackUsage('react-native', '把一个 React Native / Expo 开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → 装依赖 → 准备 → 编译。', {
  env: `  NODE_CMD_PREFIX     怎么切到项目要的 Node 版本，%s 是版本号，
                      例如 "mise exec node@%s --"；不设就用 PATH 上的 node`,
});

export function listApps() {
  row(['项目', 18], ['RN', 8], ['Expo', 8], ['Node', 9], ['上游']);
  for (const app of appsIn(STACK_DIR)) {
    const c = readConf(path.join(STACK_DIR, app, 'app.conf'));
    row([app, 18], [c.RN, 8], [c.EXPO || '-', 8], [c.NODE, 9], [upstreamOf(c)]);
  }
}

/** 一个项目从克隆到编译的每一步。项目特有的步骤在 <项目>/prepare.mjs 里：beforeDoctor、afterDoctor、afterPod */
async function flow(b) {
  const c = b.conf;
  say(`${b.app}：${c.REPO} @ ${b.commit7}，React Native ${c.RN}${c.EXPO ? `，Expo ${c.EXPO}` : ''}，Node ${c.NODE}`);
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
  await b.hook('beforeDoctor', 'doctor 之前');
  b.doctor();
  await b.hook('afterDoctor', 'doctor 之后');
  b.podInstall();
  await b.hook('afterPod', 'pod install 之后');
  b.removeCaps();
  if (b.stopAfter === 'prepare') return;

  b.buildApp(b.buildArgs);
}

export const main = argv => cli({ stackDir: STACK_DIR, usage: USAGE, listApps, BuildClass: ReactNativeBuild, flow }, argv);
if (isMain(import.meta.url)) await main(process.argv.slice(2));
