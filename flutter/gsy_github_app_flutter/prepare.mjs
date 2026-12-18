// gsy_github_app_flutter 特有的步骤，由 flutter/build.mjs 引入。
import fs from 'node:fs';
import path from 'node:path';

export function beforeDoctor(b) {
  // 登录参数编进 App 里。设了 GSY_CLIENT_ID、GSY_CLIENT_SECRET 就用它们重写 ignoreConfig.dart；
  // 没设就用已有的那个文件（第一次是 files/ 里的占位版本，自己改过的不会被盖掉）。
  const f = path.join(b.srcDir, 'lib/common/config/ignoreConfig.dart');
  const { GSY_CLIENT_ID: id, GSY_CLIENT_SECRET: secret } = process.env;
  if (id && secret) {
    fs.writeFileSync(f, `class NetConfig {\n  static const CLIENT_ID = "${id}";\n  static const CLIENT_SECRET = "${secret}";\n}\n`);
    console.log(`用 GSY_CLIENT_ID、GSY_CLIENT_SECRET 写了 ${f}`);
  } else if (fs.readFileSync(f, 'utf8').includes('"xxxx"')) {
    console.log('登录参数是占位的：能打开、能编过，登录不了。要登录见 flutter/gsy_github_app_flutter/README.md');
  } else {
    console.log(`用已有的登录参数：${f}`);
  }
}
