const fs = require('fs');
const html = fs.readFileSync('fb-html.txt', 'utf8');

console.log('Length:', html.length);
console.log('Contains media:', html.includes('media'));
console.log('Contains scontent:', html.includes('scontent'));
console.log('Contains photo:', html.includes('photo'));

// Find scontent URLs
const scontentMatches = html.match(/https:\/\/(?:[a-zA-Z0-9-]+\.)*scontent[^"'\s\\]+/g);
if (scontentMatches) {
  console.log(`Found ${scontentMatches.length} scontent URLs.`);
  console.log(scontentMatches.slice(0, 5));
} else {
  console.log('No scontent URLs found.');
}

// Find fbids
const fbidMatches = html.match(/"fbid":"(\d+)"/g);
if (fbidMatches) {
  console.log(`Found ${fbidMatches.length} fbids.`);
} else {
  console.log('No fbids found.');
}

// Check for the known image from library
console.log('Contains specific library image string:', html.includes('169c5528c2c43074'));
