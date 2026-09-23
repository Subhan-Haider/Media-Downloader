const fs = require('fs');
const html = fs.readFileSync('fb_dump_desktop.html', 'utf8');
const regex = /https:(?:\\\\\/\\\\\/|\/\/)scontent[^"'\s\\]+\.(?:jpg|png|webp)[^"'\s\\]*/g;
let m;
const urls = new Set();
while ((m = regex.exec(html)) !== null) {
  const clean = m[0].replace(/\\/g, '').replace(/&amp;/g, '&');
  if (!clean.includes('p200x200') && !clean.includes('p36x36') && !clean.includes('p50x50') && !clean.includes('p75x75') && !clean.includes('p100x100')) {
    urls.add(clean);
  }
}
console.log('Found', urls.size, 'potential high-res images');
Array.from(urls).slice(0, 5).forEach(u => console.log(u));
