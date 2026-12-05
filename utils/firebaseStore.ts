/**
 * NotesBazaar Cloud Firestore & Firebase Storage Integration Layer
 *
 * Uses client-side Firebase SDK with strict blueprint payload sanitization,
 * structured handleFirestoreError() wrappers, and serverTimestamp() integrity.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { reauthenticateWithPopup, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { auth, db, googleProvider, handleFirestoreError, isFounderAdminEmail, OperationType, storage } from './firebase';
import { DEFAULT_CATEGORIES, LAUNCH_CATALOG_PRODUCTS, ProductCategoryRecord } from './launchCatalog';
import { normalizeAdminRole } from './adminPermissions';
import { AdminRole, ExamType, Note, Order, Review, SupportTicket, User } from '../types';

function tsToIso(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val?.toDate === 'function') return val.toDate().toISOString();
  return new Date().toISOString();
}

export function sanitizeId(input: string, fallbackPrefix = 'item'): string {
  const cleaned = String(input || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export function sanitizeSlug(input: string): string {
  const cleaned = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 76);
  return cleaned.length >= 2 ? cleaned : `cat-${Date.now().toString(36)}`;
}

export function mapFirestoreProduct(data: any, id: string): Note {
  const price = Math.max(0, Number(data.price ?? 0));
  const originalPrice = data.originalPrice !== undefined ? Number(data.originalPrice) : undefined;
  const coverImage = typeof data.coverImage === 'string' ? data.coverImage : '';
  const previewImages: string[] = Array.isArray(data.previewImages)
    ? data.previewImages.filter((u: any) => typeof u === 'string' && u.length > 0)
    : [];
  const mergedPreviews = coverImage
    ? [coverImage, ...previewImages.filter((p) => p !== coverImage)]
    : previewImages;

  return {
    id,
    title: String(data.title || 'NotesBazaar Study Pack'),
    category: String(data.category || 'Static GK & General Awareness'),
    examType: (data.examType || ExamType.SSC) as ExamType,
    productType: String(data.productType || (price === 0 ? 'Free Starter PDF' : 'Digital PDF')),
    description: String(data.description || ''),
    price,
    originalPrice: originalPrice && originalPrice > price ? originalPrice : undefined,
    currency: 'INR',
    previewImages: mergedPreviews,
    fileUrl: '', // Private storage paths are never exposed in public product docs
    fileName: String(data.fileName || `${id}.pdf`),
    fileSizeLabel: String(data.fileSizeLabel || 'Ready · PDF'),
    fileStatus: data.fileStatus === 'ready' ? 'ready' : 'file_pending',
    rating: Number(data.rating || 0),
    reviewsCount: Number(data.reviewsCount || 0),
    isBestseller: Boolean(data.isFeatured || data.isBestseller),
    pagesCount: String(data.pagesCount || ''),
    updatedLabel: String(data.updatedLabel || ''),
    examSuitability: Array.isArray(data.examSuitability) ? data.examSuitability : [],
    keyTopics: Array.isArray(data.keyTopics) ? data.keyTopics : [],
    isEnabled: data.isPublished !== false,
    isArchived: data.isPublished === false,
    downloadLimit: Number(data.downloadLimit || 5),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function getFirebaseAdminRole(fbUser: FirebaseUser | null): Promise<AdminRole | null> {
  if (!fbUser || !fbUser.emailVerified) return null;
  if (isFounderAdminEmail(fbUser.email)) return 'owner';
  try {
    const snap = await getDoc(doc(db, 'admins', fbUser.uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data?.status === 'disabled') return null;
    return normalizeAdminRole(data?.role);
  } catch {
    return null;
  }
}

export async function checkIsFirebaseAdmin(fbUser: FirebaseUser | null): Promise<boolean> {
  const role = await getFirebaseAdminRole(fbUser);
  return role !== null;
}

export async function reauthenticateAdminWithGoogle(): Promise<boolean> {
  if (!auth.currentUser) {
    throw new Error('No active Firebase session found. Sign in again to confirm this critical change.');
  }
  await reauthenticateWithPopup(auth.currentUser, googleProvider);
  return true;
}

export async function testFirestoreConnectionLive(): Promise<{ connected: boolean; latencyMs: number; error?: string }> {
  const started = Date.now();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { connected: true, latencyMs: Date.now() - started };
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions')) {
      return { connected: true, latencyMs: Date.now() - started };
    }
    return { connected: false, latencyMs: Date.now() - started, error: msg };
  }
}

export async function syncFirebaseUserProfile(fbUser: FirebaseUser): Promise<User> {
  const uid = sanitizeId(fbUser.uid, 'usr');
  const displayName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Student').slice(0, 120);
  const email = (fbUser.email || '').trim().toLowerCase().slice(0, 200);
  const adminRole = await getFirebaseAdminRole(fbUser);
  const isAdmin = adminRole !== null;

  if (fbUser.emailVerified) {
    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid,
          displayName,
          membershipType: 'none',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const privRef = doc(db, 'users', uid, 'private', 'info');
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists() && email) {
        await setDoc(privRef, {
          email,
          phone: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      // Non-fatal if rules reject unverified accounts; structured log captured
      console.warn('User profile sync skipped:', err);
    }
  }

  let purchasedNotes: string[] = [];
  try {
    const entQ = query(collection(db, 'entitlements'), where('userId', '==', uid));
    const entSnap = await getDocs(entQ);
    purchasedNotes = entSnap.docs
      .map((d) => d.data())
      .filter((e) => e.status === 'active')
      .map((e) => String(e.productId));
  } catch {
    purchasedNotes = [];
  }

  return {
    uid,
    email,
    displayName,
    role: isAdmin ? 'admin' : 'user',
    ...(adminRole ? { adminRole } : {}),
    purchasedNotes,
    membershipType: 'none',
    emailVerified: fbUser.emailVerified,
    status: 'active',
  };
}

export async function signInWithGoogleFirebase(): Promise<{ user: User; idToken: string }> {
  const cred = await signInWithPopup(auth, googleProvider);
  const idToken = await cred.user.getIdToken();
  const user = await syncFirebaseUserProfile(cred.user);
  return { user, idToken };
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function getFirebaseIdToken(): Promise<string> {
  if (!auth.currentUser) return '';
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return '';
  }
}

// ============================================================================
// PRODUCTS CRUD (Firestore)
// ============================================================================

export async function fetchPublishedProductsFirestore(): Promise<Note[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), where('isPublished', '==', true));
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs
      .map((d) => mapFirestoreProduct(d.data(), d.id))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  } catch (error) {
    // Public fallback if Firestore is temporarily unreachable
    console.warn('Firestore published products read notice:', error);
    return [];
  }
}

export async function fetchAllProductsAdminFirestore(): Promise<Note[]> {
  const path = 'products';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs
      .map((d) => mapFirestoreProduct(d.data(), d.id))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductByIdFirestore(productId: string): Promise<Note | null> {
  const cleanId = sanitizeId(productId);
  const path = `products/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'products', cleanId));
    if (!snap.exists()) return null;
    return mapFirestoreProduct(snap.data(), snap.id);
  } catch {
    return null;
  }
}

export async function seedLaunchCatalogToFirestore(): Promise<{ seededProducts: number; seededCategories: number }> {
  const batch = writeBatch(db);
  let seededProducts = 0;
  let seededCategories = 0;

  try {
    for (const cat of DEFAULT_CATEGORIES) {
      const catRef = doc(db, 'categories', cat.id);
      const existingCat = await getDoc(catRef);
      if (!existingCat.exists()) {
        batch.set(catRef, {
          id: cat.id,
          name: cat.name.slice(0, 80),
          slug: cat.slug.slice(0, 80),
          description: cat.description.slice(0, 300),
          sortOrder: cat.sortOrder,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCategories += 1;
      }
    }

    for (const prod of LAUNCH_CATALOG_PRODUCTS) {
      const prodRef = doc(db, 'products', prod.id);
      const existingProd = await getDoc(prodRef);
      if (!existingProd.exists()) {
        batch.set(prodRef, {
          id: prod.id,
          title: prod.title.slice(0, 180),
          description: prod.description.slice(0, 3000),
          category: prod.category.slice(0, 100),
          examType: String(prod.examType).slice(0, 60),
          productType: (prod.productType || 'Digital PDF').slice(0, 60),
          price: Math.max(0, Number(prod.price || 0)),
          originalPrice: Number(prod.originalPrice || prod.price || 0),
          currency: 'INR',
          coverImage: '',
          previewImages: [],
          fileName: (prod.fileName || `${prod.id}.pdf`).slice(0, 200),
          fileType: 'PDF',
          fileSizeLabel: (prod.fileSizeLabel || 'Ready · PDF').slice(0, 40),
          fileStatus: 'ready',
          hasFreeSample: true,
          isPublished: true,
          isFeatured: Boolean(prod.isBestseller),
          isBestseller: Boolean(prod.isBestseller),
          pagesCount: (prod.pagesCount || '').slice(0, 40),
          updatedLabel: (prod.updatedLabel || '').slice(0, 100),
          examSuitability: (prod.examSuitability || []).slice(0, 12),
          keyTopics: (prod.keyTopics || []).slice(0, 25),
          downloadLimit: Number(prod.downloadLimit || 5),
          rating: 0,
          reviewsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededProducts += 1;
      }
    }

    if (seededProducts > 0 || seededCategories > 0) {
      await batch.commit();
    }
    return { seededProducts, seededCategories };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export interface AdminProductInput {
  id?: string;
  title: string;
  description: string;
  category: string;
  examType: string;
  productType?: string;
  price: number;
  originalPrice?: number;
  coverImage?: string;
  previewImages?: string[];
  fileName?: string;
  fileType?: string;
  fileSizeLabel?: string;
  fileStatus?: 'ready' | 'file_pending';
  hasFreeSample?: boolean;
  isPublished: boolean;
  isFeatured: boolean;
  pagesCount?: string;
  updatedLabel?: string;
  examSuitability?: string[];
  keyTopics?: string[];
  downloadLimit?: number;
}

export async function saveProductAdminFirestore(input: AdminProductInput): Promise<Note> {
  const id = sanitizeId(input.id || `NB-${input.title.slice(0, 24)}-${Date.now().toString(36)}`, 'NB');
  const docRef = doc(db, 'products', id);
  const path = `products/${id}`;

  const cleanPrice = Math.max(0, Math.min(100000, Math.round(Number(input.price || 0))));
  const cleanOrig =
    input.originalPrice !== undefined && Number(input.originalPrice) > cleanPrice
      ? Math.min(200000, Math.round(Number(input.originalPrice)))
      : cleanPrice;

  const baseFields = {
    title: String(input.title || '').trim().slice(0, 180),
    description: String(input.description || '').trim().slice(0, 3000),
    category: String(input.category || 'Static GK & General Awareness').trim().slice(0, 100),
    examType: String(input.examType || 'SSC').trim().slice(0, 60),
    productType: String(input.productType || (cleanPrice === 0 ? 'Free Starter PDF' : 'Digital PDF')).slice(0, 60),
    price: cleanPrice,
    originalPrice: cleanOrig,
    coverImage: String(input.coverImage || '').slice(0, 1000),
    previewImages: (input.previewImages || []).filter(Boolean).slice(0, 10),
    fileName: String(input.fileName || `${id}.pdf`).slice(0, 200),
    fileType: String(input.fileType || 'PDF').slice(0, 40),
    fileSizeLabel: String(input.fileSizeLabel || (input.fileStatus === 'ready' ? 'Ready · PDF' : 'Awaiting upload')).slice(0, 40),
    fileStatus: input.fileStatus === 'ready' ? 'ready' : 'file_pending',
    hasFreeSample: input.hasFreeSample !== false,
    isPublished: Boolean(input.isPublished),
    isFeatured: Boolean(input.isFeatured),
    isBestseller: Boolean(input.isFeatured),
    pagesCount: String(input.pagesCount || '').slice(0, 40),
    updatedLabel: String(input.updatedLabel || '').slice(0, 100),
    examSuitability: (input.examSuitability || []).filter(Boolean).slice(0, 12),
    keyTopics: (input.keyTopics || []).filter(Boolean).slice(0, 25),
    downloadLimit: Math.max(1, Math.min(100, Number(input.downloadLimit || 5))),
  };

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, {
        ...baseFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id,
        currency: 'INR',
        rating: 0,
        reviewsCount: 0,
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(docRef);
    return mapFirestoreProduct(fresh.data(), id);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProductFlagsAdminFirestore(
  productId: string,
  patch: Partial<{ isPublished: boolean; isFeatured: boolean; isBestseller: boolean; coverImage: string; fileName: string; fileType: string; fileSizeLabel: string; fileStatus: 'ready' | 'file_pending' }>
): Promise<void> {
  const cleanId = sanitizeId(productId);
  const path = `products/${cleanId}`;
  try {
    await updateDoc(doc(db, 'products', cleanId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePrivateProductFileMetadata(
  productId: string,
  meta: { storagePath: string; fileName: string; fileType: string; sizeBytes: number }
): Promise<void> {
  const cleanId = sanitizeId(productId);
  const uid = auth.currentUser?.uid || 'admin';
  const docRef = doc(db, 'products', cleanId, 'privateFiles', 'master');
  const path = `products/${cleanId}/privateFiles/master`;
  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, {
        storagePath: meta.storagePath.slice(0, 500),
        fileName: meta.fileName.slice(0, 200),
        fileType: meta.fileType.slice(0, 100),
        sizeBytes: Math.max(0, Math.min(104857600, Math.round(meta.sizeBytes))),
        uploadedByUid: sanitizeId(uid, 'adm'),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        storagePath: meta.storagePath.slice(0, 500),
        fileName: meta.fileName.slice(0, 200),
        fileType: meta.fileType.slice(0, 100),
        sizeBytes: Math.max(0, Math.min(104857600, Math.round(meta.sizeBytes))),
        uploadedByUid: sanitizeId(uid, 'adm'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductAdminFirestore(productId: string): Promise<void> {
  const cleanId = sanitizeId(productId);
  const path = `products/${cleanId}`;
  try {
    // Attempt safe cleanup of private file metadata & Firebase Storage asset
    const privRef = doc(db, 'products', cleanId, 'privateFiles', 'master');
    try {
      const privSnap = await getDoc(privRef);
      if (privSnap.exists()) {
        const storagePath = privSnap.data()?.storagePath;
        if (typeof storagePath === 'string' && storagePath.startsWith('products/')) {
          await deleteObject(ref(storage, storagePath)).catch(() => {});
        }
        await deleteDoc(privRef);
      }
    } catch {
      // Ignore if privateFiles/master didn't exist
    }
    await deleteDoc(doc(db, 'products', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// FIREBASE STORAGE + BACKEND VAULT UPLOADS WITH REAL PROGRESS
// ============================================================================

export function uploadFileWithProgressToBackend(
  endpoint: string,
  formData: FormData,
  idToken: string,
  onProgress: (pct: number) => void
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (idToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    }
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
          resolve(parsed.data);
        } else {
          reject(new Error(parsed.message || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Invalid upload server response (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during file upload.'));
    xhr.send(formData);
  });
}

export async function uploadCoverImageAdmin(
  productId: string,
  file: File,
  onProgress: (pct: number) => void
): Promise<string> {
  const cleanId = sanitizeId(productId);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

  // Try Firebase Storage first if bucket is active; fallback cleanly to secure server cover store
  try {
    const storageRef = ref(storage, `covers/${cleanId}/${Date.now()}_${safeName}`);
    const url = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, { contentType: file.type });
      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0) {
            onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        async () => {
          const dl = await getDownloadURL(task.snapshot.ref);
          resolve(dl);
        }
      );
    });
    return url;
  } catch {
    // Fallback to server-hosted public covers directory
    const idToken = await getFirebaseIdToken();
    const formData = new FormData();
    formData.append('productId', cleanId);
    formData.append('cover', file);
    const data = await uploadFileWithProgressToBackend('/api/admin/upload-cover', formData, idToken, onProgress);
    return String(data.coverUrl || '');
  }
}

// ============================================================================
// CATEGORIES CRUD (Firestore)
// ============================================================================

export async function fetchCategoriesFirestore(adminMode = false): Promise<ProductCategoryRecord[]> {
  const path = 'categories';
  try {
    const q = adminMode
      ? query(collection(db, path), orderBy('sortOrder', 'asc'))
      : query(collection(db, path), where('isActive', '==', true));
    const snap = await getDocs(q);
    if (snap.empty) return DEFAULT_CATEGORIES;
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          slug: String(data.slug || d.id),
          description: String(data.description || ''),
          sortOrder: Number(data.sortOrder || 0),
          isActive: data.isActive !== false,
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export async function saveCategoryAdminFirestore(cat: {
  id?: string;
  name: string;
  description?: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<ProductCategoryRecord> {
  const slug = sanitizeSlug(cat.name);
  const id = sanitizeId(cat.id || `cat-${slug}`, 'cat');
  const docRef = doc(db, 'categories', id);
  const path = `categories/${id}`;
  try {
    const existing = await getDoc(docRef);
    const payload = {
      name: cat.name.trim().slice(0, 80),
      slug,
      description: String(cat.description || '').trim().slice(0, 300),
      sortOrder: Math.max(0, Math.min(10000, Number(cat.sortOrder ?? 10))),
      isActive: cat.isActive !== false,
    };
    if (existing.exists()) {
      await updateDoc(docRef, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(docRef, {
        id,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryAdminFirestore(categoryId: string): Promise<void> {
  const cleanId = sanitizeId(categoryId);
  try {
    await deleteDoc(doc(db, 'categories', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${cleanId}`);
  }
}

// ============================================================================
// FREE PRODUCT CLAIM & ORDERS / ENTITLEMENTS (Firestore)
// ============================================================================

export async function claimFreeProductFirestore(product: Note): Promise<{ orderId: string; entitlementId: string }> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || !fbUser.email) {
    throw new Error('Please sign in with Google to claim free study packs into your Library.');
  }
  if (product.price !== 0) {
    throw new Error('Only ₹0 free study packs can be claimed without checkout.');
  }

  const uid = sanitizeId(fbUser.uid, 'usr');
  const prodId = sanitizeId(product.id);
  const orderId = sanitizeId(`ORD-FREE-${Date.now().toString(36)}`, 'ORD');
  const entitlementId = `${uid}_${prodId}`;
  const cleanEmail = fbUser.email.trim().toLowerCase();

  try {
    const prodSnap = await getDoc(doc(db, 'products', prodId));
    if (prodSnap.exists()) {
      await setDoc(doc(db, 'orders', orderId), {
        id: orderId,
        userId: uid,
        customerEmail: cleanEmail,
        customerName: (fbUser.displayName || 'Student').slice(0, 120),
        productId: prodId,
        productTitle: product.title.slice(0, 200),
        planId: 'standard',
        amount: 0,
        subtotal: 0,
        discountAmount: 0,
        tipAmount: 0,
        currency: 'INR',
        status: 'paid',
        deliveryStatus: 'delivered',
        paymentId: `FREE-${orderId}`,
        paymentMethod: 'Free Claim',
        verifiedByServer: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'entitlements', entitlementId), {
        id: entitlementId,
        userId: uid,
        userEmail: cleanEmail,
        productId: prodId,
        orderId,
        status: 'active',
        downloadCount: 0,
        downloadLimit: Number(product.downloadLimit || 10),
        grantedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { orderId, entitlementId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function fetchUserOrdersFirestore(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const o = d.data();
        return {
          id: d.id,
          uid: o.userId,
          user_email: String(o.customerEmail || ''),
          amount: Number(o.amount || 0),
          subtotal: Number(o.subtotal || o.amount || 0),
          discount_amount: Number(o.discountAmount || 0),
          currency: 'INR',
          status: (o.status || 'pending') as Order['status'],
          delivery_status: o.deliveryStatus || 'delivered',
          product_id: String(o.productId || ''),
          product_title: String(o.productTitle || ''),
          payment_id: String(o.paymentId || ''),
          razorpay_order_id: String(o.razorpayOrderId || ''),
          payment_method: String(o.paymentMethod || 'Razorpay'),
          verified_by_server: Boolean(o.verifiedByServer),
          created_at: tsToIso(o.createdAt),
          updated_at: tsToIso(o.updatedAt),
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } catch {
    return [];
  }
}

export async function fetchAdminOrdersFirestore(): Promise<Order[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs
      .map((d) => {
        const o = d.data();
        return {
          id: d.id,
          uid: o.userId,
          user_email: String(o.customerEmail || ''),
          amount: Number(o.amount || 0),
          subtotal: Number(o.subtotal || o.amount || 0),
          discount_amount: Number(o.discountAmount || 0),
          currency: 'INR',
          status: (o.status || 'pending') as Order['status'],
          delivery_status: o.deliveryStatus || 'pending',
          product_id: String(o.productId || ''),
          product_title: String(o.productTitle || ''),
          payment_id: String(o.paymentId || ''),
          razorpay_order_id: String(o.razorpayOrderId || ''),
          payment_method: String(o.paymentMethod || 'Razorpay'),
          verified_by_server: Boolean(o.verifiedByServer),
          created_at: tsToIso(o.createdAt),
          updated_at: tsToIso(o.updatedAt),
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatusAdminFirestore(
  orderId: string,
  status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded',
  deliveryStatus: 'pending' | 'delivered' | 'awaiting_pdf' | 'revoked'
): Promise<void> {
  const cleanId = sanitizeId(orderId);
  try {
    await updateDoc(doc(db, 'orders', cleanId), {
      status,
      deliveryStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
  }
}

// ============================================================================
// REVIEWS & SUPPORT TICKETS (Firestore)
// ============================================================================

export async function fetchProductReviewsFirestore(productId: string): Promise<Review[]> {
  const cleanId = sanitizeId(productId);
  try {
    const q = query(collection(db, 'reviews'), where('productId', '==', cleanId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          uid: String(r.userId || ''),
          userName: String(r.userName || 'Student'),
          userEmail: '',
          productId: String(r.productId || cleanId),
          rating: Number(r.rating || 5),
          comment: String(r.comment || ''),
          verifiedPurchase: Boolean(r.verifiedPurchase),
          createdAt: tsToIso(r.createdAt),
          updatedAt: tsToIso(r.updatedAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export async function fetchAdminTicketsFirestore(): Promise<SupportTicket[]> {
  try {
    const snap = await getDocs(collection(db, 'supportTickets'));
    return snap.docs
      .map((d) => {
        const t = d.data();
        return {
          id: d.id,
          uid: t.userId,
          name: String(t.name || ''),
          email: String(t.email || ''),
          subject: String(t.subject || ''),
          message: String(t.message || ''),
          orderId: t.orderId || '',
          status: (t.status || 'open') as SupportTicket['status'],
          adminReply: t.adminReply || '',
          created_at: tsToIso(t.createdAt),
          updated_at: tsToIso(t.updatedAt),
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } catch {
    return [];
  }
}
