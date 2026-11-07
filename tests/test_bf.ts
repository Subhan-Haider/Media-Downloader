import { getBoyFriendTVMedia } from '../src/lib/boyfriendtv';

async function main() {
  const result = await getBoyFriendTVMedia('https://www.boyfriendtv.com/videos/1660979/animation-goonshack-by-barayot/');
  console.log(result);
}

main().catch(console.error);
