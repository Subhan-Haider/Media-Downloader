import { getFacebookMedia } from '../src/lib/facebook';

async function test() {
    const result = await getFacebookMedia('https://www.facebook.com/share/p/1KEj95fmVH');
    console.log(JSON.stringify(result, null, 2));
}

test();
