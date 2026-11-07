import { getFacebookMedia } from '../src/lib/facebook';

async function test() {
  const url = 'https://www.facebook.com/share/p/1KEj95fmVH';
  console.log("Testing:", url);
  try {
    const res = await getFacebookMedia(url);
    console.log(JSON.stringify(res, null, 2));
  } catch (err) {
    console.error(err);
  }
}

test();
