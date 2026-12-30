// Cordova 的步骤。由 cordova/build.mjs 引入，不单独运行。
// Cordova 的工程是网页套在原生壳里：先把网页构建到 www/，cordova platform add ios 生成 platforms/ios（一般不进仓库），
// cordova prepare ios 把 www/ 和插件放进 iOS 工程，再按普通 Xcode 工程编。不用 cordova build ios：编译、出 ipa 交给 kxbuild build。
// 装 JS 依赖、构建网页、pod install、doctor、编译和 Capacitor 的一样，继承它的，只是 iOS 工程在 platforms/ios。
// 用到 app.conf 的 REPO COMMIT SUBDIR SUBMODULES NODE PKG_MANAGER INSTALL_DIR INSTALL_ENV POD_ENV CORDOVA CORDOVA_IOS。
import fs from 'node:fs';
import path from 'node:path';
import { die, printMatches, readText, say, tail } from '../../lib/common.mjs';
import { CapacitorBuild } from '../../capacitor/lib/common.mjs';

export class CordovaBuild extends CapacitorBuild {
  static stack = 'cordova';
  static hooks = ['beforeWeb', 'afterPrepare', 'afterDoctor'];

  get iosDir() { return 'platforms/ios'; }

  /** cordova 命令：用 app.conf 的 CORDOVA 那个版本（npx 临时取，不用全局装），Node 是项目要的那个 */
  cordova(args, opts = {}) {
    if (!this.conf.CORDOVA) die('app.conf 里要写 CORDOVA（cordova 命令行的版本）');
    return this.run('npx', ['-p', `cordova@${this.conf.CORDOVA}`, 'cordova', ...args, '--no-telemetry'],
      { cwd: this.appDir, ...opts, env: { npm_config_yes: 'true', CI: '1', ...opts.env } });
  }

  /** cordova platform add ios@<CORDOVA_IOS>：生成 platforms/ios。已经有了就跳过（换版本要新克隆） */
  addPlatform() {
    const spec = this.conf.CORDOVA_IOS;
    if (!spec) die('app.conf 里要写 CORDOVA_IOS（cordova-ios 的版本）');
    if (fs.existsSync(path.join(this.appDir, this.iosDir))) {
      console.log(`${this.iosDir} 已经有了，不再 platform add`);
      return;
    }
    const log = this.nextLog('platform');
    say(`cordova platform add ios@${spec}（输出在 ${log}）`);
    this.cordova(['platform', 'add', `ios@${spec}`, '--nosave'], { log, fail: () => { tail(log, 25); return `cordova platform add 失败，看 ${log}`; } });
  }

  /** cordova prepare ios：把 www/ 复制进 platforms/ios，按 config.xml 和 package.json 装插件、写 Info.plist 和图标 */
  cordovaPrepare() {
    const log = this.nextLog('prepare');
    say(`cordova prepare ios（输出在 ${log}）`);
    this.cordova(['prepare', 'ios'], { log, fail: () => { tail(log, 25); return `cordova prepare ios 失败，看 ${log}`; } });
    printMatches(readText(log), /Installing "|Discovered plugin|warn|error/i, { width: 200, max: 15 });
  }
}
