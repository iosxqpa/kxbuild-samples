// 超级马里奥兄弟的重制特有的步骤：游戏要一份原版 SMB1 的 ROM 才能玩（见 README 的「原版 ROM」）。
// 一开始先找 CACHE_DIR/smb1r/baserom.nes，没有才从 GitHub 下载；下载不了、哈希对不上就停下，不往下编。
// --install 时装完把它放进 App 沙盒的 Documents（游戏的 user://baserom.nes）。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { die, download, exec, isFile, needCmd } from '../../lib/common.mjs';

const ROM_URL = 'https://github.com/vmartinv/nek/raw/master/roms/Super%20Mario%20Bros.%20(Japan,%20USA).nes';
/** 游戏认的两份 ROM：Scripts/UI/RomVerifier.gd 的 VALID_HASHES */
const VALID_HASHES = [
  '6a54024d5abe423b53338c9b418e0c2ffd86fed529556348e52ffca6f9b53b1a',
  'c9b34443c0414f3b91ef496d8cfee9fdd72405d673985afa11fb56732c96152b',
];

/** 和 RomVerifier.gd 的 get_hash 一样：去掉 16 字节的文件头，后面 40960 字节转成 base64，再算 sha256 */
function romHash(file) {
  const data = fs.readFileSync(file).subarray(16, 16 + 40960);
  return crypto.createHash('sha256').update(data.toString('base64')).digest('hex');
}

function stop(file, why) {
  console.warn(`警告：${why}`);
  die(`游戏要一份原版 SMB1 的 ROM 才能玩：自己下载一份（比如 ${ROM_URL}），放到 ${file}，再运行一次。`);
}

/** 一开始：找 ROM，没有就下载，再照游戏的办法核对哈希 */
export async function beforeClone(b) {
  const file = path.join(b.cacheDir, 'smb1r', 'baserom.nes');
  if (!isFile(file)) {
    console.log(`没有原版 ROM（${file}），从 GitHub 下载：${ROM_URL}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try {
      await download(ROM_URL, file);
    } catch (e) {
      stop(file, e.message);
    }
    if (!VALID_HASHES.includes(romHash(file))) {
      fs.rmSync(file);
      stop(file, '下载下来的不是游戏认的那份 ROM（哈希对不上），已删掉。');
    }
  } else if (!VALID_HASHES.includes(romHash(file))) {
    stop(file, `${file} 不是游戏认的那份 ROM（哈希对不上）。`);
  }
  console.log(`原版 ROM：${file}`);
  b.rom = file;
}

/** 编译之后：--install 装上了就把 ROM 放进 App 沙盒，打开游戏就能玩；没装就提示怎么放 */
export function afterBuild(b) {
  const args = ['file', 'put', '--app', b.conf.BUNDLE_ID, b.rom, '/Documents/baserom.nes'];
  if (!b.buildArgs.includes('--install')) {
    console.log(`装上以后把 ROM 放进 App 的沙盒：kxdevice ${args.join(' ')}`);
    return;
  }
  needCmd('kxdevice', 'kxdevice 在 kxapp 的 bin 目录里，把它加进 PATH。');
  exec('kxdevice', args);
  console.log('ROM 放进了 App 沙盒的 Documents/baserom.nes，打开游戏就能玩。');
}
