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
    return NextResponse.json({ isAdmin: false, isSuperAdmin: false, email: null }, { headers });
  }

  try {
    const decodedToken = await adminAuth.verifySessionCookie(session, false);
    const email = decodedToken.email;
    
    if (!email) {
      return NextResponse.json({ isAdmin: false, isSuperAdmin: false, email: null }, { headers });
    }

    const admins = getAdmins();
    const adminObj = admins.find(a => a.email.toLowerCase() === email.toLowerCase());
    
    if (adminObj) {
      return NextResponse.json({ 
        isAdmin: true, 
        isSuperAdmin: adminObj.role === 'super',
        role: adminObj.role,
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
  } catch (error) {
    return NextResponse.json({ isAdmin: false, isSuperAdmin: false, email: null }, { headers });
  }
}
