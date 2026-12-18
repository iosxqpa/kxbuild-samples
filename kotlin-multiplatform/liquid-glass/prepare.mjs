// liquid-glass 特有的步骤，由 kotlin-multiplatform/build.mjs 引入。
import fs from 'node:fs';
import path from 'node:path';

export function beforeDoctor(b) {
  // 上游仓库里的 gradlew 没有可执行权限（git 里是 100644），doctor 和 Xcode 的脚本阶段都要直接运行 ./gradlew
  const f = path.join(b.appDir, 'gradlew');
  fs.chmodSync(f, fs.statSync(f).mode | 0o111);
  console.log('gradlew：加上可执行权限');
}
