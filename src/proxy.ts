import { NextRequest, NextResponse } from 'next/server';
import { AuthError, clearSession, cookieName, identity, json } from '@/lib/lootops';

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Keep retired URLs from resolving as private access keys.
  if (['/subscriptions', '/register', '/watermark.png'].includes(path)) return new NextResponse('Not found', { status: 404 });
  if (path.startsWith('/api/')) {
    const origin = request.headers.get('origin');
    const allowed = process.env.APP_ORIGIN || request.nextUrl.protocol + '//' + request.headers.get('host');
    if (!['GET','HEAD','OPTIONS'].includes(request.method) &&
      (request.headers.get('sec-fetch-site') === 'cross-site' ||
      (origin && origin !== allowed))) {
      return json({error: 'Cross-origin request denied.'}, 403);
    }
    return NextResponse.next();
  }
  const redirect = (target: string) => NextResponse.redirect(new URL(target, request.url));
  const token = request.cookies.get(cookieName)?.value;
  if (!token) return redirect('/login');
  try {
    const user = await identity(token);
    if (path.startsWith('/settings') && !user.isAdmin) return redirect('/profile');
    if (path.startsWith('/admin') && !user.isAdmin) return redirect('/profile');
    return NextResponse.next();
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) return clearSession(redirect('/login?expired=1'));
    return redirect('/login?unavailable=1');
  }
}

export const config = { matcher: ['/watermark.png','/register','/subscriptions','/api/:path*','/admin/:path*','/settings/:path*','/profile/:path*'] };
