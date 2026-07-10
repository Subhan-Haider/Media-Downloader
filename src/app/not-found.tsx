import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default function NotFound() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', textAlign: 'center', gap: '1rem' }}>
      <h2 style={{ fontSize: '2rem', fontWeight: 'bold' }}>Not Found</h2>
      <p style={{ color: '#666' }}>Could not find requested resource</p>
      <Link href="/" style={{ color: '#0070f3', textDecoration: 'none', fontWeight: '500' }}>
        Return Home
      </Link>
    </div>
  );
}
