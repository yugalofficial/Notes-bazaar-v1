import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, initializeFirestore, doc, getDocFromServer, type Firestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

export const FOUNDER_ADMIN_EMAIL = 'yugalofficial63@gmail.com';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

async function evictLegacyFirestoreSw(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('caches' in window) {
      await window.caches.delete('notesbazaar-firestore-cache');
    }
  } catch {}
  try {
    if ('serviceWorker' in navigator && import.meta.env.DEV) {
      const regs = await navigator.serviceWorker.getRegistrations();
      const hadController = Boolean(navigator.serviceWorker.controller);
      if (regs.length > 0) {
        const controllerChanged = hadController
          ? new Promise<void>((resolve) => {
              const timer = window.setTimeout(resolve, 1000);
              navigator.serviceWorker.addEventListener(
                'controllerchange',
                () => {
                  window.clearTimeout(timer);
                  resolve();
                },
                { once: true }
              );
            })
          : Promise.resolve();
        await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
        await controllerChanged;
        await Promise.all(regs.map((reg) => reg.unregister().catch(() => {})));
      }
    }
  } catch {}
}

// CRITICAL: Pass firebaseConfig.firestoreDatabaseId so Enterprise/named Firestore databases resolve properly.
// Enable experimentalForceLongPolling so sandboxed iframes and proxies never stall WebChannel streams.
let firestoreDb: Firestore;
try {
  firestoreDb = initializeFirestore(
    app,
    { experimentalForceLongPolling: true },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}
export const db = firestoreDb;
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export { firebaseConfig };

export function isFounderAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === FOUNDER_ADMIN_EMAIL);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  await evictLegacyFirestoreSw();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  testConnection();
}
