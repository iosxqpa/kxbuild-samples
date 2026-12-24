// .NET MAUI（和 .NET for iOS）的步骤。由 dotnet-maui/build.mjs 引入，不单独运行。
// 用到 app.conf 的 REPO COMMIT SUBDIR DOTNET_SDK WORKLOAD CSPROJ，和 Build 算出来的 srcDir appDir confDir appLogDir。
import fs from 'node:fs';
import path from 'node:path';
import { Build, die, exec, isDir, isExecutable, kxbuildWorkaround, needCmd, printMatches, readText, say, tail } from '../../lib/common.mjs';

// 要这个版本或更新的：doctor 认得 .NET 11 SDK，在 Linux 上放开 iOS workload 只给 Windows、macOS 装的限制，
// 把 kxbuild 的编译、签名接进 iOS workload。
export const KXBUILD_MIN = '1.0.2026122303';

const dotnetExe = root => path.join(root, process.platform === 'win32' ? 'dotnet.exe' : 'dotnet');

/**
 * kxbuild 带的 iOS SDK（27.1）比 .NET 11 的 iOS workload 要的（27.3）旧：Release 的托管注册器碰到 27.2、27.3 才有的类型就报 MT4162。
 * 改用动态注册器（运行时再注册，编译时不生成注册代码）。partial-static 能编过，但 App 一打开就崩（typeToken 无效）。
 * 只是一个编译参数，撤回不用做什么。
 */
function dynamicRegistrar(b) { b.addBuildSetting('Registrar=dynamic'); }

export class DotnetMauiBuild extends Build {
  static stack = 'dotnet-maui';
  static hooks = ['beforeDoctor', 'afterDoctor'];
  static workarounds = [kxbuildWorkaround('ios-sdk-older-than-dotnet-workload', dynamicRegistrar, () => {})];

  /** App 的 .csproj（appDir 在 setupDirs 里才定下来） */
  get csproj() { return path.join(this.appDir, this.conf.CSPROJ); }

  checkTools() {
    needCmd('kxbuild', '请先安装 kxbuild（https://www.kxbuild.net），并把它的 bin 目录加进 PATH。');
    this.checkKxbuildVersion(KXBUILD_MIN);
    if (!this.conf.CSPROJ) die(`${this.app}/app.conf 里没有写 CSPROJ（App 的 .csproj，相对 SUBDIR）`);
  }

  /**
   * 定下用哪个 .NET SDK：app.conf 写了 DOTNET_SDK 而且设了 DOTNET_ROOT_CMD，就用它找到那个 SDK 的目录，设成 DOTNET_ROOT、放到 PATH 最前面；
   * 不然用 PATH 上的 dotnet。doctor、workload、kxbuild build 都用它。
   */
  setupDotnet() {
    const { DOTNET_SDK } = this.conf, env = process.env;
    if (DOTNET_SDK && env.DOTNET_ROOT_CMD) {
      const cmd = env.DOTNET_ROOT_CMD.replace(/%s/g, DOTNET_SDK);
      const [c, ...a] = cmd.trim().split(/\s+/);
      const root = exec(c, a, { capture: true, quiet: true, check: false }).out.trim();
      if (!root || !isExecutable(dotnetExe(root))) die(`找不到 .NET SDK ${DOTNET_SDK}（${cmd}）。先装好它；用 mise 的话：mise install dotnet@${DOTNET_SDK}`);
      env.DOTNET_ROOT = root;
      env.PATH = `${root}${path.delimiter}${env.PATH}`;
    }
    needCmd('dotnet', `请先安装 .NET SDK${DOTNET_SDK ? ` ${DOTNET_SDK}` : ''}，或者设 DOTNET_ROOT_CMD（见 dotnet-maui/README.md）。`);
    env.DOTNET_CLI_TELEMETRY_OPTOUT ??= '1';
    env.DOTNET_NOLOGO ??= '1';
    const v = exec('dotnet', ['--version'], { cwd: this.appDir, capture: true, quiet: true }).out.trim();
    console.log(`.NET SDK：${v}${env.DOTNET_ROOT ? `（${env.DOTNET_ROOT}）` : ''}`);
    if (DOTNET_SDK && v !== DOTNET_SDK) console.log(`注意：这个项目是用 .NET SDK ${DOTNET_SDK} 编过的，现在是 ${v}。`);
  }

  /**
   * kxbuild doctor <.csproj>：认出 .NET for iOS / .NET MAUI 工程；在 Linux 上给 iOS workload 的清单加上 Linux（不然 workload 装不上），
   * workload 装好以后把 kxbuild 的编译、签名接进去。
   */
  doctor() {
    const log = this.nextLog('doctor');
    say(`kxbuild doctor（输出在 ${log}）`);
    exec('kxbuild', ['doctor', '-v', this.csproj], {
      log, fail: () => { tail(log, 20); return `kxbuild doctor 失败，看 ${log}`; },
    });
    const text = readText(log);
    printMatches(text, /\.NET|workload/, { width: 200, max: 5 });
    if (!/Detected \.NET for iOS project/.test(text)) die(`doctor 没有认出 .NET for iOS 工程，看 ${log}`);
    return text;
  }

  /** 没装 app.conf 的 WORKLOAD（maui-ios，.NET for iOS 工程是 ios）就装上，装了返回 true（要再 doctor 一次）。输出写到下一个 workloadN.log */
  installWorkload() {
    const w = this.conf.WORKLOAD || 'maui-ios';
    const list = exec('dotnet', ['workload', 'list'], { cwd: this.appDir, capture: true, quiet: true, check: false }).out;
    if (new RegExp(`^${w}\\s`, 'm').test(list)) { console.log(`workload ${w} 已经装了`); return false; }
    const log = this.nextLog('workload');
    say(`dotnet workload install ${w}（输出在 ${log}）`);
    exec('dotnet', ['workload', 'install', w], {
      cwd: this.appDir, log, fail: () => { tail(log, 10); return `装 workload ${w} 失败，看 ${log}`; },
    });
    return true;
  }

  /** kxbuild build <.csproj> -c Release，输出写到下一个 buildN.log；Release 打出签好名的 ipa，在 bin/Release/<TFM>/ios-arm64/publish/ */
  buildApp(args) {
    const log = this.nextLog('build');
    const flags = this.buildFlags(args);
    say(`kxbuild build ${this.conf.CSPROJ} -c Release${flags.length ? ` ${flags.join(' ')}` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    const { code } = exec('kxbuild', ['build', this.csproj, '-c', 'Release', ...flags], { cwd: this.appDir, log, check: false });
    const secs = Math.floor((Date.now() - t0) / 1000);
    if (code !== 0) {
      printMatches(readText(log), /error|ERROR/, { numbers: true, width: 300, max: 12 });
      this.skipResult(false);
      die(`编译失败（${secs} 秒），完整输出在 ${log}`);
    }
    console.log(`编译成功，${secs} 秒。`);
    const rel = path.join(path.dirname(this.csproj), 'bin', 'Release');
    for (const tfm of isDir(rel) ? fs.readdirSync(rel).filter(d => d.endsWith('-ios')) : []) {
      this.printIpas(path.join(rel, tfm, 'ios-arm64', 'publish'));
    }
    this.skipResult(true);
  }
}
