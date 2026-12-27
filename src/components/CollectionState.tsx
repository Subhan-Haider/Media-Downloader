import Link from 'next/link';
import { ListMusic, Library, Rss, CloudOff, Loader2 } from 'lucide-react';

const collections = {
  queue: [ListMusic, 'Your queue is empty', 'Add a link to track its download here.'],
  library: [Library, 'Your library is empty', 'Completed videos, audio and images will appear here.'],
  subscriptions: [Rss, 'No channels yet', 'Paste a channel URL above to follow new uploads.'],
} as const;

export function CollectionState({ state, kind }: {
  state: 'ready' | 'error' | 'loading';
  kind: keyof typeof collections;
}) {
  const [Icon, title, hint] = collections[kind];
  return (
    <div className="surface empty" role="status">
      {state === 'loading' ? <><Loader2 className="spinner" /> Loading {kind}…</> :
        state === 'error' ? <>
          <CloudOff />
          <h2>Couldn’t load your {kind}</h2>
          <p>Check the server connection and try again.</p>
          <button onClick={() => window.location.reload()}>Try again</button>
        </> : <>
          <Icon />
          <h2>{title}</h2>
          <p>{hint}</p>
          {kind !== 'subscriptions' && <Link href="/">New download</Link>}
        </>}
    </div>
  );
}
