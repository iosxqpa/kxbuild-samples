// react-native-reusables-showcase 特有的步骤，由 react-native/build.mjs 引入。
import fs from 'node:fs';
import path from 'node:path';
import { editFile } from '../../lib/common.mjs';

export function afterDoctor(b) {
  // 示例里的登录区块用 @clerk/expo，它要 iOS 17；prebuild 出来的工程最低是 16.4，
  // pod install 报 [Expo] @clerk/expo was not linked: requires iOS 17.0 but app targets 16.4。
  const f = path.join(b.appDir, 'ios/Podfile.properties.json');
  const p = JSON.parse(fs.readFileSync(f, 'utf8'));
  p['ios.deploymentTarget'] = '17.0';
  fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n');
  console.log('ios/Podfile.properties.json：ios.deploymentTarget = 17.0');
  // App 自己的 target 也要 17.0，不然 import ClerkExpo 时报 module 'ClerkExpo' has a minimum deployment target of iOS 17.0
  for (const d of fs.readdirSync(path.join(b.appDir, 'ios')).filter(d => d.endsWith('.xcodeproj'))) {
    const pbx = path.join(b.appDir, 'ios', d, 'project.pbxproj');
    if (fs.existsSync(pbx)) editFile(pbx, s => s.replaceAll('IPHONEOS_DEPLOYMENT_TARGET = 16.4;', 'IPHONEOS_DEPLOYMENT_TARGET = 17.0;'));
  }
  console.log('ios/*.xcodeproj：IPHONEOS_DEPLOYMENT_TARGET = 17.0');
}
