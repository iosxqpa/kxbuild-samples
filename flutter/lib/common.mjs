// Flutter 的步骤。由 flutter/build.mjs 引入，不单独运行。
// 用到 app.conf 的 REPO COMMIT SUBDIR FLUTTER SUBMODULES KEEP_FILES，和 Build 算出来的 srcDir appDir confDir appLogDir。
import fs from 'node:fs';
import path from 'node:path';
import {
  Build, copyEntry, die, exec, execWithPrefix, gitApplyIn, isDir, listFiles, needCmd, printMatches, readIfExists, readText, say, tail,
} from '../../lib/common.mjs';

// 1.0.2026120416 起 kxbuild doctor 自己把插件包接进工程、在 Flutter 3.50.x 上也能改好 Flutter 工具，
// 之前的版本要另外跑 kxbuildfix flutter spm-link、spm-enable（已废弃），所以要求这个版本以上。
export const KXBUILD_MIN = '1.0.2026120416';

const MISE_HINT = '用 mise 的话设 FLUTTER_CMD_PREFIX="mise exec flutter@%s --"';

export class FlutterBuild extends Build {
  static stack = 'flutter';
  static hooks = ['beforeDoctor', 'afterDoctor'];

  setupDirs() {
    super.setupDirs();
    process.env.FLUTTER = this.conf.FLUTTER;
  }

  /**
   * 用项目要的 Flutter 版本运行一条命令。设了 FLUTTER_CMD_PREFIX 就把里面的 %s 换成版本号放在命令前面，
   * 例如 FLUTTER_CMD_PREFIX="mise exec flutter@%s --"；没设就直接运行。
   */
  run(cmd, args, opts) { return execWithPrefix(process.env.FLUTTER_CMD_PREFIX, this.conf.FLUTTER, cmd, args, opts); }

  checkTools() {
    needCmd('git', '请先安装 git。');
    needCmd('kxbuild', '请先安装 kxbuild（https://www.kxbuild.net），并把它的 bin 目录加进 PATH。');
    this.checkKxbuildVersion(KXBUILD_MIN);
    needCmd('kxbuildfix', '它在 https://github.com/iosxqpa/kxbuildfix ，克隆后 go build -o kxbuildfix . ，再把所在目录加进 PATH。');
  }

  checkFlutter() {
    const want = this.conf.FLUTTER;
    const { out } = this.run('flutter', ['--version'], { capture: 'all', check: false });
    // 第一行前面可能有别的提示（等另一个 flutter 命令、欢迎语），所以找以 Flutter 开头的那一行
    const have = out.split('\n').map(l => l.trim().split(/\s+/)).find(f => f[0] === 'Flutter' && /^[0-9]/.test(f[1] ?? ''))?.[1];
    if (!have) die(`${out.split('\n').slice(0, 5).join('\n')}\n运行不了 flutter。请先安装 Flutter ${want}；${MISE_HINT}。`);
    if (have !== want) die(`这个项目要 Flutter ${want}，现在的是 ${have}。\n换成 ${want} 再运行；${MISE_HINT}，脚本会自己切。`);
  }

  /**
   * 把 flutter/<项目>/files/ 里的文件按同样的相对路径放进上游仓库（上游没带、但编译要用的文件）。
   * app.conf 的 KEEP_FILES 里列出的文件只在上游目录里还没有时才放：那是给你换成自己内容的文件（比如登录参数），
   * 放进去之后改了，再运行不会被盖掉。
   */
  copyFiles() {
    const dir = path.join(this.confDir, 'files');
    if (!isDir(dir)) return;
    const keep = (this.conf.KEEP_FILES ?? '').split(/\s+/).filter(Boolean);
    console.log('放进去的文件：');
    for (const f of listFiles(dir).sort()) {
      const dst = path.join(this.srcDir, f);
      if (fs.existsSync(dst) && keep.includes(f)) { console.log(`  ${f}（已经有了，不覆盖）`); continue; }
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      copyEntry(path.join(dir, f), dst);
      console.log(`  ${f}`);
    }
  }

  /**
   * kxbuild doctor <工程>：装依赖、生成 Flutter 的文件。依赖没解出来时它的退出码也是 0，所以要看输出。
   * 输出在下一个 doctorN.log，记在 doctorLog 里（podInstall 要看）。
   */
  doctor() {
    const log = this.doctorLog = this.nextLog('doctor');
    say(`kxbuild doctor（输出在 ${log}）`);
    this.run('kxbuild', ['doctor', this.appDir], { log, fail: () => { tail(log, 20); return `kxbuild doctor 失败，看 ${log}`; } });
    const text = readText(log);
    if (/version solving failed|pub get failed/.test(text)) {
      printMatches(text, /version solving failed|Because |because |requires /, { width: 300, max: 10 });
      die(`依赖没装上，看 ${log}`);
    }
    if (!fs.existsSync(path.join(this.appDir, 'ios/Flutter/Generated.xcconfig'))) die(`doctor 之后没有 ios/Flutter/Generated.xcconfig，看 ${log}`);
  }

  /** doctor 之后、编译之前，每个项目都做的修复。每一步都可以重复运行。 */
  fixProject() {
    say('kxbuildfix flutter sdk-path');
    this.runTail('kxbuildfix', ['flutter', 'sdk-path', this.appDir], 2);
    // 没有带原生代码的插件时不会有 .flutter-plugins-dependencies，也就没有要改的
    if (fs.existsSync(path.join(this.appDir, '.flutter-plugins-dependencies'))) {
      say('kxbuildfix flutter sh-to-bash');
      this.runTail('kxbuildfix', ['flutter', 'sh-to-bash', this.appDir], 6);
    }
  }

  /** 有 Podfile，并且有插件只支持 CocoaPods，或者工程里留着 CocoaPods 的检查步骤，就 pod install。 */
  podInstall() {
    const ios = path.join(this.appDir, 'ios');
    if (!fs.existsSync(path.join(ios, 'Podfile'))) return;
    if (readText(this.doctorLog).includes('No plugin needs CocoaPods') &&
        !readIfExists(path.join(ios, 'Runner.xcodeproj/project.pbxproj')).includes('Check Pods Manifest.lock')) return;
    needCmd('pod', 'CocoaPods 随 kxbuild 一起装，在 kxbuild 的 bin 目录里。');
    const log = this.nextLog('pod');
    say(`pod install（输出在 ${log}）`);
    this.run('pod', ['install'], {
      cwd: ios, log,
      fail: () => { printMatches(readText(log), /^\[!\]|error/, { width: 300, max: 10 }); return `pod install 失败，看 ${log}`; },
    });
    printMatches(readText(log), /Pod installation complete/);
  }

  /** 去掉工程里声明的能力（通配符描述文件给不了）。放在 pod install 之后：工程引用了 Pods 而 Pods 还没装时，kxbuild 会多输出一行警告，kxbuildfix 读不了。 */
  removeCaps() {
    say('kxbuildfix appcaps rm-cap --all（去掉工程里声明的能力）');
    this.runTail('kxbuildfix', ['appcaps', 'rm-cap', this.appDir, '--all'], 6);
  }

  /** kxbuild build，输出写到下一个 buildN.log。 */
  buildApp(args) {
    const log = this.nextLog('build');
    const ws = isDir(path.join(this.appDir, 'ios/Runner.xcworkspace')) ? 'ios/Runner.xcworkspace' : 'ios/Runner.xcodeproj';
    const flags = this.buildFlags(args);
    say(`kxbuild build ${ws} -c Release${flags.length ? ` ${flags.join(' ')}` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    const { code } = this.run('kxbuild', ['build', ws, '-c', 'Release', ...flags], { cwd: this.appDir, log, check: false });
    const secs = Math.floor((Date.now() - t0) / 1000);
    if (code !== 0) {
      printMatches(readText(log), /Error:|error:|fatal/, { numbers: true, exclude: /frontend_server|flutter --verbose assemble|gen_snapshot|impellerc/, width: 300, max: 12 });
      this.skipResult(false);
      die(`编译失败（${secs} 秒），完整输出在 ${log}。日志最后一行常常只是 PhaseScriptExecution failed，真正的原因在前面，搜 Error: 或 error:`);
    }
    console.log(`编译成功，${secs} 秒。`);
    this.printIpas(path.join(this.appDir, 'ios/build'));
    this.skipResult(true);
  }

  /**
   * 用另一个版本的 Flutter 运行一条命令（只用来生成代码，不参与编译，所以不用被 kxbuild 支持）。
   * 设了 FLUTTER_CMD_PREFIX 就用它切；没设就要用环境变量 sdkVar 指出那个 SDK 的目录。
   */
  runFlutter(version, sdkVar, cmd, args, opts = {}) {
    if (process.env.FLUTTER_CMD_PREFIX) return execWithPrefix(process.env.FLUTTER_CMD_PREFIX, version, cmd, args, opts);
    const sdk = process.env[sdkVar];
    if (!sdk) die(`这一步要用 Flutter ${version}。设 FLUTTER_CMD_PREFIX（如 "mise exec flutter@%s --"），或者设 ${sdkVar}=<Flutter ${version} 的 SDK 目录>。`);
    return exec(cmd, args, { ...opts, env: { ...opts.env, PATH: `${path.join(sdk, 'bin')}${path.delimiter}${process.env.PATH}` } });
  }

  /** 给依赖缓存（~/.pub-cache、~/.cargo）里的源码打补丁。dir 里的 file 已经有 mark 这段文字就跳过。 */
  patchDep(dir, patch, file, mark) {
    const f = path.join(dir, file);
    if (!fs.existsSync(f)) die(`找不到要改的依赖：${f}（依赖的版本变了？）`);
    if (readText(f).includes(mark)) console.log(`已经改过：${f}`);
    else if (!gitApplyIn(dir, patch)) die(`补丁打不上：${patch} → ${dir}`);
  }
}
