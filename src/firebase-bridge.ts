import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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

export interface WorkerPermissions {
  sectionMobile: boolean;
  sectionParts: boolean;
  sectionFolders: boolean;
  sectionKhata: boolean;
  allowSellPopup?: boolean;
  khata: boolean;
  folders: boolean;
  stock: boolean;
  delhi: boolean;
  restock: boolean;
  secondhand: boolean;
  bills: boolean;
  viewCostPrice: boolean;
  canDelete: boolean;
}

const DEFAULT_WORKER_PERMISSIONS: WorkerPermissions = {
  sectionMobile: true,
  sectionParts: true,
  sectionFolders: true,
  sectionKhata: false,
  allowSellPopup: false,
  khata: false,
  folders: true,
  stock: true,
  delhi: true,
  restock: false,
  secondhand: true,
  bills: true,
  viewCostPrice: false,
  canDelete: false,
};

const FULL_ADMIN_PERMISSIONS: WorkerPermissions = {
  sectionMobile: true,
  sectionParts: true,
  sectionFolders: true,
  sectionKhata: true,
  allowSellPopup: true,
  khata: true,
  folders: true,
  stock: true,
  delhi: true,
  restock: true,
  secondhand: true,
  bills: true,
  viewCostPrice: true,
  canDelete: true,
};

const BOOTSTRAPPED_ADMIN_EMAIL = 'prashant.aggarwal@gyws.org';
const PENDING_INVITE_STORAGE_KEY = 'mc_pending_admin_invite_v1';

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // ignore persistence errors in restricted private browsing
});

function sanitizeEmail(raw: unknown): string {
  const email = String(raw || '').trim().toLowerCase();
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function sanitizePermissionsMap(raw: Partial<WorkerPermissions> | undefined): WorkerPermissions {
  const allowedKeys: (keyof WorkerPermissions)[] = [
    'sectionMobile',
    'sectionParts',
    'sectionFolders',
    'sectionKhata',
    'allowSellPopup',
    'khata',
    'folders',
    'stock',
    'delhi',
    'restock',
    'secondhand',
    'bills',
    'viewCostPrice',
    'canDelete',
  ];
  const next: WorkerPermissions = { ...DEFAULT_WORKER_PERMISSIONS };
  if (raw && typeof raw === 'object') {
    for (const key of allowedKeys) {
      if (typeof raw[key] === 'boolean') {
        next[key] = raw[key];
      }
    }
  }
  return next;
}

function toSafeErrorMessage(error: unknown, operationType: OperationType): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return 'Access denied. Please sign in with an authorized account.';
  }
  if (code === 'not-found') {
    return 'Requested record was not found.';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return 'Network unavailable. Please try again.';
  }
  if (code === 'resource-exhausted') {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (operationType === OperationType.DELETE) {
    return 'Could not delete this record. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  _path: string | null,
  rethrow = true
): void {
  const safeMsg = toSafeErrorMessage(error, operationType);
  if (rethrow) {
    throw new Error(safeMsg);
  }
}

function captureInviteCodeFromUrl(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('admin_setup') || '').trim().toUpperCase();
    if (code && /^[A-Z0-9_-]{8,64}$/.test(code)) {
      sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, code);
      params.delete('admin_setup');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', next);
    }
  } catch {
    // ignore URL errors
  }
}
captureInviteCodeFromUrl();

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch {
    // Offline or restricted preview; keep logs silent
  }
}

interface AdminRecord {
  id: string;
  uid: string;
  email: string;
  displayName?: string;
  role: string;
  claimSource: string;
}

interface InviteRecord {
  id: string;
  code: string;
  active: boolean;
  maxUses: number;
  usedCount: number;
  usedEmails: string[];
  note?: string;
}

interface WorkerRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  locked: boolean;
  lockReason?: string;
  permissions: Partial<WorkerPermissions>;
}

interface BridgeState {
  authReady: boolean;
  roleResolved: boolean;
  user: User | null;
  isAdmin: boolean;
  canClaimOwner: boolean;
  isRegisteredWorker: boolean;
  workerDoc: WorkerRecord | null;
  isLocked: boolean;
  lockReason: string;
  previewWorkerId: string | null;
  permissions: WorkerPermissions;
  workers: WorkerRecord[];
  transactions: Record<string, unknown>[];
  secondHandPhones: Record<string, unknown>[];
  shopLists: Record<string, Record<string, unknown>>;
  admins: AdminRecord[];
  pendingOwnerEmails: string[];
  adminInvites: InviteRecord[];
  pendingInviteCode: string;
}

const state: BridgeState = {
  authReady: false,
  roleResolved: false,
  user: null,
  isAdmin: false,
  canClaimOwner: false,
  isRegisteredWorker: false,
  workerDoc: null,
  isLocked: false,
  lockReason: '',
  previewWorkerId: null,
  permissions: { ...DEFAULT_WORKER_PERMISSIONS },
  workers: [],
  transactions: [],
  secondHandPhones: [],
  shopLists: {},
  admins: [],
  pendingOwnerEmails: [],
  adminInvites: [],
  pendingInviteCode: sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY) || '',
};

const listeners = new Set<(s: BridgeState) => void>();
let activeUnsubs: Unsubscribe[] = [];

function clearListeners(): void {
  activeUnsubs.forEach((unsub) => {
    try {
      unsub();
    } catch {
      // ignore
    }
  });
  activeUnsubs = [];
  clearWorkerDataListeners();
}

function recomputeEffectiveAccess(): void {
  if (!state.user) {
    state.permissions = {
      sectionMobile: false,
      sectionParts: false,
      sectionFolders: false,
      sectionKhata: false,
      khata: false,
      folders: false,
      stock: false,
      delhi: false,
      restock: false,
      secondhand: false,
      bills: false,
      viewCostPrice: false,
      canDelete: false,
    };
    state.isLocked = false;
    state.lockReason = '';
    return;
  }

  if (state.isAdmin) {
    if (state.previewWorkerId) {
      const target = state.workers.find((w) => w.id === state.previewWorkerId);
      state.permissions = {
        ...DEFAULT_WORKER_PERMISSIONS,
        ...(target?.permissions || {}),
      };
      state.isLocked = false;
      state.lockReason = '';
    } else {
      state.permissions = { ...FULL_ADMIN_PERMISSIONS };
      state.isLocked = false;
      state.lockReason = '';
    }
    return;
  }

  if (state.isRegisteredWorker && state.workerDoc) {
    state.permissions = {
      ...DEFAULT_WORKER_PERMISSIONS,
      ...(state.workerDoc.permissions || {}),
    };
    state.isLocked = Boolean(state.workerDoc.locked);
    state.lockReason = state.workerDoc.lockReason || '';
    return;
  }

  // Signed-in guest/unlinked account (e.g. Father before entering 1-time code)
  state.permissions = {
    ...DEFAULT_WORKER_PERMISSIONS,
    restock: false,
    viewCostPrice: false,
    canDelete: false,
  };
  state.isLocked = false;
  state.lockReason = '';
}

function emit(): void {
  recomputeEffectiveAccess();
  const snapshot = { ...state };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch (err) {
      console.error('mcFirebase subscriber error:', err);
    }
  });
}

function sanitizeId(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 100);
  return cleaned || `id_${Date.now()}`;
}

function generateSetupCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randBytes = new Uint8Array(8);
  crypto.getRandomValues(randBytes);
  const chars = Array.from(randBytes, (b) => alphabet[b % alphabet.length]);
  return `MC-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

async function ensureShopConfigForAdmin(user: User): Promise<void> {
  const cfgRef = doc(db, 'settings', 'shop_config');
  try {
    const cfgSnap = await getDoc(cfgRef);
    if (!cfgSnap.exists()) {
      await setDoc(cfgRef, {
        ownerUid: user.uid,
        ownerEmail: (user.email || '').toLowerCase(),
        pendingOwnerEmails: [],
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/shop_config', false);
  }
}

function attachAdminListeners(user: User): void {
  // 1. Workers
  const workersQ = query(collection(db, 'workers'), limit(50));
  activeUnsubs.push(
    onSnapshot(
      workersQ,
      (snap) => {
        state.workers = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WorkerRecord, 'id'>),
        }));
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workers', false)
    )
  );

  // 2. Synced Transactions
  const txQ = query(collection(db, 'transactions'), limit(500));
  activeUnsubs.push(
    onSnapshot(
      txQ,
      (snap) => {
        state.transactions = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        }));
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions', false)
    )
  );

  // 3. Admins list (shows both linked Father Gmail accounts!)
  const adminsQ = query(collection(db, 'admins'), limit(10));
  activeUnsubs.push(
    onSnapshot(
      adminsQ,
      (snap) => {
        state.admins = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminRecord, 'id'>),
        }));
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins', false)
    )
  );

  // 4. Shop config (pre-approved emails)
  activeUnsubs.push(
    onSnapshot(
      doc(db, 'settings', 'shop_config'),
      (snap) => {
        const data = snap.data();
        state.pendingOwnerEmails = Array.isArray(data?.pendingOwnerEmails)
          ? (data.pendingOwnerEmails as string[])
          : [];
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/shop_config', false)
    )
  );

  // 5. Active one-time admin invite codes
  const invitesQ = query(collection(db, 'adminInvites'), limit(20));
  activeUnsubs.push(
    onSnapshot(
      invitesQ,
      (snap) => {
        state.adminInvites = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<InviteRecord, 'id'>),
        }));
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'adminInvites', false)
    )
  );

  // 6. Shared shop data across phones
  attachSharedShopListeners();

  void ensureShopConfigForAdmin(user);
}

function attachSharedShopListeners(): void {
  const shQ = query(collection(db, 'secondHandPhones'), limit(500));
  activeUnsubs.push(
    onSnapshot(
      shQ,
      (snap) => {
        state.secondHandPhones = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        }));
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'secondHandPhones', false)
    )
  );

  const listsQ = query(collection(db, 'shopLists'), limit(25));
  activeUnsubs.push(
    onSnapshot(
      listsQ,
      (snap) => {
        const next: Record<string, Record<string, unknown>> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as Record<string, unknown>;
        });
        state.shopLists = next;
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'shopLists', false)
    )
  );
}

let workerDataUnsubs: Unsubscribe[] = [];

function clearWorkerDataListeners(): void {
  workerDataUnsubs.forEach((u) => {
    try {
      u();
    } catch {
      // ignore
    }
  });
  workerDataUnsubs = [];
}

function attachWorkerDataListeners(): void {
  if (workerDataUnsubs.length > 0) return;
  const txQ = query(collection(db, 'transactions'), limit(500));
  workerDataUnsubs.push(
    onSnapshot(
      txQ,
      (snap) => {
        state.transactions = snap.docs.map((docItem) => ({
          id: docItem.id,
          ...(docItem.data() as Record<string, unknown>),
        }));
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions', false)
    )
  );
  const shQ = query(collection(db, 'secondHandPhones'), limit(500));
  workerDataUnsubs.push(
    onSnapshot(
      shQ,
      (snap) => {
        state.secondHandPhones = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        }));
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'secondHandPhones', false)
    )
  );
  const listsQ = query(collection(db, 'shopLists'), limit(25));
  workerDataUnsubs.push(
    onSnapshot(
      listsQ,
      (snap) => {
        const next: Record<string, Record<string, unknown>> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as Record<string, unknown>;
        });
        state.shopLists = next;
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'shopLists', false)
    )
  );
}

function attachWorkerListeners(emailLower: string): void {
  const wQ = query(collection(db, 'workers'), where('email', '==', emailLower), limit(1));
  activeUnsubs.push(
    onSnapshot(
      wQ,
      (snap) => {
        if (!snap.empty) {
          const d = snap.docs[0];
          const wDoc = { id: d.id, ...(d.data() as Omit<WorkerRecord, 'id'>) };
          state.isRegisteredWorker = true;
          state.workerDoc = wDoc;
          if (wDoc.locked) {
            clearWorkerDataListeners();
            state.transactions = [];
            state.secondHandPhones = [];
            state.shopLists = {};
          } else {
            attachWorkerDataListeners();
          }
        } else {
          clearWorkerDataListeners();
          state.isRegisteredWorker = false;
          state.workerDoc = null;
          state.transactions = [];
          state.secondHandPhones = [];
          state.shopLists = {};
        }
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workers', false)
    )
  );
}

async function resolveUserRole(user: User): Promise<void> {
  clearListeners();
  state.isAdmin = false;
  state.canClaimOwner = false;
  state.isRegisteredWorker = false;
  state.workerDoc = null;
  state.workers = [];
  state.admins = [];
  state.adminInvites = [];
  state.pendingOwnerEmails = [];
  state.transactions = [];
  state.secondHandPhones = [];
  state.shopLists = {};

  const emailLower = (user.email || '').trim().toLowerCase();
  const isBootstrapped = Boolean(user.emailVerified && emailLower === BOOTSTRAPPED_ADMIN_EMAIL);

  // Check if user already exists in /admins/{uid}
  let adminExists = false;
  try {
    const admSnap = await getDoc(doc(db, 'admins', user.uid));
    adminExists = admSnap.exists();
  } catch {
    adminExists = false;
  }

  // If bootstrapped owner hasn't created their admin doc yet, create it cleanly
  if (!adminExists && isBootstrapped) {
    try {
      await setDoc(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: emailLower,
        displayName: (user.displayName || 'Shop Owner').slice(0, 120),
        role: 'admin',
        claimSource: 'bootstrap',
        createdAt: serverTimestamp(),
      });
      adminExists = true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admins/${user.uid}`, false);
    }
  }

  // If user is pre-approved via Father's Gmail allowlist, auto-link them silently on sign-in!
  if (!adminExists && user.emailVerified && emailLower) {
    try {
      await setDoc(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: emailLower,
        displayName: (user.displayName || 'Shop Admin').slice(0, 120),
        role: 'admin',
        claimSource: 'preapproved',
        createdAt: serverTimestamp(),
      });
      adminExists = true;
    } catch {
      // Expected if user is not on the pre-approved list
    }
  }

  if (adminExists || isBootstrapped) {
    state.isAdmin = true;
    state.canClaimOwner = false;
    state.roleResolved = true;
    attachAdminListeners(user);
    emit();
    return;
  }

  // Check if a URL invite code was carried over from a WhatsApp setup link
  const pendingCode = state.pendingInviteCode || sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY) || '';
  if (pendingCode && user.emailVerified) {
    try {
      await redeemAdminInviteCode(pendingCode);
      return;
    } catch {
      // Leave code visible in UI so user can see error message and retry
    }
  }

  // Otherwise check if registered worker
  if (user.emailVerified && emailLower) {
    try {
      const wSnap = await getDocs(
        query(collection(db, 'workers'), where('email', '==', emailLower), limit(1))
      );
      if (!wSnap.empty) {
        const d = wSnap.docs[0];
        state.isRegisteredWorker = true;
        state.workerDoc = { id: d.id, ...(d.data() as Omit<WorkerRecord, 'id'>) };
        attachWorkerListeners(emailLower);
      }
    } catch {
      // Not a worker — leave as unlinked user so they can enter 1-time code if they are Father
    }
  }

  state.roleResolved = true;
  emit();
}

async function signInWithGoogle(emailHint?: string): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  const params: Record<string, string> = { prompt: 'select_account' };
  const cleanHint = typeof emailHint === 'string' ? emailHint.trim().toLowerCase() : '';
  if (cleanHint && cleanHint.includes('@')) {
    params.login_hint = cleanHint;
  }
  provider.setCustomParameters(params);
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

async function signOut(): Promise<void> {
  state.previewWorkerId = null;
  await fbSignOut(auth);
}

async function claimShopOwnership(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google account first.');
  }
  const emailLower = user.email.trim().toLowerCase();
  const isBootstrapped = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', user.uid), {
      uid: user.uid,
      email: emailLower,
      displayName: (user.displayName || 'Shop Owner').slice(0, 120),
      role: 'admin',
      claimSource: isBootstrapped ? 'bootstrap' : 'owner',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'settings', 'shop_config'), {
      ownerUid: user.uid,
      ownerEmail: emailLower,
      pendingOwnerEmails: [],
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await resolveUserRole(user);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'admins/claim');
  }
}

async function createAdminInviteCode(
  maxUses = 2,
  note = "Father's Gmail Admin Setup"
): Promise<{ code: string; url: string }> {
  const user = auth.currentUser;
  if (!user || !state.isAdmin) {
    throw new Error('Only Shop Admin can create a one-time setup code.');
  }
  const safeMax = Math.min(5, Math.max(1, Math.round(Number(maxUses) || 2)));
  const code = generateSetupCode();
  const invitePath = `adminInvites/${code}`;
  try {
    await setDoc(doc(db, 'adminInvites', code), {
      code,
      active: true,
      maxUses: safeMax,
      usedCount: 0,
      usedEmails: [],
      createdByUid: user.uid,
      note: String(note || '').slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, invitePath);
  }
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return { code, url: `${baseUrl}?admin_setup=${encodeURIComponent(code)}` };
}

async function redeemAdminInviteCode(rawCode: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) {
    throw new Error('Please sign in with Google first, then enter the one-time setup code.');
  }
  const code = String(rawCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{8,64}$/.test(code)) {
    throw new Error('Please enter a valid setup code (e.g., MC-XXXX-XXXX).');
  }

  const emailLower = user.email.trim().toLowerCase();
  const invRef = doc(db, 'adminInvites', code);
  const invSnap = await getDoc(invRef);
  if (!invSnap.exists()) {
    throw new Error('Setup code not found. Please check the code and try again.');
  }
  const inv = invSnap.data() as InviteRecord;
  if (!inv.active || Number(inv.usedCount) >= Number(inv.maxUses)) {
    throw new Error('This one-time setup code has already been used or expired.');
  }
  const existingEmails = Array.isArray(inv.usedEmails) ? inv.usedEmails : [];
  if (existingEmails.includes(emailLower)) {
    throw new Error('This Gmail account already used this setup code.');
  }

  const nextCount = Number(inv.usedCount || 0) + 1;
  const nextEmails = [...existingEmails, emailLower].slice(0, 5);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', user.uid), {
      uid: user.uid,
      email: emailLower,
      displayName: (user.displayName || 'Shop Admin').slice(0, 120),
      role: 'admin',
      claimSource: 'invite',
      inviteCode: code,
      createdAt: serverTimestamp(),
    });
    batch.update(invRef, {
      usedCount: nextCount,
      usedEmails: nextEmails,
      active: nextCount < Number(inv.maxUses),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    state.pendingInviteCode = '';
    await resolveUserRole(user);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminInvites/${code}`);
  }
}

async function revokeAdminInvite(code: string): Promise<void> {
  if (!state.isAdmin) throw new Error('Admin only');
  try {
    await deleteDoc(doc(db, 'adminInvites', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminInvites/${code}`);
  }
}

async function savePreapprovedAdminEmails(emails: string[]): Promise<string[]> {
  const user = auth.currentUser;
  if (!user || !state.isAdmin) throw new Error('Only Shop Admin can update allowed Gmail accounts.');

  const cleaned = Array.from(
    new Set(emails.map((e) => sanitizeEmail(e)).filter(Boolean))
  ).slice(0, 5);

  const cfgRef = doc(db, 'settings', 'shop_config');
  try {
    const snap = await getDoc(cfgRef);
    if (!snap.exists()) {
      await setDoc(cfgRef, {
        ownerUid: user.uid,
        ownerEmail: (user.email || '').toLowerCase(),
        pendingOwnerEmails: cleaned,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(cfgRef, {
        pendingOwnerEmails: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/shop_config');
  }
  return cleaned;
}

async function removeAdminMember(adminUid: string): Promise<void> {
  if (!state.isAdmin || adminUid === auth.currentUser?.uid) {
    throw new Error('You cannot remove your own currently signed-in admin account.');
  }
  try {
    await deleteDoc(doc(db, 'admins', adminUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${adminUid}`);
  }
}

async function addOrUpdateWorker(spec: {
  name: string;
  email: string;
  phone?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !state.isAdmin) throw new Error('Admin only');
  const emailLower = sanitizeEmail(spec.email);
  if (!emailLower) throw new Error('Valid worker Gmail required.');
  const cleanName = String(spec.name || '').trim().slice(0, 100);
  if (!cleanName) throw new Error('Worker name is required.');
  const workerId = sanitizeId(emailLower);
  const wRef = doc(db, 'workers', workerId);
  try {
    const snap = await getDoc(wRef);
    if (snap.exists()) {
      await updateDoc(wRef, {
        name: String(spec.name || '').trim().slice(0, 100),
        email: emailLower,
        phone: String(spec.phone || '').trim().slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(wRef, {
        id: workerId,
        name: String(spec.name || '').trim().slice(0, 100),
        email: emailLower,
        phone: String(spec.phone || '').trim().slice(0, 30),
        locked: false,
        lockReason: '',
        permissions: { ...DEFAULT_WORKER_PERMISSIONS },
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workers/${workerId}`);
  }
}

async function setWorkerLock(workerId: string, locked: boolean, lockReason = ''): Promise<void> {
  if (!state.isAdmin) throw new Error('Admin only');
  try {
    await updateDoc(doc(db, 'workers', workerId), {
      locked: Boolean(locked),
      lockReason: String(lockReason || '').slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workers/${workerId}`);
  }
}

async function updateWorkerPermissions(
  workerId: string,
  permissions: Partial<WorkerPermissions>
): Promise<void> {
  if (!state.isAdmin) throw new Error('Admin only');
  const cleanWorkerId = sanitizeId(String(workerId || ''));
  if (!cleanWorkerId) throw new Error('Invalid worker ID.');
  try {
    await updateDoc(doc(db, 'workers', cleanWorkerId), {
      permissions: sanitizePermissionsMap(permissions),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workers/${cleanWorkerId}`);
  }
}

async function deleteWorker(workerId: string): Promise<void> {
  if (!state.isAdmin) throw new Error('Admin only');
  try {
    await deleteDoc(doc(db, 'workers', workerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workers/${workerId}`);
  }
}

function setPreviewWorker(workerId: string | null): void {
  state.previewWorkerId = workerId;
  emit();
}

async function saveTransaction(tx: Record<string, unknown>): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to sync bills.');
  const txId = sanitizeId(String(tx.id || `tx_${Date.now()}`));
  const items = Array.isArray(tx.items)
    ? tx.items.slice(0, 50).map((raw) => {
        const it = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const qty = Math.min(100000, Math.max(1, Number(it.qty) || 1));
        const rate = Math.min(100000000, Math.max(0, Number(it.rate) || 0));
        const total = Math.min(100000000, Math.max(0, Number(it.total) || qty * rate));
        return {
          name: String(it.name || 'Item').trim().slice(0, 200),
          qty,
          rate,
          total,
        };
      })
    : [];
  const totalAmount = Math.min(100000000, Math.max(0, Number(tx.totalAmount) || 0));
  try {
    await setDoc(doc(db, 'transactions', txId), {
      id: txId,
      type: tx.type === 'sale' ? 'sale' : 'purchase',
      billNumber: String(tx.billNumber || txId).slice(0, 64),
      partyName: String(tx.partyName || 'Customer').trim().slice(0, 160) || 'Customer',
      partyPhone: String(tx.partyPhone || '').trim().slice(0, 30),
      items,
      totalAmount,
      paymentMethod: String(tx.paymentMethod || 'Cash').trim().slice(0, 40) || 'Cash',
      upiRef: String(tx.upiRef || '').trim().slice(0, 120),
      paymentAppSource: String(tx.paymentAppSource || 'Manual').trim().slice(0, 40) || 'Manual',
      notes: String(tx.notes || '').trim().slice(0, 500),
      txDate: String(
        tx.txDate ||
          `${String(new Date().getDate()).padStart(2, '0')}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${new Date().getFullYear()}`
      )
        .trim()
        .slice(0, 40),
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `transactions/${txId}`);
  }
  return txId;
}

async function markTransactionPaid(
  txId: string,
  paymentMethod: string,
  notes: string
): Promise<void> {
  if (!state.isAdmin) throw new Error('Only Admin can mark Udhar bills as paid.');
  const cleanId = sanitizeId(String(txId || ''));
  if (!cleanId) throw new Error('Invalid transaction ID.');
  try {
    await updateDoc(doc(db, 'transactions', cleanId), {
      paymentMethod: String(paymentMethod || 'Cash').slice(0, 40),
      notes: String(notes || '').slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${cleanId}`);
  }
}

async function updateTransactionDate(txId: string, txDate: string): Promise<void> {
  if (!state.isAdmin) throw new Error('Only Admin can update bill dates.');
  const cleanId = sanitizeId(String(txId || ''));
  const cleanDate = String(txDate || '').trim().slice(0, 40);
  if (!cleanId || !cleanDate) throw new Error('Invalid transaction ID or date.');
  try {
    await updateDoc(doc(db, 'transactions', cleanId), {
      txDate: cleanDate,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${cleanId}`);
  }
}

async function deleteTransaction(txId: string): Promise<void> {
  if (!state.isAdmin) throw new Error('Only Admin can delete transactions.');
  try {
    await deleteDoc(doc(db, 'transactions', txId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `transactions/${txId}`);
  }
}

const ALLOWED_SHOP_LIST_KEYS = new Set([
  'section_salers',
  'folder_boxes',
  'folder_overrides',
  'custom_folder_cards',
  'deleted_folder_cards',
  'custom_folder_qualities',
  'delhi_suppliers',
  'custom_cat_tree',
  'custom_cat_icons',
  'deleted_cats',
  'deleted_subs',
  'item_salers',
  'custom_salers',
  'replacement_list',
  'repairing_jobs',
]);

async function saveSecondHandPhone(item: Record<string, unknown>): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to sync 2nd hand phones.');
  const rawId = String(item.id || `sh_${Date.now()}`).trim();
  const phoneId = sanitizeId(rawId) || `sh_${Date.now()}`;
  const docRef = doc(db, 'secondHandPhones', phoneId);
  const price = Math.min(100000000, Math.max(0, Number(item.price) || 0));
  const sellPrice = Math.min(100000000, Math.max(0, Number(item.sellPrice) || 0));
  const imei = String(item.imei || '').replace(/\D/g, '').slice(0, 25);
  const rawImei2 = String(item.imei2 || '').replace(/\D/g, '').slice(0, 20);
  const sharedFields = {
    status: item.status === 'SOLD' ? 'SOLD' : 'IN_STOCK',
    date: String(item.date || '').trim().slice(0, 20),
    soldDate: String(item.soldDate || '').trim().slice(0, 20),
    sellerName: String(item.sellerName || '').trim().slice(0, 120),
    sellerMobile: String(item.sellerMobile || '').trim().slice(0, 20),
    sellerGovtIdNo: String(item.sellerGovtIdNo || '').trim().slice(0, 80),
    mobileName: (String(item.mobileName || 'Phone').trim().slice(0, 160)) || 'Phone',
    imei,
    imei2: rawImei2 && rawImei2 !== imei ? rawImei2 : '',
    price,
    buyerName: String(item.buyerName || '').trim().slice(0, 120),
    buyerMobile: String(item.buyerMobile || '').trim().slice(0, 20),
    buyerGovtIdNo: String(item.buyerGovtIdNo || '').trim().slice(0, 80),
    sellPrice,
    updatedByEmail: String(user.email || '').trim().toLowerCase().slice(0, 200),
    updatedAt: serverTimestamp(),
  };
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, sharedFields);
    } else {
      await setDoc(docRef, {
        id: phoneId,
        ...sharedFields,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `secondHandPhones/${phoneId}`);
  }
  return phoneId;
}

async function deleteSecondHandPhone(phoneId: string): Promise<void> {
  if (!state.isAdmin) throw new Error('Only Admin can delete 2nd hand phone records.');
  const cleanId = sanitizeId(String(phoneId || ''));
  if (!cleanId) throw new Error('Invalid phone ID.');
  try {
    await deleteDoc(doc(db, 'secondHandPhones', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `secondHandPhones/${cleanId}`);
  }
}

async function saveShopList(
  listKey: string,
  payload: { mapData?: Record<string, unknown>; listData?: unknown[] }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  if (!ALLOWED_SHOP_LIST_KEYS.has(listKey)) {
    throw new Error('Invalid shop list key.');
  }
  const docBody: Record<string, unknown> = {
    key: listKey,
    updatedByUid: user.uid,
    updatedAt: serverTimestamp(),
  };
  if (payload.mapData && typeof payload.mapData === 'object' && !Array.isArray(payload.mapData)) {
    const entries = Object.entries(payload.mapData);
    if (entries.length > 2000) {
      throw new Error('Too many entries to sync in one list (max 2,000).');
    }
    docBody.mapData = Object.fromEntries(entries);
  }
  if (Array.isArray(payload.listData)) {
    if (payload.listData.length > 1500) {
      throw new Error('Too many items to sync in one list (max 1,500).');
    }
    docBody.listData = payload.listData;
  }
  try {
    await setDoc(doc(db, 'shopLists', listKey), docBody);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `shopLists/${listKey}`, false);
  }
}

const bridge = {
  DEFAULT_WORKER_PERMISSIONS,
  getState: () => ({ ...state }),
  subscribe: (cb: (s: BridgeState) => void) => {
    listeners.add(cb);
    if (state.authReady) cb({ ...state });
    return () => listeners.delete(cb);
  },
  signInWithGoogle,
  signOut,
  claimShopOwnership,
  createAdminInviteCode,
  redeemAdminInviteCode,
  revokeAdminInvite,
  savePreapprovedAdminEmails,
  removeAdminMember,
  addOrUpdateWorker,
  setWorkerLock,
  updateWorkerPermissions,
  deleteWorker,
  setPreviewWorker,
  saveTransaction,
  markTransactionPaid,
  updateTransactionDate,
  deleteTransaction,
  saveSecondHandPhone,
  deleteSecondHandPhone,
  saveShopList,
};

declare global {
  interface Window {
    mcFirebase?: typeof bridge;
  }
}

window.mcFirebase = bridge;

void testConnection();

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  state.authReady = true;
  if (!user) {
    clearListeners();
    state.roleResolved = true;
    state.isAdmin = false;
    state.canClaimOwner = false;
    state.isRegisteredWorker = false;
    state.workerDoc = null;
    state.workers = [];
    state.admins = [];
    state.adminInvites = [];
    state.pendingOwnerEmails = [];
    state.transactions = [];
    state.secondHandPhones = [];
    state.shopLists = {};
    emit();
    return;
  }
  state.roleResolved = false;
  emit();
  await resolveUserRole(user);
});
