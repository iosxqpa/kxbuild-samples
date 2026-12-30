// Godot 的步骤。由 godot/build.mjs 引入，不单独运行。
// kxbuild 编的是 Godot 导出的 Xcode 工程：先用 Godot 的命令行（headless，不开编辑器）导入资源、按 iOS 导出预设导出，
// 不在 Mac 上时 Godot 只写出 Xcode 工程、不出 ipa，再把这个工程交给 kxbuild doctor、kxbuild build。
// 用到 app.conf 的 REPO COMMIT SUBDIR GODOT，和 Build 算出来的 srcDir appDir confDir appLogDir。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Build, die, exec, execWithPrefix, isDir, isFile, printMatches, readText, say, tail } from '../../lib/common.mjs';

/** export_presets.cfg 里一节一节的：[preset.N] 和 [preset.N.options]，返回 iOS 预设的 { name, index, exportPath } */
function iosPreset(text, file) {
  const sections = [...text.matchAll(/^\[preset\.(\d+)\]\n([\s\S]*?)(?=^\[|(?![\s\S]))/gm)];
  const value = (body, key) => body.match(new RegExp(`^${key}="(.*)"$`, 'm'))?.[1];
  const ios = sections.filter(([, , body]) => value(body, 'platform') === 'iOS');
  if (ios.length !== 1) die(`${file} 里要有一个 platform="iOS" 的预设（现在有 ${ios.length} 个）`);
  const [, index, body] = ios[0];
  const exportPath = value(body, 'export_path');
  if (!exportPath || !exportPath.endsWith('.ipa')) die(`${file} 的 iOS 预设要写 export_path="<目录>/<名字>.ipa"（Xcode 工程就叫 <名字>.xcodeproj）`);
  return { name: value(body, 'name'), index, exportPath };
}

export class GodotBuild extends Build {
  static stack = 'godot';
  static hooks = ['beforeClone', 'beforeExport', 'afterExport', 'afterDoctor', 'afterBuild'];

  /** Godot 命令：app.conf 的 GODOT 那个版本。设了 GODOT_CMD_PREFIX（如 "mise exec godot@%s-stable --"）就加在前面，不然用 PATH 上的 godot */
  godot(args, opts = {}) {
    return execWithPrefix(process.env.GODOT_CMD_PREFIX, this.conf.GODOT, 'godot', args, { cwd: this.appDir, ...opts });
  }

  /**
   * 写了 SUBDIR 的（一个仓库里有好多个 Godot 工程，比如 godot-demo-projects）只稀疏检出这个目录：
   * Godot 的工程只能用自己目录（res://）里的文件，别的目录用不到。只取这个提交、只下这个目录里的文件
   */
  fetchSource(srcDir = this.srcDir, prevSrcDir = this.prevSrcDir) {
    const { SUBDIR, REPO, COMMIT } = this.conf;
    if (!SUBDIR || isDir(path.join(srcDir, '.git'))) return super.fetchSource(srcDir, prevSrcDir);
    fs.mkdirSync(srcDir, { recursive: true });
    const git = (...a) => exec('git', ['-C', srcDir, ...a]);
    git('init', '-q');
    git('remote', 'add', 'origin', REPO);
    git('sparse-checkout', 'set', SUBDIR);
    git('fetch', '--depth', '1', '--filter=blob:none', 'origin', COMMIT);
    git('checkout', '-q', 'FETCH_HEAD');
    console.log(`克隆到 ${srcDir}（只检出 ${SUBDIR}）`);
  }

  checkTools() {
    if (!this.conf.GODOT) die(`${this.app}/app.conf 里要写 GODOT（导出用的 Godot 版本）`);
    const { code, out } = this.godot(['--version'], { capture: true, quiet: true, check: false });
    if (code !== 0) die(`运行不了 Godot ${this.conf.GODOT}。装好它（见 godot/README.md），放进 PATH 或者设 GODOT_CMD_PREFIX。`);
    const v = out.trim().split('\n').pop();
    console.log(`Godot：${v}`);
    if (!v.startsWith(`${this.conf.GODOT}.`)) die(`这个项目要用 Godot ${this.conf.GODOT} 导出，现在是 ${v}。设 GODOT_CMD_PREFIX 切到这个版本（见 godot/README.md）。`);
    // 导出模板只在 Linux 上查：Windows、macOS 上的位置不一样，缺了 Godot 导出时自己会报
    if (process.platform === 'linux') {
      const data = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
      const zip = path.join(data, 'godot', 'export_templates', `${v.split('.').slice(0, -2).join('.')}`, 'ios.zip');
      if (!isFile(zip)) die(`没有 Godot ${this.conf.GODOT} 的 iOS 导出模板：${zip}（见 godot/README.md 的「导出模板」）`);
    }
    if (!process.env.IOS_TEAM_ID) die('没有设 IOS_TEAM_ID（签名证书的 Team ID，导出时写进 iOS 预设），写在 local.env 里，见 godot/README.md。');
  }

  /**
   * iOS 导出预设：项目目录里有 export_presets.cfg（上游没有这个文件，.gitignore 也忽略它）就复制进工程；
   * 上游自己有的，iOS 预设由 project.patch 加。再把 iOS 预设的 App Store Team ID 填成 IOS_TEAM_ID：这个值因人而异，不进补丁
   */
  writePreset() {
    const mine = path.join(this.confDir, 'export_presets.cfg'), file = path.join(this.appDir, 'export_presets.cfg');
    if (isFile(mine)) fs.copyFileSync(mine, file);
    if (!isFile(file)) die(`工程里没有 export_presets.cfg：项目目录里放一份，或者在 project.patch 里加 iOS 预设`);
    let text = readText(file);
    const p = iosPreset(text, file);
    const head = `[preset.${p.index}.options]\n`, at = text.indexOf(head);
    if (at < 0) die(`${file} 里没有 [preset.${p.index}.options]`);
    const start = at + head.length, end = text.indexOf('\n[', start) < 0 ? text.length : text.indexOf('\n[', start) + 1;
    let opts = text.slice(start, end);
    const line = `application/app_store_team_id="${process.env.IOS_TEAM_ID}"`;
    opts = /^application\/app_store_team_id=/m.test(opts) ? opts.replace(/^application\/app_store_team_id=.*$/m, line) : `${line}\n${opts}`;
    text = text.slice(0, start) + opts + text.slice(end);
    fs.writeFileSync(file, text);
    this.preset = p;
    const bundle = opts.match(/^application\/bundle_identifier="(.*)"$/m)?.[1];
    console.log(`iOS 导出预设「${p.name}」：导出到 ${p.exportPath}，Bundle ID ${bundle || '（没填）'}`);
  }

  /** 导出的 Xcode 工程：export_path 的 <名字>.ipa 换成 <名字>.xcodeproj，相对 appDir */
  get xcodeproj() { return this.preset.exportPath.replace(/\.ipa$/, '.xcodeproj'); }

  /**
   * 导入资源（第一次打开工程要做的那一步，生成 .godot/）、再按 iOS 预设导出 Release，输出都写到下一个 exportN.log。
   * 导出目录在工程里面时，上一级先放一个空的 .gdignore，不然下一次导入会把导出的东西当成资源扫一遍；导出目录要已经在
   */
  exportProject() {
    const out = path.join(this.appDir, path.dirname(this.preset.exportPath));
    fs.mkdirSync(out, { recursive: true });
    const top = path.join(this.appDir, this.preset.exportPath.split('/')[0]);
    if (top !== this.appDir && isDir(top) && !isFile(path.join(top, '.gdignore'))) fs.writeFileSync(path.join(top, '.gdignore'), '');
    const log = this.nextLog('export');
    say(`godot --headless --import（输出在 ${log}）`);
    let t0 = Date.now();
    this.godot(['--headless', '--path', '.', '--import'], { log, fail: () => { tail(log, 20); return `导入资源失败，看 ${log}`; } });
    console.log(`导入完，${Math.floor((Date.now() - t0) / 1000)} 秒`);
    say(`godot --headless --export-release "${this.preset.name}" ${this.preset.exportPath}（输出接在 ${log} 后面）`);
    t0 = Date.now();
    // 第一次导入时资源还没导完就有脚本、主题先读，会报一串 Failed loading resource，导出时就没有了：只看导出这一段的输出
    const from = readText(log).length;
    const { code } = this.godot(['--headless', '--path', '.', '--export-release', this.preset.name, this.preset.exportPath], { log, check: false });
    printMatches(readText(log).slice(from), /ERROR:|\.ipa|macOS/, { exclude: /already connected|still in use at exit|leaked at exit/, width: 200, max: 12 });
    if (code !== 0 || !isDir(path.join(this.appDir, this.xcodeproj))) die(`导出失败（退出码 ${code}），看 ${log}`);
    console.log(`导出完，${Math.floor((Date.now() - t0) / 1000)} 秒：${this.xcodeproj}`);
  }

  /** kxbuild doctor <工程> */
  doctor() {
    const log = this.nextLog('doctor');
    say(`kxbuild doctor ${this.xcodeproj}（输出在 ${log}）`);
    exec('kxbuild', ['doctor', '-v', path.join(this.appDir, this.xcodeproj)], { log, fail: () => { tail(log, 20); return `kxbuild doctor 失败，看 ${log}`; } });
  }

  /** kxbuild build <工程> -c Release，输出写到下一个 buildN.log；ipa 在导出目录的 build/ 里 */
  buildApp(args) {
    const log = this.nextLog('build');
    const flags = this.buildFlags(args);
    say(`kxbuild build ${this.xcodeproj} -c Release${flags.length ? ` ${flags.join(' ')}` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    const { code } = exec('kxbuild', ['build', this.xcodeproj, '-c', 'Release', ...flags], { cwd: this.appDir, log, check: false });
    const secs = Math.floor((Date.now() - t0) / 1000);
    if (code !== 0) {
      printMatches(readText(log), /(^|: )(fatal )?error: |^ERROR /, { numbers: true, width: 300, max: 12 });
      this.skipResult(false);
      die(`编译失败（${secs} 秒），完整输出在 ${log}，搜 error:`);
    }
    console.log(`编译成功，${secs} 秒。`);
    this.printIpas(path.join(this.appDir, path.dirname(this.xcodeproj), 'build'));
    this.skipResult(true);
  }
}
