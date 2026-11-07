
import ytdl from 'youtube-dl-exec';
ytdl('https://www.facebook.com/share/p/1KEj95fmVH', { dumpJson: true, noWarnings: true })
  .then(info => console.log('SUCCESS:', Object.keys(info)))
  .catch(err => console.error('ERROR:', err.message));

