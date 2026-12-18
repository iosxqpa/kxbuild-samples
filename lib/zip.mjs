// 读、写 zip（代替 unzip、zip），只用 Node 自带的 zlib。
// 读：整个文件读进内存，按中央目录取每一项（支持 ZIP64）；写：项可以直接搬别的 zip 里压好的数据，不重新压。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const S_IFMT = 0o170000, S_IFLNK = 0o120000, S_IFDIR = 0o040000;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * 读一个 zip（文件名或 Buffer）。返回 { entries, read(name) }：
 *   entry：name、method（0 不压缩、8 deflate）、crc、compSize、size、madeBy、extAttr、raw（压好的数据）、
 *          mode（Unix 权限，没有是 0）、isDir、isSymlink
 */
export function readZip(src) {
  const buf = Buffer.isBuffer(src) ? src : fs.readFileSync(src);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('不是 zip 文件（找不到结尾的目录记录）');
  let count = buf.readUInt16LE(eocd + 10), cdOffset = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) {
    // ZIP64：前面紧挨着一个定位记录，指到 ZIP64 的目录结尾记录
    const loc = eocd - 20;
    if (buf.readUInt32LE(loc) !== 0x07064b50) throw new Error('ZIP64 的定位记录不对');
    const z = Number(buf.readBigUInt64LE(loc + 8));
    count = Number(buf.readBigUInt64LE(z + 32));
    cdOffset = Number(buf.readBigUInt64LE(z + 48));
  }
  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip 的中央目录不对');
    const madeBy = buf.readUInt16LE(p + 4), flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10);
    const time = buf.readUInt16LE(p + 12), date = buf.readUInt16LE(p + 14), crc = buf.readUInt32LE(p + 16);
    let compSize = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const extAttr = buf.readUInt32LE(p + 38);
    let local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString(flags & 0x800 ? 'utf8' : 'latin1');
    // ZIP64 的扩展字段：原来写成 0xffffffff 的几项按顺序放在这里
    for (let e = p + 46 + nameLen; e < p + 46 + nameLen + extraLen;) {
      const id = buf.readUInt16LE(e), len = buf.readUInt16LE(e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) { size = Number(buf.readBigUInt64LE(q)); q += 8; }
        if (compSize === 0xffffffff) { compSize = Number(buf.readBigUInt64LE(q)); q += 8; }
        if (local === 0xffffffff) { local = Number(buf.readBigUInt64LE(q)); q += 8; }
      }
      e += 4 + len;
    }
    p += 46 + nameLen + extraLen + commentLen;
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`zip 里 ${name} 的位置不对`);
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const unix = madeBy >> 8 === 3, mode = unix ? extAttr >>> 16 : 0;
    entries.push({
      name, method, crc, compSize, size, madeBy, extAttr, time, date, mode,
      raw: buf.subarray(dataAt, dataAt + compSize),
      isDir: name.endsWith('/'), isSymlink: unix && (mode & S_IFMT) === S_IFLNK,
    });
  }
  const data = e => {
    if (e.method === 0) return e.raw;
    if (e.method === 8) return zlib.inflateRawSync(e.raw);
    throw new Error(`zip 里 ${e.name} 的压缩方式不认识：${e.method}`);
  };
  return {
    entries, data,
    read(name) {
      const e = entries.find(x => x.name === name);
      if (!e) throw new Error(`zip 里没有 ${name}`);
      return data(e);
    },
  };
}

/** 把 zip 解到 dir（像 unzip -o）：目录、软链、文件的权限照 zip 里记的 */
export function extractZip(src, dir) {
  const z = readZip(src);
  for (const e of z.entries) {
    const f = path.resolve(dir, e.name);
    if (!f.startsWith(path.resolve(dir) + path.sep)) throw new Error(`zip 里的路径跑到外面去了：${e.name}`);
    if (e.isDir) { fs.mkdirSync(f, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.rmSync(f, { force: true });
    if (e.isSymlink && process.platform !== 'win32') fs.symlinkSync(z.data(e).toString('utf8'), f);
    else {
      fs.writeFileSync(f, z.data(e));
      if (e.mode & 0o777 && process.platform !== 'win32') fs.chmodSync(f, e.mode & 0o777);
    }
  }
}

const dosTime = d => ({
  time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
  date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
});

/** 写 zip：add* 一项项加，最后 write(文件)。不写 ZIP64，单个文件和整个 zip 都要小于 4 GB */
export class ZipWriter {
  constructor() { this.entries = []; }

  /** 直接加一项（压好的数据 raw，和 crc、size 等），可以是 readZip 读出来的项，name 可以换 */
  addRaw(e) { this.entries.push(e); }

  /** 加一个文件：内容 data，Unix 权限 mode */
  addFile(name, data, mode = 0o644, mtime = new Date()) {
    const raw = zlib.deflateRawSync(data), stored = raw.length >= data.length;
    this.entries.push({
      name, method: stored ? 0 : 8, raw: stored ? data : raw, crc: crc32(data), size: data.length,
      madeBy: (3 << 8) | 20, extAttr: ((0o100000 | (mode & 0o7777)) << 16) >>> 0, ...dosTime(mtime),
    });
  }

  addDir(name, mode = 0o755, mtime = new Date()) {
    this.entries.push({
      name: name.endsWith('/') ? name : `${name}/`, method: 0, raw: Buffer.alloc(0), crc: 0, size: 0,
      madeBy: (3 << 8) | 20, extAttr: (((S_IFDIR | (mode & 0o7777)) << 16) | 0x10) >>> 0, ...dosTime(mtime),
    });
  }

  addSymlink(name, target, mtime = new Date()) {
    const data = Buffer.from(target);
    this.entries.push({
      name, method: 0, raw: data, crc: crc32(data), size: data.length,
      madeBy: (3 << 8) | 20, extAttr: ((S_IFLNK | 0o777) << 16) >>> 0, ...dosTime(mtime),
    });
  }

  /** 把磁盘上的文件或目录加进来（像 zip -ry：目录往下加，软链存成软链），name 是它在 zip 里的路径 */
  addPath(file, name = path.basename(file)) {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink()) this.addSymlink(name, fs.readlinkSync(file), st.mtime);
    else if (st.isDirectory()) {
      this.addDir(name, st.mode, st.mtime);
      for (const c of fs.readdirSync(file).sort()) this.addPath(path.join(file, c), `${name}/${c}`);
    } else this.addFile(name, fs.readFileSync(file), st.mode, st.mtime);
  }

  /** 写出 zip：先写到 <文件>.part，写完再换成正式的名字 */
  write(file) {
    const parts = [], central = [];
    let offset = 0;
    for (const e of this.entries) {
      const name = Buffer.from(e.name, 'utf8');
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(e.method === 8 ? 20 : 10, 4);
      local.writeUInt16LE(0x800, 6);   // 文件名是 UTF-8
      local.writeUInt16LE(e.method, 8);
      local.writeUInt16LE(e.time ?? 0, 10);
      local.writeUInt16LE(e.date ?? 0x21, 12);
      local.writeUInt32LE(e.crc, 14);
      local.writeUInt32LE(e.raw.length, 18);
      local.writeUInt32LE(e.size, 22);
      local.writeUInt16LE(name.length, 26);
      local.writeUInt16LE(0, 28);
      parts.push(local, name, e.raw);
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0);
      c.writeUInt16LE(e.madeBy ?? 20, 4);
      c.writeUInt16LE(e.method === 8 ? 20 : 10, 6);
      c.writeUInt16LE(0x800, 8);
      c.writeUInt16LE(e.method, 10);
      c.writeUInt16LE(e.time ?? 0, 12);
      c.writeUInt16LE(e.date ?? 0x21, 14);
      c.writeUInt32LE(e.crc, 16);
      c.writeUInt32LE(e.raw.length, 20);
      c.writeUInt32LE(e.size, 24);
      c.writeUInt16LE(name.length, 28);
      c.writeUInt32LE(e.extAttr ?? 0, 38);
      c.writeUInt32LE(offset, 42);
      central.push(c, name);
      offset += 30 + name.length + e.raw.length;
    }
    if (offset > 0xffffffff || this.entries.length > 0xffff) throw new Error('zip 太大了（没有写 ZIP64）');
    const cdSize = central.reduce((n, b) => n + b.length, 0);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(this.entries.length, 8);
    end.writeUInt16LE(this.entries.length, 10);
    end.writeUInt32LE(cdSize, 12);
    end.writeUInt32LE(offset, 16);
    const part = `${file}.part`;
    const fd = fs.openSync(part, 'w');
    for (const b of [...parts, ...central, end]) fs.writeSync(fd, b);
    fs.closeSync(fd);
    fs.renameSync(part, file);
  }
}
