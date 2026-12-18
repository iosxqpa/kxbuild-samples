// JKVideo 特有的步骤，由 react-native/build.mjs 引入。
// 三个依赖的改动在 patches/ 里（react-native-static-server、expo-router、react-native-screens），package.json 的改动在 project.patch 里。
import fs from 'node:fs';
import path from 'node:path';
import { die, editFile } from '../../lib/common.mjs';

export function afterDoctor(b) {
  // 打包 JS 那一步被 Sentry 的脚本包了一层，要上传 source map。没有 Sentry 的账号和 token，用它自己的开关关掉上传。
  b.setXcodeEnv('SENTRY_DISABLE_AUTO_UPLOAD', 'true');

  // prebuild 生成的工程里用 /bin/sh 运行 Sentry 的两个脚本，脚本是 bash 写的，改成 /bin/bash。
  const ios = path.join(b.appDir, 'ios');
  const proj = fs.readdirSync(ios).filter(d => d.endsWith('.xcodeproj')).sort()
    .map(d => `ios/${d}/project.pbxproj`).find(f => fs.existsSync(path.join(b.appDir, f)));
  if (!proj) die('找不到 ios/*.xcodeproj/project.pbxproj');
  if (editFile(path.join(b.appDir, proj), s => s.replaceAll('/bin/sh `', '/bin/bash `'))) console.log(`${proj}：Sentry 的两个脚本改用 /bin/bash 运行`);
  else console.log(`${proj}：已经改过`);
}
