// samples-compass_app 特有的步骤，由 flutter/build.mjs 引入。
import fs from 'node:fs';
import path from 'node:path';
import { editFile } from '../../lib/common.mjs';

export function beforeDoctor(b) {
  // 示例数据里目的地和活动的图片放在 storage.googleapis.com/tripedia-images/ 下，现在都返回 403，卡片上没有图。
  // 换成 picsum.photos 的随机风景图：按原来的文件名取，同一个名字每次是同一张，和地名不对应。可以重复运行。
  const count = {};
  for (const f of ['destinations', 'activities']) {
    const file = path.join(b.appDir, 'assets', `${f}.json`);
    editFile(file, s => s.replace(/https:\/\/storage\.googleapis\.com\/tripedia-images\/[a-z]+\/([A-Za-z0-9_-]+)\.jpg/g, 'https://picsum.photos/seed/$1/800/600'));
    count[f] = fs.readFileSync(file, 'utf8').split('\n').filter(l => l.includes('picsum.photos/seed/')).length;
  }
  console.log(`示例数据的图片地址换成了 picsum.photos：${count.destinations} 个目的地、${count.activities} 个活动`);
}
