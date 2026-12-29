// React Native 的步骤。由 react-native/build.mjs 引入，不单独运行。
// 用到 app.conf 的 REPO COMMIT SUBDIR SUBMODULES NODE PKG_MANAGER INSTALL_DIR INSTALL_ENV POD_ENV，
// 和 Build 算出来的 srcDir appDir confDir appLogDir。
import fs from 'node:fs';
import path from 'node:path';
import {
  Build, die, envWords, execWithPrefix, gitApplyIn, isDir, markOf, needCmd, printMatches, readMark, readText, removeLines, say, setLine, tail,
} from '../../lib/common.mjs';

// 要这个版本或更新的：更早的版本会碰上 kxbuild 的几个问题（hermesc 用成 macOS 版、-Wdocumentation 让 clang 崩溃、
// doctor 不再改 react-native-screens、C++ 文件带上依赖的 module map、xcrun 给的 clang 不认 -arch、
// 脚本阶段里本机 cc 链接到 Mach-O 的 ld、monorepo 里的 Expo 工程找不到上层的 node_modules、
// PATH 上没有苹果的 libtool、没有 xcodebuild -create-xcframework；依赖提升到根目录时 ExpoModulesJSI 找不到 react-native、
// 从源码编 expo-modules-core 时 Swift 编译器崩溃、Expo 的宏插件没有 Linux 版、
// 打开 C++ 互通的 Swift 代码引用了 iOS 18 才有的符号，装到更老的系统上一启动就退），到这个版本都修好了。
export const KXBUILD_MIN = '1.0.2026122914';

const MISE_HINT = '用 mise 的话设 NODE_CMD_PREFIX="mise exec node@%s --"';

export class ReactNativeBuild extends Build {
  static stack = 'react-native';
  static hooks = ['beforeDoctor', 'afterDoctor', 'afterPod'];
  static submoduleArgs = ['--recursive'];   // 子模块连同它们的子模块一起取

  setupDirs() {
    super.setupDirs();
    process.env.NODE = this.conf.NODE;
  }

  /**
   * 用项目要的 Node 版本运行一条命令。设了 NODE_CMD_PREFIX 就把里面的 %s 换成版本号放在命令前面，
   * 例如 NODE_CMD_PREFIX="mise exec node@%s --"；没设就直接运行。
   */
  run(cmd, args, opts) { return execWithPrefix(process.env.NODE_CMD_PREFIX, this.conf.NODE, cmd, args, opts); }

  checkTools() {
    needCmd('git', '请先安装 git。');
    needCmd('kxbuild', '请先安装 kxapp（https://www.kxapp.com），并把它的 bin 目录加进 PATH。');
    this.checkKxbuildVersion(KXBUILD_MIN);
    needCmd('pod', 'CocoaPods 随 kxbuild 一起装，在 kxbuild 的 bin 目录里。');
    needCmd('kxbuildfix', '它在 https://github.com/iosxqpa/kxbuildfix ，克隆后 go build -o kxbuildfix . ，再把所在目录加进 PATH。');
  }

  checkNode() {
    const want = this.conf.NODE;
    const have = this.run('node', ['--version'], { capture: true, quiet: true, check: false }).out.trim();
    if (!have) die(`运行不了 node。请先安装 Node ${want}；${MISE_HINT}。`);
    if (have !== `v${want}`) die(`这个项目要 Node ${want}，现在的是 ${have.replace(/^v/, '')}。\n换成 ${want} 再运行；${MISE_HINT}，脚本会自己切。`);
  }

  /** 装 JS 依赖，按锁文件装，不升级。锁文件没变、node_modules 还在就跳过。 */
  installDeps() {
    const { PKG_MANAGER: pm, INSTALL_DIR, SUBDIR, INSTALL_ENV } = this.conf;
    const sub = INSTALL_DIR || SUBDIR;
    const dir = sub ? path.join(this.srcDir, sub) : this.srcDir;
    let lock, cmd;
    if (pm === 'npm') [lock, cmd] = ['package-lock.json', ['npm', 'ci']];
    else if (pm === 'yarn') [lock, cmd] = ['yarn.lock', ['corepack', 'yarn', 'install', '--frozen-lockfile']];
    else if (pm === 'pnpm') [lock, cmd] = ['pnpm-lock.yaml', ['corepack', 'pnpm', 'install', '--frozen-lockfile']];
    else if (pm === 'bun') {
      // corepack 管不了 bun：用 npx 取 package.json 的 packageManager 写的那个版本，不用另外装
      const ver = String(JSON.parse(readText(path.join(dir, 'package.json'))).packageManager ?? '').match(/^bun@(.+)$/)?.[1];
      if (!ver) die(`${path.join(dir, 'package.json')} 的 packageManager 里没有写 bun 的版本`);
      [lock, cmd] = ['bun.lock', ['npx', '--yes', `bun@${ver}`, 'install', '--frozen-lockfile']];
    } else die(`app.conf 里的 PKG_MANAGER 只能是 npm、yarn、pnpm、bun：${pm}`);
    if (!fs.existsSync(path.join(dir, lock))) {
      // 上游没有提交锁文件：依赖按 package.json 的范围解，每次可能解到不同的版本
      console.log(`上游没有提交 ${lock}，依赖按 package.json 解到当时最新的版本。`);
      cmd = pm === 'npm' ? ['npm', 'install'] : cmd.slice(0, -1);   // 去掉最后的 --frozen-lockfile
      lock = 'package.json';
    }
    const mark = path.join(this.srcDir, '.git', `installed-${this.app}`);
    const sum = markOf(path.join(dir, lock), path.join(dir, 'package.json'));
    if (isDir(path.join(dir, 'node_modules')) && readMark(mark) === sum) {
      console.log(`JS 依赖已经装过：${path.join(dir, 'node_modules')}`);
      return;
    }
    const log = this.nextLog('install');
    say(`${cmd.join(' ')}${INSTALL_ENV ? `（${INSTALL_ENV}）` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    this.run(cmd[0], cmd.slice(1), {
      cwd: dir, log, env: { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0', ...envWords(INSTALL_ENV) },
      fail: () => { tail(log, 20); return `装 JS 依赖失败，看 ${log}`; },
    });
    fs.writeFileSync(mark, sum + '\n');
    console.log(`装好了，${Math.floor((Date.now() - t0) / 1000)} 秒。`);
  }

  /**
   * 给 node_modules 里的依赖打补丁：<项目>/patches/<包名>.patch，包名里的 / 写成 +（和 patch-package 一样），
   * 路径相对于那个包的目录。从工程目录往上找 node_modules/<包名>（monorepo 的依赖可能装在仓库根目录）。
   * 重新装依赖会冲掉这些改动，所以每次运行都检查一遍，已经打过的跳过。
   * 第一行只写着「kxbuild-workaround: <问题>」的补丁整个是绕开那个问题的，--skip <问题> 时不打（打过的撤掉）；
   * 后面还有说明的（只有其中一处是）照样打。
   */
  patchNodeModules() {
    const pdir = path.join(this.confDir, 'patches');
    if (!isDir(pdir)) return;
    say('给 node_modules 里的依赖打补丁');
    for (const name of fs.readdirSync(pdir).filter(f => f.endsWith('.patch')).sort()) {
      const p = path.join(pdir, name), pkg = name.slice(0, -6).replace(/\+/g, '/');
      const id = readText(p).split('\n')[0].match(/^kxbuild-workaround: ([a-z0-9-]*)$/)?.[1];
      let d = this.appDir;
      while (!fs.existsSync(path.join(d, 'node_modules', pkg, 'package.json')) && path.dirname(d) !== d) d = path.dirname(d);
      if (!fs.existsSync(path.join(d, 'node_modules', pkg, 'package.json'))) die(`找不到依赖 ${pkg}（装依赖没成功？）`);
      d = path.join(d, 'node_modules', pkg);
      const applied = gitApplyIn(d, p, ['-R', '--check'], { quiet: true });
      if (id && this.skipped(id)) {
        if (applied) {
          if (!gitApplyIn(d, p, ['-R'])) die(`撤不掉补丁：${p} → ${d}`);
          console.log(`  ${pkg}：撤掉了绕开 ${id} 的补丁（--skip ${id}）`);
        } else console.log(`  ${pkg}：跳过绕开 ${id} 的补丁（--skip ${id}）`);
        continue;
      }
      if (applied) console.log(`  ${pkg}：已经打过`);
      else if (gitApplyIn(d, p)) console.log(`  ${pkg}：打上了`);
      else die(`补丁打不上：${p} → ${d}（依赖的版本变了？）`);
    }
  }

  /** kxbuild doctor <工程>：识别 React Native / Expo 工程，改好工程里的几处；没有 ios/ 的 Expo 工程由它跑 expo prebuild 生成。 */
  doctor() {
    const log = this.nextLog('doctor');
    say(`kxbuild doctor（输出在 ${log}）`);
    this.run('kxbuild', ['doctor', '-v', this.appDir], { log, fail: () => { tail(log, 20); return `kxbuild doctor 失败，看 ${log}`; } });
    if (!fs.existsSync(path.join(this.appDir, 'ios/Podfile'))) die(`doctor 之后没有 ios/Podfile，看 ${log}`);
    printMatches(readText(log), /Detected (React Native|Expo)|prebuild/, { width: 200, max: 5 });
  }

  /** pod install。POD_ENV 里的环境变量（比如 NO_FLIPPER=1）加在前面。 */
  podInstall() {
    const { POD_ENV } = this.conf;
    const log = this.nextLog('pod');
    say(`pod install${POD_ENV ? `（${POD_ENV}）` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    this.run('pod', ['install'], {
      cwd: path.join(this.appDir, 'ios'), log, env: envWords(POD_ENV),
      fail: () => { printMatches(readText(log), /^\[!\]|error/, { width: 300, max: 10 }); return `pod install 失败，看 ${log}`; },
    });
    printMatches(readText(log), /Pod installation complete/);
    console.log(`${Math.floor((Date.now() - t0) / 1000)} 秒。`);
  }

  /** pod install 之后才有的 .xcworkspace */
  workspace() {
    const ws = fs.readdirSync(path.join(this.appDir, 'ios')).filter(f => f.endsWith('.xcworkspace')).sort()[0];
    if (!ws) die('ios/ 里没有 .xcworkspace（pod install 没成功？）');
    return `ios/${ws}`;
  }

  /** 去掉工程里声明的能力（通配符描述文件给不了）。 */
  removeCaps() {
    say('kxbuildfix appcaps rm-cap --all（去掉工程里声明的能力）');
    this.runTail('kxbuildfix', ['appcaps', 'rm-cap', path.join(this.appDir, this.workspace()), '--all'], 6);
  }

  /** kxbuild build，输出写到下一个 buildN.log。 */
  buildApp(args) {
    const log = this.nextLog('build'), ws = this.workspace();
    const flags = this.buildFlags(args);
    say(`kxbuild build ${ws} -c Release${flags.length ? ` ${flags.join(' ')}` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    // CI=1：打包 JS 时 Metro 不监视文件（编 Release 用不到）。开着 VS Code 之类的编辑器时 inotify 的额度可能被占满，
    // Metro 一监视就报 ENOSPC: System limit for number of file watchers reached。
    const { code } = this.run('kxbuild', ['build', ws, '-c', 'Release', ...flags], { cwd: this.appDir, log, env: { CI: '1' }, check: false });
    const secs = Math.floor((Date.now() - t0) / 1000);
    if (code !== 0) {
      printMatches(readText(log), /error:|Error:|fatal/, { numbers: true, width: 300, max: 12 });
      this.skipResult(false);
      die(`编译失败（${secs} 秒），完整输出在 ${log}。日志最后一行常常只是 PhaseScriptExecution failed，真正的原因在前面，搜 error: 或 Error:`);
    }
    console.log(`编译成功，${secs} 秒。`);
    this.printIpas(path.join(this.appDir, 'ios/build'));
    this.skipResult(true);
  }

  /** 往 ios/.xcode.env.local（doctor 写的本机设置，不进 git）里设一个变量，已经有同名的就换掉。 */
  setXcodeEnv(name, value) {
    setLine(path.join(this.appDir, 'ios/.xcode.env.local'), `export ${name}=`, `export ${name}="${value}"`);
    console.log(`ios/.xcode.env.local：export ${name}="${value}"`);
  }

  /** 从 ios/.xcode.env.local 里去掉一个变量。 */
  unsetXcodeEnv(name) {
    if (removeLines(path.join(this.appDir, 'ios/.xcode.env.local'), `export ${name}=`)) console.log(`ios/.xcode.env.local：去掉了 ${name}`);
  }
}
