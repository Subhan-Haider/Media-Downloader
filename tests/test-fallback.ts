import { getFacebookMedia } from '../src/lib/facebook';

async function testFetchFallback() {
  const url = 'https://www.facebook.com/share/p/1KEj95fmVH';
  const ua = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
  
  const res = await fetch(url, {
    headers: {
      'User-Agent': ua,
      'Accept': 'text/html'
    }
  });
  const html = await res.text();
  const fs = require('fs');
  fs.writeFileSync('fb-html.txt', html);
  console.log('Saved to fb-html.txt');
}

testFetchFallback().catch(console.error);
