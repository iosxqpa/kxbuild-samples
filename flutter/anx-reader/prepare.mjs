// anx-reader 特有的步骤，由 flutter/build.mjs 引入。
import path from 'node:path';
import { symlink, tail } from '../../lib/common.mjs';

export function beforeDoctor(b) {
  // 工程里写的是 ios/shareExtension（小写），仓库里的目录是 ios/ShareExtension（大写）。
  // Mac 的文件系统不分大小写，Linux 分，所以补一个链接。
  symlink('ShareExtension', path.join(b.appDir, 'ios/shareExtension'));
}

export function afterDoctor(b) {
  // 生成的代码（*.g.dart、*.freezed.dart）不在仓库里，上游 README 写了要自己生成。
  const log = b.nextLog('build_runner');
  b.run('dart', ['run', 'build_runner', 'build', '--delete-conflicting-outputs'], { cwd: b.appDir, log, fail: `生成代码失败，看 ${log}` });
  tail(log, 1);
}
