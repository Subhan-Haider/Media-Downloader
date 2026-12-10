import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE_NAME, verifySession } from '@/lib/auth';
import { STORAGE_AUTH_ORIGIN } from '@/lib/storage-auth';

type StorageUser = { email?: string; name?: string; role?: string };

export default async function StorageUsersPage() {
  const jar = await cookies();
  const auth = await verifySession(jar.get(SESSION_COOKIE_NAME)?.value);
  if (!auth.isAdmin) redirect('/admin');

  const key = process.env.STORAGE_ADMIN_API_KEY;
  let users: StorageUser[] = [];
  let error = '';
  if (!key) {
    error = 'Set STORAGE_ADMIN_API_KEY on the server to view storage users.';
  } else {
    try {
      const response = await fetch(`${STORAGE_AUTH_ORIGIN}/admin/users?limit=50`, {
        headers: { 'x-api-key': key },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error('Storage user list unavailable');
      const data = await response.json();
      if (data.success !== true || !Array.isArray(data.users)) throw new Error('Invalid storage user list');
      users = data.users.filter((user: unknown) => user && typeof user === 'object').slice(0, 50);
    } catch {
      error = 'Could not load storage users. Check the server configuration and try again.';
    }
  }

  return (
    <section style={{ maxWidth: '900px', margin: '2rem auto', padding: '0 1rem' }}>
      <Link href="/admin">Back to Admin Center</Link>
      <h1>Storage Users</h1>
      {error ? <p role="alert">{error}</p> : users.length === 0 ? <p>No storage users found.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', textAlign: 'left', borderSpacing: '0.75rem' }}>
            <caption>{users.length} users shown</caption>
            <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th></tr></thead>
            <tbody>
              {users.map((user, index) => (
                <tr key={index}>
                  <td>{typeof user.name === 'string' ? user.name : '—'}</td>
                  <td>{typeof user.email === 'string' ? user.email : '—'}</td>
                  <td>{typeof user.role === 'string' ? user.role : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
