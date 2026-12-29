const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(name, data) {
  const type = Buffer.from(name); const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length); type.copy(result, 4); data.copy(result, 8); result.writeUInt32BE(crc32(Buffer.concat([type, data])), data.length + 8);
  return result;
}
function rounded(x, y, left, top, right, bottom, radius) {
  if (x < left || x > right || y < top || y > bottom) return false;
  const cx = Math.max(left + radius, Math.min(right - radius, x));
  const cy = Math.max(top + radius, Math.min(bottom - radius, y));
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}
function line(x, y, ax, ay, bx, by, width) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= width ** 2 / 4;
}
for (const size of [180, 192, 512]) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let color = [17, 104, 95];
    const px = (x + .5) * 512 / size, py = (y + .5) * 512 / size;
    if (rounded(px, py, 134, 120, 378, 410, 30)) color = [255, 255, 255];
    if (rounded(px, py, 204, 92, 308, 148, 18)) color = [196, 226, 217];
    for (const yy of [212, 281, 350]) {
      if (line(px, py, 260, yy, 323, yy, 14)) color = [181, 201, 197];
      if (line(px, py, 184, yy - 1, 199, yy + 15, 15) || line(px, py, 199, yy + 15, 229, yy - 20, 15)) color = [17, 104, 95];
    }
    const offset = y * (size * 4 + 1) + 1 + x * 4;
    raw[offset] = color[0]; raw[offset + 1] = color[1]; raw[offset + 2] = color[2]; raw[offset + 3] = 255;
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  fs.writeFileSync(path.join(__dirname, 'web', `icon-${size}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
console.log('已生成 iPhone 主屏幕和 PWA 图标');
