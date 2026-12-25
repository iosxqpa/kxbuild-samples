// tamagui-kitchen-sink 特有的步骤，由 react-native/build.mjs 引入。
// 装依赖时 puppeteer 要下载 Chrome（只给网页测试用），app.conf 的 INSTALL_ENV 设了 PUPPETEER_SKIP_DOWNLOAD=1 不下载。
import { kxbuildWorkaround } from '../../lib/common.mjs';

// Nitro 的 Swift 代码打开了 C++ 互通，显式模块构建时 std::make_exception_ptr 引用了 iOS 18 才有的 ___cxa_init_primary_exception，
// 装到 iOS 16 的手机上一启动就退。编译时关掉显式模块。只影响这一次编译，撤回不用改什么
function noExplicitModules(b) {
  b.addBuildSetting('SWIFT_ENABLE_EXPLICIT_MODULES=NO');
}

export const afterPod = [
  kxbuildWorkaround('swift-cxx-init-primary-exception', noExplicitModules, () => {}),
];
