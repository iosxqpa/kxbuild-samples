// HiApp 特有的步骤：把假数据打包进 App；绕开 kxbuild 的三个问题
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { download, exec, isDir, kxbuildWorkaround } from '../../lib/common.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** 上游的数据是作者另一个仓库 BelinChung/api-mock 里的 JSON（MIT），App 从 raw.githubusercontent.com 取，这边连不上。
 * 按这个提交取下来放进 src/mock/，project.patch 给 axios 换一个直接从这些 JSON 返回的 adapter，webpack 把它们打进网页代码。
 * 不能放进 www/ 让 App 用 file:// 读：axios 0.19 收到状态码 0 的回应不算成功，页面一直转圈 */
const MOCK_REPO = 'https://github.com/BelinChung/api-mock';
const MOCK_COMMIT = '2ebd9e94dbea7b1b72ec8187f7ab0fcd8c697307';
async function bundleMock(b) {
  const dir = path.join(b.cacheDir, 'api-mock');
  if (!isDir(path.join(dir, '.git'))) exec('git', ['clone', '-q', MOCK_REPO, dir]);
  exec('git', ['-C', dir, 'checkout', '-q', MOCK_COMMIT]);
  const out = path.join(b.appDir, 'src/mock');
  fs.mkdirSync(out, { recursive: true });
  const files = fs.readdirSync(path.join(dir, 'HiApp')).filter(f => f.endsWith('.json'));
  for (const f of files) fs.writeFileSync(path.join(out, f), localImages(fs.readFileSync(path.join(dir, 'HiApp', f), 'utf8')));
  // 图片也打包进 App：public/ 里的东西 Vue CLI 原样放进 www/，页面里用 mock/… 的相对地址
  const img = path.join(b.appDir, 'public/mock');
  fs.mkdirSync(img, { recursive: true });
  fs.copyFileSync(path.join(dir, 'assets/avatar_hi.png'), path.join(img, 'avatar_hi.png'));
  const cache = path.join(b.cacheDir, 'framework7-placeholder');
  fs.mkdirSync(cache, { recursive: true });
  for (const f of IMAGES) {
    if (!fs.existsSync(path.join(cache, f))) await download(`https://cdn.framework7.io/placeholder/${f}`, path.join(cache, f));
    fs.copyFileSync(path.join(cache, f), path.join(img, f));
  }
  console.log(`假数据 ${files.length} 个 JSON 放进 src/mock/，${IMAGES.length + 1} 张图放进 public/mock/（api-mock ${MOCK_COMMIT.slice(0, 7)}）`);
}
/** 假数据里的图原来是 loremflickr.com 的（头像、帖子配图、消息里的猫，这边 401），自己的头像在 raw.githubusercontent.com。
 * 都换成打包进 App 的：头像、配图用 Framework7 的占位图（帖子配图同尺寸、同编号；头像在 project.patch 的 getRemoteAvatar 里换），
 * 自己的头像用 api-mock 里的那张 */
const PHOTOS = [1, 3, 5, 7, 8];
const IMAGES = [...Array.from({ length: 10 }, (_, i) => `people-100x100-${i + 1}.jpg`), ...PHOTOS.map(n => `nature-1000x700-${n}.jpg`), 'cats-300x300-1.jpg'];
const localImages = s => s
  .replace(/https:\/\/loremflickr\.com\/\d+\/\d+\/nature\?lock=(\d+)/g, (m, n) => {
    if (!PHOTOS.includes(Number(n))) throw new Error(`假数据里多了一张配图：${m}，加进 PHOTOS`);
    return `mock/nature-1000x700-${n}.jpg`;
  })
  .replace(/https:\/\/loremflickr\.com\/300\/200\/cat/g, 'mock/cats-300x300-1.jpg')
  .replace('https://raw.githubusercontent.com/BelinChung/api-mock/master/assets/avatar_hi.png', 'mock/avatar_hi.png');

/** kxbuild 的 actool 不编 LaunchImage（cordova-ios 5 没写 splash 时用的那一套启动图），iPhone X 上按 3.5 寸屏显示、上下黑边。
 * 照 Cordova 现在的写法改用 launch storyboard：config.xml 里加一张 Default@2x~universal~anyany.png 的 splash（launch.png，
 * 用 cordova-ios 模板里 iPhone X 那张启动图铺成 2732 见方），cordova prepare ios 就把 Info.plist 的 UILaunchStoryboardName 设成 CDVLaunchScreen */
const SPLASH = 'res/screen/ios/Default@2x~universal~anyany.png';
const SPLASH_LINE = `        <splash src="${SPLASH}" />`;
const configXml = b => path.join(b.appDir, 'config.xml');
function launchStoryboard(b) {
  fs.mkdirSync(path.dirname(path.join(b.appDir, SPLASH)), { recursive: true });
  fs.copyFileSync(path.join(HERE, 'launch.png'), path.join(b.appDir, SPLASH));
  const s = fs.readFileSync(configXml(b), 'utf8');
  if (!s.includes(SPLASH)) fs.writeFileSync(configXml(b), s.replace(/(<platform name="ios">\n)/, `$1${SPLASH_LINE}\n`));
  console.log(`config.xml 里加 launch storyboard 用的 splash（${SPLASH}）`);
}
/** 去掉 splash，下一次 cordova prepare ios 会把 Info.plist 改回去 */
function noLaunchStoryboard(b) {
  const s = fs.readFileSync(configXml(b), 'utf8');
  fs.writeFileSync(configXml(b), s.replace(`${SPLASH_LINE}\n`, ''));
  fs.rmSync(path.join(b.appDir, 'res/screen'), { recursive: true, force: true });
  console.log('config.xml 里的 splash 去掉了');
}
export const beforeWeb = [bundleMock, kxbuildWorkaround('actool-launchimage-ignored', launchStoryboard, noLaunchStoryboard)];

const xibIn = b => path.join(b.appDir, 'platforms/ios/HiApp/Classes/MainViewController.xib');

/** cordova-ios 5 模板的 MainViewController.xib 是 Xcode 5 以前的格式，kxbuild 的 ibtool 不编：换成内容一样的新格式 */
function modernXib(b) {
  fs.copyFileSync(path.join(HERE, 'MainViewController.xib'), xibIn(b));
  console.log('MainViewController.xib 换成新格式');
}
/** 改回 cordova-ios 模板里那份 */
function templateXib(b) {
  fs.copyFileSync(path.join(b.appDir, 'node_modules/cordova-ios/bin/templates/project/__PROJECT_NAME__/Classes/MainViewController.xib'), xibIn(b));
  console.log('MainViewController.xib 改回 cordova-ios 模板里的');
}

export const afterPrepare = [
  kxbuildWorkaround('ibtool-ib3-xib-unsupported', modernXib, templateXib),
];
