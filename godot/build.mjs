#!/usr/bin/env node
// 把一个 Godot 开源游戏编译成 iOS App：拉上游指定提交 → 打补丁 → 写 iOS 导出预设 → Godot 命令行导出 Xcode 工程 → doctor → 编译。
// 用法见下面的 USAGE（node godot/build.mjs --help）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appsIn, cli, isMain, needCmd, readConf, row, say, stackUsage, upstreamOf } from '../lib/common.mjs';
import { GodotBuild } from './lib/common.mjs';

const STACK_DIR = path.dirname(fileURLToPath(import.meta.url));

const USAGE = stackUsage('godot', '把一个 Godot 开源游戏编译成 iOS App：拉上游指定提交 → 打补丁 → 写 iOS 导出预设 → Godot 命令行导出 Xcode 工程 → doctor → 编译。', {
  env: `  IOS_TEAM_ID         签名证书的 Team ID，导出前写进 iOS 预设（Godot 导出 iOS 时一定要有）
  GODOT_CMD_PREFIX    怎么切到项目要的 Godot 版本，%s 是 app.conf 里的 GODOT，
                      例如 "mise exec godot@%s-stable --"；不设就用 PATH 上的 godot`,
});

export function listApps() {
  row(['项目', 36], ['Godot', 8], ['上游']);
  for (const app of appsIn(STACK_DIR)) {
    const c = readConf(path.join(STACK_DIR, app, 'app.conf'));
    row([app, 36], [c.GODOT || '-', 8], [upstreamOf(c)]);
  }
}

/** 一个项目从克隆到编译的每一步。项目特有的步骤在 <项目>/prepare.mjs 里：beforeClone、beforeExport、afterExport、afterDoctor、afterBuild */
async function flow(b) {
  const c = b.conf;
  say(`${b.app}：${c.REPO}${c.SUBDIR ? ` (${c.SUBDIR})` : ''} @ ${b.commit7}，Godot ${c.GODOT}`);
  console.log(`克隆：${b.srcDir}`);
  console.log(`日志：${b.appLogDir}`);
  await b.hook('beforeClone', '开始之前');
  b.checkSkips();
  needCmd('git', '请先安装 git。');
  b.refreshClone();
  b.fetchSource();
  b.applyPatch();
  b.applyWorkarounds();
  b.applyExtras();
  if (b.stopAfter === 'patch') return;

  needCmd('kxbuild', '请先安装 kxapp（https://www.kxapp.com），并把它的 bin 目录加进 PATH。');
  b.checkTools();
  b.writePreset();
  await b.hook('beforeExport', '导出之前');
  b.exportProject();
  await b.hook('afterExport', '导出之后');
  b.doctor();
  await b.hook('afterDoctor', 'doctor 之后');
  if (b.stopAfter === 'prepare') return;

  b.buildApp(b.buildArgs);
  await b.hook('afterBuild', '编译之后');
}

export const main = argv => cli({ stackDir: STACK_DIR, usage: USAGE, listApps, BuildClass: GodotBuild, flow }, argv);
if (isMain(import.meta.url)) await main(process.argv.slice(2));
