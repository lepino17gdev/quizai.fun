
import { UserProfile, Course, ApiKey } from '../types';
/* Firestore / Firebase Auth disabled (local-first mode)
import { 
  db, 
  auth,
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  collection, 
  query, 
  where, 
  deleteDoc, 
  updateDoc, 
  increment, 
  orderBy, 
  limit,
  serverTimestamp 
} from './firebase';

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
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
*/

const STORAGE_KEYS = {
  QUIZZES: 'quiz_ai_courses',
  LEGACY_QUIZZES: 'quizzes',
  API_KEYS: 'quiz_ai_api_keys',
  USERS: 'quiz_ai_users',
};

function readLocalArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getUnifiedLocalQuizzes(): Course[] {
  const primary = readLocalArray<Course>(STORAGE_KEYS.QUIZZES);
  const legacy = readLocalArray<Course>(STORAGE_KEYS.LEGACY_QUIZZES);
  if (legacy.length === 0) return primary;

  const byId = new Map<string, Course>();
  for (const q of legacy) {
    if (q && q.id) byId.set(q.id, q);
  }
  for (const q of primary) {
    if (q && q.id) byId.set(q.id, q);
  }
  const merged = Array.from(byId.values());
  localStorage.setItem(STORAGE_KEYS.QUIZZES, JSON.stringify(merged));
  return merged;
}

class DatabaseService {
  // --- User Operations (local-only) ---
  
  async saveUser(user: UserProfile): Promise<void> {
    const users = readLocalArray<UserProfile>(STORAGE_KEYS.USERS);
    const idx = users.findIndex(u => u.id === user.id);
    if (idx >= 0) {
      users[idx] = { ...users[idx], ...user };
    } else {
      users.push(user);
    }
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }

  async getUserById(id: string): Promise<UserProfile | null> {
    const users = readLocalArray<UserProfile>(STORAGE_KEYS.USERS);
    return users.find(u => u.id === id) || null;
  }

  // --- Quiz Operations (localStorage) ---

  async saveQuiz(quiz: Course): Promise<void> {
    const local = getUnifiedLocalQuizzes();
    const index = local.findIndex((q) => q.id === quiz.id);
    const normalizedQuiz: Course = {
      ...quiz,
      userId: quiz.userId || 'local_guest',
    };
    if (index >= 0) {
      local[index] = normalizedQuiz;
    } else {
      local.push(normalizedQuiz);
    }
    localStorage.setItem(STORAGE_KEYS.QUIZZES, JSON.stringify(local));
  }

  async getQuizzesByUserId(userId: string): Promise<Course[]> {
    const local = getUnifiedLocalQuizzes();
    if (!userId || userId === 'local_guest') {
      return local;
    }
    return local.filter(q => !q.userId || q.userId === userId || q.userId === 'local_guest');
  }

  async deleteQuiz(_userId: string, quizId: string): Promise<void> {
    const local = getUnifiedLocalQuizzes();
    const filtered = local.filter((q) => q.id !== quizId);
    localStorage.setItem(STORAGE_KEYS.QUIZZES, JSON.stringify(filtered));
    // Also clean legacy key if present so deleted quiz doesn't resurrect
    const legacy = readLocalArray<Course>(STORAGE_KEYS.LEGACY_QUIZZES);
    if (legacy.length > 0) {
      localStorage.setItem(
        STORAGE_KEYS.LEGACY_QUIZZES,
        JSON.stringify(legacy.filter((q) => q.id !== quizId))
      );
    }
  }

  async getQuizById(_userId: string, quizId: string): Promise<Course | null> {
    const local = getUnifiedLocalQuizzes();
    return local.find((q) => q.id === quizId) || null;
  }

  // --- API Key Operations (localStorage) ---

  async saveApiKey(apiKey: ApiKey): Promise<void> {
    const keys = readLocalArray<ApiKey>(STORAGE_KEYS.API_KEYS);
    const idx = keys.findIndex(k => k.id === apiKey.id);
    const normalized: ApiKey = { ...apiKey, userId: apiKey.userId || 'local_guest' };
    if (idx >= 0) {
      keys[idx] = normalized;
    } else {
      keys.push(normalized);
    }
    localStorage.setItem(STORAGE_KEYS.API_KEYS, JSON.stringify(keys));
  }

  async getApiKeysByUserId(userId: string): Promise<ApiKey[]> {
    const keys = readLocalArray<ApiKey>(STORAGE_KEYS.API_KEYS);
    if (!userId || userId === 'local_guest') {
      return keys;
    }
    return keys.filter(k => !k.userId || k.userId === userId || k.userId === 'local_guest');
  }

  async deleteApiKey(_userId: string, keyId: string): Promise<void> {
    const keys = readLocalArray<ApiKey>(STORAGE_KEYS.API_KEYS);
    const filtered = keys.filter(k => k.id !== keyId);
    localStorage.setItem(STORAGE_KEYS.API_KEYS, JSON.stringify(filtered));
  }

  // --- Public Quiz Logic (disabled) ---

  async getPublicQuizzes(): Promise<any[]> {
    return [];
  }

  async recordPlay(_quizId: string) {
    // Disabled while public/Firestore features are hidden
  }

  async updateLeaderboard(_quizId: string, _entry: { userId: string, userName: string, score: number, timeTaken: number }) {
    // Disabled while public/Firestore features are hidden
  }
}

export const dbService = new DatabaseService();
