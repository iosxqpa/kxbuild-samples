#!/usr/bin/env node
// 把一个 Kotlin Multiplatform（含 Compose Multiplatform）开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → doctor → 准备 → 编译。
// 用法见下面的 USAGE（node kotlin-multiplatform/build.mjs --help）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appsIn, cli, isMain, needCmd, readConf, row, say, stackUsage, upstreamOf } from '../lib/common.mjs';
import { KotlinMultiplatformBuild } from './lib/common.mjs';

const STACK_DIR = path.dirname(fileURLToPath(import.meta.url));

const USAGE = stackUsage('kotlin-multiplatform', '把一个 Kotlin Multiplatform（含 Compose Multiplatform）开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → doctor → 准备 → 编译。', {
  env: `  JDK_HOME_CMD        怎么找到项目要的 JDK，%s 是 app.conf 里的 JDK，输出 JDK 的目录，
                      例如 "mise where java@%s"；不设就用 JAVA_HOME`,
});

export function listApps() {
  row(['项目', 14], ['Kotlin', 8], ['Compose', 10], ['JDK', 34], ['上游']);
  for (const app of appsIn(STACK_DIR)) {
    const c = readConf(path.join(STACK_DIR, app, 'app.conf'));
    row([app, 14], [c.KOTLIN, 8], [c.COMPOSE || '-', 10], [c.JDK || '-', 34], [upstreamOf(c)]);
  }
}

/** 一个项目从克隆到编译的每一步。项目特有的步骤在 <项目>/prepare.mjs 里：beforeDoctor、afterDoctor、beforePod、afterPod */
async function flow(b) {
  const c = b.conf;
  say(`${b.app}：${c.REPO} @ ${b.commit7}，Kotlin ${c.KOTLIN}${c.COMPOSE ? `，Compose Multiplatform ${c.COMPOSE}` : ''}${c.JDK ? `，JDK ${c.JDK}` : ''}`);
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
  b.setupJdk();
  await b.hook('beforeDoctor', 'doctor 之前');
  b.doctor();
  await b.hook('afterDoctor', 'doctor 之后');
  if (b.hasPodfile()) {
    await b.hook('beforePod', 'pod install 之前');
    b.podInstall();
    await b.hook('afterPod', 'pod install 之后');
  }
  b.removeCaps();
  if (b.stopAfter === 'prepare') return;

  b.buildApp(b.buildArgs);
}

export const main = argv => cli({ stackDir: STACK_DIR, usage: USAGE, listApps, BuildClass: KotlinMultiplatformBuild, flow }, argv);
if (isMain(import.meta.url)) await main(process.argv.slice(2));
