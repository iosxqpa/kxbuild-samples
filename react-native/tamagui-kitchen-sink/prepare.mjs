// tamagui-kitchen-sink 特有的步骤，由 react-native/build.mjs 引入。
// 装依赖时 puppeteer 要下载 Chrome（只给网页测试用），app.conf 的 INSTALL_ENV 设了 PUPPETEER_SKIP_DOWNLOAD=1 不下载。
import fs from 'node:fs';
import path from 'node:path';
import { editFile, kxbuildWorkaround, symlink } from '../../lib/common.mjs';

// app.json 里 expo-build-properties 设了 usePrecompiledModules: false，expo-modules-core 要从源码编，
// kxbuild 的 Swift 6.4 编 AsyncFunctionDefinition.swift 时崩溃（signal 11）。改回 Expo 默认的预编译模块。
const props = b => path.join(b.appDir, 'ios/Podfile.properties.json');
function usePrecompiledModules(b) {
  editFile(props(b), s => s.replaceAll('"EXPO_USE_PRECOMPILED_MODULES": "false"', '"EXPO_USE_PRECOMPILED_MODULES": "true"'));
  console.log(fs.readFileSync(props(b), 'utf8').split('\n').filter(l => l.includes('EXPO_USE_PRECOMPILED_MODULES')).join('\n'));
}
function useSourceModules(b) {
  editFile(props(b), s => s.replaceAll('"EXPO_USE_PRECOMPILED_MODULES": "true"', '"EXPO_USE_PRECOMPILED_MODULES": "false"'));
}

// ExpoModulesJSI 的 Package.swift 拿不到 RN_ROOT 时找 ios/../node_modules/react-native，
// 这个仓库的依赖都装在根目录，那里没有。建一个软链指过去。
function linkReactNative(b) {
  fs.mkdirSync(path.join(b.appDir, 'node_modules'), { recursive: true });
  symlink(path.join(b.srcDir, 'node_modules/react-native'), path.join(b.appDir, 'node_modules/react-native'));
  console.log(`node_modules/react-native -> ${path.join(b.srcDir, 'node_modules/react-native')}`);
}
function unlinkReactNative(b) {
  const link = path.join(b.appDir, 'node_modules/react-native');
  if (fs.lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(link);
}

// Nitro 的 Swift 代码打开了 C++ 互通，显式模块构建时 std::make_exception_ptr 引用了 iOS 18 才有的 ___cxa_init_primary_exception，
// 装到 iOS 16 的手机上一启动就退。编译时关掉显式模块。只影响这一次编译，撤回不用改什么
function noExplicitModules(b) {
  b.addBuildSetting('SWIFT_ENABLE_EXPLICIT_MODULES=NO');
}

export const afterDoctor = [
  kxbuildWorkaround('swift-crash-expo-modules-core-async-function', usePrecompiledModules, useSourceModules),
];

export const afterPod = [
  kxbuildWorkaround('expo-jsi-rn-root-hoisted', linkReactNative, unlinkReactNative),
  kxbuildWorkaround('swift-cxx-init-primary-exception', noExplicitModules, () => {}),
];
