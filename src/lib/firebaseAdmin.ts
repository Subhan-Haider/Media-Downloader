import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getDatabase, Database } from 'firebase-admin/database';

if (!getApps().length) {
  try {
    if (process.env.FIREBASE_ADMIN_PROJECT_ID) {
      initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
          clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n').replace(/"/g, ''),
        }),
        databaseURL: `https://${process.env.FIREBASE_ADMIN_PROJECT_ID}-default-rtdb.firebaseio.com`
      });
    } else {
      // Mock/stub initialization if no credentials to avoid crash at build time
      initializeApp({
        projectId: 'demo-project',
        databaseURL: 'https://demo-project-default-rtdb.firebaseio.com',
      });
    }
  } catch (error) {
    console.error('Firebase admin initialization error', error);
  }
}

export const adminAuth: Auth = getApps().length ? getAuth() : ({} as any);
export const adminDb: Database = getApps().length ? getDatabase() : ({} as any);
