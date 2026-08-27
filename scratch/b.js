const https = require('https');
const fs = require('fs');
const text = fs.readFileSync('scratch/boyfriendtv.html', 'utf8');
const embedMatch = text.match(/https:\/\/www\.boyfriendtv\.com\/embed\/[^\"']+/);
if (embedMatch) {
  https.get(embedMatch[0], { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } }, (res) => {
    let d = '';
    res.on('data', c => d+=c);
    res.on('end', () => {
      const vidMatch = d.match(/https:\/\/[^\"']+\.mp4[^\"']*/ig);
      console.log('Embed MP4s:', vidMatch ? vidMatch.slice(0,5) : 'none');
      fs.writeFileSync('scratch/boyfriendtvembed.html', d);
    });
  });
}
