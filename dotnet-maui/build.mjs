#!/usr/bin/env node
// 把一个 .NET MAUI 开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → doctor → 装 workload → 编译。
// 用法见下面的 USAGE（node dotnet-maui/build.mjs --help）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appsIn, cli, isMain, needCmd, readConf, row, say, stackUsage, upstreamOf } from '../lib/common.mjs';
import { DotnetMauiBuild } from './lib/common.mjs';

const STACK_DIR = path.dirname(fileURLToPath(import.meta.url));

const USAGE = stackUsage('dotnet-maui', '把一个 .NET MAUI 开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → doctor → 装 workload → 编译。', {
  env: `  DOTNET_ROOT_CMD     怎么找到项目要的 .NET SDK，%s 是 app.conf 里的 DOTNET_SDK，输出 SDK 的目录，
                      例如 "mise where dotnet@%s"；不设就用 PATH 上的 dotnet`,
});

export function listApps() {
  row(['项目', 18], ['.NET SDK', 10], ['上游']);
  for (const app of appsIn(STACK_DIR)) {
    const c = readConf(path.join(STACK_DIR, app, 'app.conf'));
    row([app, 18], [c.DOTNET_SDK || '-', 10], [upstreamOf(c)]);
  }
}

/** 一个项目从克隆到编译的每一步。项目特有的步骤在 <项目>/prepare.mjs 里：beforeDoctor、afterDoctor */
async function flow(b) {
  const c = b.conf;
  say(`${b.app}：${c.REPO} @ ${b.commit7}${c.DOTNET_SDK ? `，.NET SDK ${c.DOTNET_SDK}` : ''}`);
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
  b.setupDotnet();
  await b.hook('beforeDoctor', 'doctor 之前');
  // 在 Linux 上要先 doctor 再装 workload：doctor 给 iOS workload 的清单加上 Linux，装好以后再 doctor 一次把 kxbuild 接进去
  b.doctor();
  if (b.installWorkload()) b.doctor();
  await b.hook('afterDoctor', 'doctor 之后');
  for (const w of DotnetMauiBuild.workarounds) await b.step(w);
  if (b.stopAfter === 'prepare') return;

  b.buildApp(b.buildArgs);
}

export const main = argv => cli({ stackDir: STACK_DIR, usage: USAGE, listApps, BuildClass: DotnetMauiBuild, flow }, argv);
if (isMain(import.meta.url)) await main(process.argv.slice(2));
