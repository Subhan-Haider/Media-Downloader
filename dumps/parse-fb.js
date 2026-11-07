const fs = require('fs');

const html = fs.readFileSync('fb-puppeteer.html', 'utf8');

const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
const srcs = [...html.matchAll(/src="([^"]+)"/g)].map(m => m[1]);
console.log(`Found ${hrefs.length} hrefs and ${srcs.length} srcs.`);
const uniqueSrcs = [...new Set(srcs)];
console.log('Unique srcs:');
console.log(uniqueSrcs.filter(s => s.includes('http')).join('\n'));
