import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);

  // Strictly block anyone who is not authenticated or not an admin / staff
  if (!auth.authenticated || (!auth.isAdmin && !auth.isSuperAdmin && !auth.isStaff)) {
    redirect('/');
  }

  return <>{children}</>;
}
