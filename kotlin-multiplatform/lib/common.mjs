// Kotlin Multiplatform 的步骤。由 kotlin-multiplatform/build.mjs 引入，不单独运行。
// 用到 app.conf 的 REPO COMMIT SUBDIR SUBMODULES KOTLIN JDK IOS_DIR XCODEPROJ，和 Build 算出来的 srcDir appDir confDir appLogDir。
import fs from 'node:fs';
import path from 'node:path';
import { Build, die, exec, isDir, isExecutable, needCmd, printMatches, readText, say, tail } from '../../lib/common.mjs';

// 要这个版本或更新的：doctor 认得 Kotlin 2.5，会下 Kotlin/Native 的 iOS 运行时、在 Linux 上打开 iOS 真机目标，
// 也放开了 Kotlin CocoaPods 插件只在 macOS 上跑的任务。
export const KXBUILD_MIN = '1.0.2026121619';

const java = home => path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');

export class KotlinMultiplatformBuild extends Build {
  static stack = 'kotlin-multiplatform';
  static hooks = ['beforeDoctor', 'afterDoctor', 'beforePod', 'afterPod'];
  static submoduleArgs = ['--recursive'];

  constructor(o) {
    super(o);
    // Kotlin 的 CocoaPods 插件运行 pod 时设 LC_ALL=en_US.UTF-8（macOS 上总有这个 locale）。Linux 上没生成它的话，
    // Ruby 退回 ASCII 编码，pod 在处理路径时报 Unicode Normalization not appropriate for ASCII-8BIT。让 Ruby 默认用 UTF-8
    process.env.RUBYOPT = `${process.env.RUBYOPT ? `${process.env.RUBYOPT} ` : ''}-EUTF-8`;
    this.iosDir = this.conf.IOS_DIR ?? '';
  }

  checkTools() {
    needCmd('git', '请先安装 git。');
    needCmd('kxbuild', '请先安装 kxbuild（https://www.kxbuild.net），并把它的 bin 目录加进 PATH。');
    this.checkKxbuildVersion(KXBUILD_MIN);
    needCmd('pod', 'CocoaPods 随 kxbuild 一起装，在 kxbuild 的 bin 目录里。');
    needCmd('kxbuildfix', '它在 https://github.com/iosxqpa/kxbuildfix ，克隆后 go build -o kxbuildfix . ，再把所在目录加进 PATH。');
  }

  /**
   * 定下 JAVA_HOME：app.conf 写了 JDK 而且设了 JDK_HOME_CMD，就用它找到那个 JDK；不然用现有的 JAVA_HOME。
   * Gradle、doctor、编译时 Xcode 脚本阶段里调的 Gradle 都用它。
   */
  setupJdk() {
    const { JDK } = this.conf, env = process.env;
    if (JDK && env.JDK_HOME_CMD) {
      const cmd = env.JDK_HOME_CMD.replace(/%s/g, JDK);
      const [c, ...a] = cmd.trim().split(/\s+/);
      const home = exec(c, a, { capture: true, quiet: true, check: false }).out.trim();
      if (!home || !isExecutable(java(home))) die(`找不到 JDK ${JDK}（${cmd}）。先装好它；用 mise 的话：mise install java@${JDK}`);
      env.JAVA_HOME = home;
    }
    if (!env.JAVA_HOME || !isExecutable(java(env.JAVA_HOME))) {
      die(`没有设 JAVA_HOME。${JDK ? `这个项目要 JDK ${JDK}；用 mise 的话设 JDK_HOME_CMD="mise where java@%s"，脚本会自己找。` : ''}`);
    }
    env.PATH = `${path.join(env.JAVA_HOME, 'bin')}${path.delimiter}${env.PATH}`;
    console.log(`JDK：${env.JAVA_HOME}`);
  }

  /** 在 Gradle 根目录运行 ./gradlew，输出写到下一个 gradleN.log。JDK 用 setupJdk 定下的那个，工程用 Gradle 工具链指定 JDK 的（jvm.toolchain），也让它在这里找。 */
  gradle(...args) {
    const log = this.nextLog('gradle');
    say(`./gradlew ${args.join(' ')}（输出在 ${log}）`);
    const t0 = Date.now();
    const gradlew = process.platform === 'win32' ? path.join(this.appDir, 'gradlew.bat') : './gradlew';
    exec(gradlew, ['--no-daemon', `-Porg.gradle.java.installations.paths=${process.env.JAVA_HOME}`, ...args], {
      cwd: this.appDir, log,
      fail: () => {
        printMatches(readText(log), /^\* What went wrong|^> |^e: /, { exclude: /^> Task|^> Configure/, width: 300, max: 10 });
        return `Gradle 失败，看 ${log}`;
      },
    });
    console.log(`${Math.floor((Date.now() - t0) / 1000)} 秒。`);
  }

  /**
   * kxbuild doctor <iOS 工程>：认出 Kotlin Multiplatform 工程，下 Kotlin/Native 的 iOS 运行时，在这台电脑上打开 iOS 真机目标；
   * 在 gradle.properties 里加一行 kotlin.native.binary.enableDebugTransparentStepping=false。
   */
  doctor() {
    const log = this.nextLog('doctor');
    say(`kxbuild doctor（输出在 ${log}）`);
    exec('kxbuild', ['doctor', '-v', path.join(this.appDir, this.iosDir, this.conf.XCODEPROJ)], {
      log, fail: () => { tail(log, 20); return `kxbuild doctor 失败，看 ${log}`; },
    });
    const text = readText(log);
    printMatches(text, /Detected Kotlin|Kotlin\/Native/, { width: 200, max: 5 });
    if (!/iOS device target (already )?enabled/.test(text)) die(`doctor 没有打开 Kotlin/Native 的 iOS 目标，看 ${log}`);
  }

  hasPodfile() { return fs.existsSync(path.join(this.appDir, this.iosDir, 'Podfile')); }

  podInstall() {
    const log = this.nextLog('pod');
    say(`pod install（输出在 ${log}）`);
    const t0 = Date.now();
    exec('pod', ['install'], {
      cwd: path.join(this.appDir, this.iosDir), log,
      fail: () => { printMatches(readText(log), /^\[!\]|error/, { width: 300, max: 10 }); return `pod install 失败，看 ${log}`; },
    });
    printMatches(readText(log), /Pod installation complete/);
    console.log(`${Math.floor((Date.now() - t0) / 1000)} 秒。`);
  }

  /** 编的是 .xcworkspace（pod install 之后才有），没有就是 .xcodeproj */
  workspace() {
    const { IOS_DIR, XCODEPROJ } = this.conf;
    const ws = `${IOS_DIR}/${XCODEPROJ.replace(/\.xcodeproj$/, '')}.xcworkspace`;
    return isDir(path.join(this.appDir, ws)) ? ws : `${IOS_DIR}/${XCODEPROJ}`;
  }

  /** 去掉工程里声明的能力（通配符描述文件给不了）。 */
  removeCaps() {
    say('kxbuildfix appcaps rm-cap --all（去掉工程里声明的能力）');
    this.runTail('kxbuildfix', ['appcaps', 'rm-cap', path.join(this.appDir, this.workspace()), '--all'], 6);
  }

  /** kxbuild build，输出写到下一个 buildN.log。Xcode 的脚本阶段会调 Gradle 编 Kotlin，第一次要几十分钟。 */
  buildApp(args) {
    const log = this.nextLog('build'), ws = this.workspace();
    const flags = this.buildFlags(args);
    say(`kxbuild build ${ws} -c Release${flags.length ? ` ${flags.join(' ')}` : ''}（输出在 ${log}）`);
    const t0 = Date.now();
    const { code } = exec('kxbuild', ['build', ws, '-c', 'Release', ...flags], { cwd: this.appDir, log, check: false });
    const secs = Math.floor((Date.now() - t0) / 1000);
    if (code !== 0) {
      printMatches(readText(log), /error:|ERROR|^e: |FAILED/, { numbers: true, width: 300, max: 12 });
      this.skipResult(false);
      die(`编译失败（${secs} 秒），完整输出在 ${log}。Kotlin 的报错以 e: 开头，在 Gradle 的输出里`);
    }
    console.log(`编译成功，${secs} 秒。`);
    this.printIpas(path.join(this.appDir, this.iosDir, 'build'));
    this.skipResult(true);
  }
}
