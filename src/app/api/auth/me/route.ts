import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { adminAuth } from '@/lib/firebaseAdmin';
import { getAdmins } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get('session')?.value;
  
  const headers = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0',
  };

  if (!session) {
    return NextResponse.json({ isAdmin: false, isSuperAdmin: false, role: null, email: null }, { headers });
  }

  try {
    const decodedToken = await adminAuth.verifySessionCookie(session, false);
    const email = decodedToken.email;
    
    if (!email) {
      return NextResponse.json({ isAdmin: false, isSuperAdmin: false, role: null, email: null }, { headers });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const admins = getAdmins();
    const adminObj = admins.find(a => (typeof a === 'string' ? (a as string).toLowerCase() === normalizedEmail : a.email?.toLowerCase() === normalizedEmail));
    
    if (adminObj) {
      const role = typeof adminObj === 'string' ? 'full' : (adminObj.role || 'full');
      return NextResponse.json({ 
        isAdmin: true, 
        isSuperAdmin: role === 'super',
        role: role,
        email: email
      }, { headers });
    } else {
      return NextResponse.json({ 
        isAdmin: false, 
        isSuperAdmin: false, 
        role: null,
        email: email
      }, { headers });
    }
  } catch (error: any) {
    if (error?.code !== 'auth/session-cookie-expired' && error?.code !== 'auth/id-token-expired') {
      console.error('Error in /api/auth/me:', error?.message || error);
    }
    
    const res = NextResponse.json({ isAdmin: false, isSuperAdmin: false, role: null, email: null }, { headers });
    // Clear the expired cookie
    res.cookies.delete('session');
    return res;
  }
}
