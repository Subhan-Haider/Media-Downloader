const ytdl = require('youtube-dl-exec');
const fs = require('fs');

async function main() {
  try {
    const output = await ytdl.exec('', {
      extractorDescriptions: true
    });
    fs.writeFileSync('extractors.txt', output.stdout);
    console.log('Saved to extractors.txt');
  } catch (err) {
    if (err.stdout) {
      fs.writeFileSync('extractors.txt', err.stdout);
      console.log('Saved to extractors.txt from err.stdout');
    } else {
      console.error(err);
    }
  }
}
main();
