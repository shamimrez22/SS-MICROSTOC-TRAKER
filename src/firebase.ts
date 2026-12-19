import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  collection,
  setDoc,
  serverTimestamp,
  query,
  where,
  limit,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export const ALLOWED_RECORD_KEYS = [
  'events',
  'designs',
  'tasks',
  'collections',
  'production',
  'keywords',
  'keywordCollections',
  'seo',
  'sales',
  'research',
  'sources',
  'notifications',
  'preferences',
  'countries',
  'audit',
] as const;

export type RecordDomainKey = (typeof ALLOWED_RECORD_KEYS)[number];

export async function ensureUserWorkspace(
  user: User,
  defaults: { defaultLeadTimeDays: number; timezone: string; selectedGeminiModel: 'gemini-helium' | 'gemini-3.5-flash-lite' }
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName: (user.displayName || 'Contributor').slice(0, 120),
        email: (user.email || '').slice(0, 200),
        defaultLeadTimeDays: Math.min(180, Math.max(1, Math.round(defaults.defaultLeadTimeDays))),
        timezone: defaults.timezone.slice(0, 80) || 'UTC',
        selectedGeminiModel: defaults.selectedGeminiModel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function loadCloudWorkspaceRecords(
  userId: string
): Promise<Partial<Record<RecordDomainKey, unknown>>> {
  const path = `users/${userId}/records`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', userId),
      limit(20)
    );
    const snap = await getDocs(q);
    const out: Partial<Record<RecordDomainKey, unknown>> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const key = data?.recordKey as RecordDomainKey;
      if (ALLOWED_RECORD_KEYS.includes(key) && data?.payload && typeof data.payload === 'object') {
        out[key] = (data.payload as { items?: unknown; value?: unknown }).items ?? (data.payload as { value?: unknown }).value ?? data.payload;
      }
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudDomainRecord(
  userId: string,
  recordKey: RecordDomainKey,
  data: unknown
): Promise<void> {
  const path = `users/${userId}/records/${recordKey}`;
  const ref = doc(db, 'users', userId, 'records', recordKey);
  const payload = Array.isArray(data) ? { items: data } : { value: data };
  try {
    await setDoc(ref, {
      ownerId: userId,
      recordKey,
      payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
