const fetch = require('node-fetch');
const fs = require('fs');

async function test() {
  const url = 'https://www.facebook.com/share/p/1KEj95fmVH';
  // Try with a standard desktop user agent
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  
  const res = await fetch(url, { headers: { 'User-Agent': ua, 'Accept-Language': 'en-US,en;q=0.9' } });
  const html = await res.text();
  fs.writeFileSync('fb-desktop.html', html);
  console.log('Saved fb-desktop.html');
}
test();
