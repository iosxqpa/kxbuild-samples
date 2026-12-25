// Capacitor 的步骤。由 capacitor/build.mjs 引入，不单独运行。
// Capacitor 的工程是网页（Ionic、Angular、React……）套在一个原生壳里：iOS 工程在 ios/App（app.conf 的 IOS_DIR 可以改），
// 先把网页构建到 capacitor.config 的 webDir，npx cap sync ios 把网页和插件同步进 iOS 工程，再按普通 Xcode 工程编。
// 装 JS 依赖、给 node_modules 打补丁、切 Node 版本、pod install 和 React Native 的一样，继承它的。
// 用到 app.conf 的 REPO COMMIT SUBDIR SUBMODULES NODE PKG_MANAGER INSTALL_DIR INSTALL_ENV POD_ENV IOS_DIR。
import fs from 'node:fs';
import path from 'node:path';
import { die, printMatches, readText, say, tail } from '../../lib/common.mjs';
import { ReactNativeBuild } from '../../react-native/lib/common.mjs';

export class CapacitorBuild extends ReactNativeBuild {
  static stack = 'capacitor';
  static hooks = ['beforeWeb', 'afterSync', 'afterDoctor'];
  static submoduleArgs = ['--recursive'];

  /** iOS 工程所在的目录（相对 appDir） */
  get iosDir() { return this.conf.IOS_DIR || 'ios/App'; }

  /** 构建网页：<包管理器> run build，输出到 capacitor.config 的 webDir。prepare.mjs 的 beforeWeb 可以先改环境、配置 */
  buildWeb() {
    const pm = this.conf.PKG_MANAGER || 'npm';
    const cmd = pm === 'npm' ? ['npm', 'run', 'build'] : ['corepack', pm, 'run', 'build'];
    const log = this.nextLog('web');
    say(`${cmd.join(' ')}（构建网页，输出在 ${log}）`);
    const t0 = Date.now();
    this.run(cmd[0], cmd.slice(1), {
      cwd: this.appDir, log, env: { CI: '1', NG_CLI_ANALYTICS: 'false', COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
      fail: () => { tail(log, 25); return `构建网页失败，看 ${log}`; },
    });
    console.log(`${Math.floor((Date.now() - t0) / 1000)} 秒。`);
  }

  /** npx cap sync ios：把网页复制进 iOS 工程，按装了的插件更新 CapApp-SPM/Package.swift（或 Podfile） */
  capSync() {
    const log = this.nextLog('sync');
    say(`npx cap sync ios（输出在 ${log}）`);
    this.run('npx', ['--no-install', 'cap', 'sync', 'ios'], {
      cwd: this.appDir, log, fail: () => { tail(log, 25); return `npx cap sync ios 失败，看 ${log}`; },
    });
    printMatches(readText(log), /\[warn\]|\[error\]|Sync finished/, { width: 300, max: 10 });
  }

  /**
   * 依赖用 CocoaPods 的（iOS 工程里有 Podfile、里面有 pod）才 pod install；用 Swift Package 的由 kxbuild 编的时候解析。
   * cordova-ios 5 起 platforms/ios 里总有一个 Podfile，插件不带 Pod 时是空的（pods-*.xcconfig 也是空的），Cordova 自己不会 pod install；
   * 这时装了反而会往工程里加检查 Podfile.lock 的脚本阶段，可 Pods 的 xcconfig 没接进来，编的时候报 The sandbox is not in sync with the Podfile.lock
   */
  podInstallIfNeeded() {
    const podfile = path.join(this.appDir, this.iosDir, 'Podfile');
    if (!fs.existsSync(podfile)) {
      console.log(`${this.iosDir} 里没有 Podfile：依赖用 Swift Package（CapApp-SPM），不用 pod install`);
      return;
    }
    if (!/^\s*pod\s+['"]/m.test(readText(podfile))) {
      console.log(`${this.iosDir}/Podfile 里没有依赖：不用 pod install`);
      return;
    }
    const { POD_ENV } = this.conf;
    const log = this.nextLog('pod');
    say(`pod install${POD_ENV ? `（${POD_ENV}）` : ''}（输出在 ${log}）`);
    this.run('pod', ['install'], {
      cwd: path.join(this.appDir, this.iosDir), log,
      fail: () => { printMatches(readText(log), /^\[!\]|error/, { width: 300, max: 10 }); return `pod install 失败，看 ${log}`; },
    });
  }

  /** 要编的工程：pod install 以后有 .xcworkspace 就用它，没有就用 .xcodeproj */
  workspace() {
    const dir = path.join(this.appDir, this.iosDir);
    if (!fs.existsSync(dir)) die(`没有 ${this.iosDir}（npx cap add ios 没做？）`);
    const files = fs.readdirSync(dir).sort();
    const ws = files.find(f => f.endsWith('.xcworkspace')) ?? files.find(f => f.endsWith('.xcodeproj'));
    if (!ws) die(`${this.iosDir} 里没有 .xcworkspace、.xcodeproj`);
    return `${this.iosDir}/${ws}`;
  }

  /** kxbuild doctor <工程>：检查编译要的环境 */
  doctor() {
    const log = this.nextLog('doctor'), ws = this.workspace();
    say(`kxbuild doctor ${ws}（输出在 ${log}）`);
    this.run('kxbuild', ['doctor', '-v', path.join(this.appDir, ws)], { log, fail: () => { tail(log, 20); return `kxbuild doctor 失败，看 ${log}`; } });
  }

  /** kxbuild build，输出写到下一个 buildN.log；ipa 在 iOS 工程目录的 build/ 里 */
  buildApp(args) {
    const log = this.nextLog('build'), ws = this.workspace();
    const flags = this.buildFlags(args);
    say(`kxbuild build ${ws} -c Release${flags.length ? ` ${flags.join(' ')}` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    const { code } = this.run('kxbuild', ['build', ws, '-c', 'Release', ...flags], { cwd: this.appDir, log, check: false });
    const secs = Math.floor((Date.now() - t0) / 1000);
    if (code !== 0) {
      // 只挑报错行：行首的 error:，或者「文件:行:列: error:」；方法名里的 …Error:（didFailLoadWithError:）不算
      printMatches(readText(log), /(^|: )(fatal )?error: |^ERROR /, { numbers: true, width: 300, max: 12 });
      this.skipResult(false);
      die(`编译失败（${secs} 秒），完整输出在 ${log}，搜 error:`);
    }
    console.log(`编译成功，${secs} 秒。`);
    this.printIpas(path.join(this.appDir, this.iosDir, 'build'));
    this.skipResult(true);
  }
}
