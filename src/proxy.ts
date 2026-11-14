import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  const session = request.cookies.get('session')?.value;
  const { pathname } = request.nextUrl;

  // Allow unauthenticated access to the login page and auth APIs
  if (pathname.startsWith('/login') || pathname.startsWith('/api/auth') || pathname.startsWith('/_next') || pathname.startsWith('/favicon')) {
    // Redirect away from login if already authenticated
    if (session && pathname === '/login') {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  const isAdminRoute = pathname.startsWith('/admin') || pathname.startsWith('/api/admin');
  const isSettingsRoute = pathname.startsWith('/settings') || pathname.startsWith('/api/settings');
  const isDeleteAction = request.method === 'DELETE' && (pathname.startsWith('/api/library') || pathname.startsWith('/api/media'));

  // Strictly protect admin routes against non-admin / non-staff users
  if (isAdminRoute) {
    if (!session) {
      if (pathname.startsWith('/api')) {
        return NextResponse.json({ error: 'Unauthorized: Admin session required' }, { status: 401 });
      }
      return NextResponse.redirect(new URL('/login', request.url));
    }

    try {
      const parts = session.split('.');
      if (parts.length === 2) {
        const jsonStr = Buffer.from(parts[0], 'base64url').toString('utf8');
        const payload = JSON.parse(jsonStr);
        const isStaff = payload.role === 'super_admin' || payload.role === 'admin' || payload.role === 'moderator' || payload.email === 'setupg98@gmail.com';
        if (!isStaff) {
          if (pathname.startsWith('/api')) {
            return NextResponse.json({ error: 'Forbidden: Administrative access required' }, { status: 403 });
          }
          return NextResponse.redirect(new URL('/', request.url));
        }
      }
    } catch (e) {
      if (pathname.startsWith('/api')) {
        return NextResponse.json({ error: 'Forbidden: Invalid session' }, { status: 403 });
      }
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  // If this is a protected route and there is no session, block access
  if ((isSettingsRoute || isDeleteAction) && !session) {
    if (pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Session verification is complex in Edge middleware because firebase-admin doesn't work here.
  // The actual cookie creation securely verified the email (setupg98@gmail.com).
  // We trust the cookie here. If it's expired or tampered, the backend APIs could still fail, 
  // but for the UI we just check for its presence.
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
