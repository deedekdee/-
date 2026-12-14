import { LibraryDatabase } from '../types/library';

const DB_NAME = 'school_library_idb';
const DB_VERSION = 1;
const STORE_NAME = 'library_store';
const RECORD_KEY = 'main_database';
const LEGACY_LOCAL_KEY = 'school_library_db_v1';

interface PortableWindow extends Window {
  __BUNYAWAT_INITIAL_BACKUP__?: LibraryDatabase;
}

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readLocalStorageBackup(): LibraryDatabase | null {
  try {
    const raw = localStorage.getItem(LEGACY_LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LibraryDatabase;
    if (parsed && Array.isArray(parsed.books)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalStorageBackup(data: LibraryDatabase): void {
  try {
    localStorage.setItem(LEGACY_LOCAL_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / restricted file:// context errors
  }
}

function readEmbeddedPortableBackup(): LibraryDatabase | null {
  try {
    if (typeof window === 'undefined') return null;
    const embedded = (window as PortableWindow).__BUNYAWAT_INITIAL_BACKUP__;
    if (embedded && Array.isArray(embedded.books)) {
      return embedded;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadDatabaseFromIDB(): Promise<LibraryDatabase | null> {
  let idbResult: LibraryDatabase | null = null;
  try {
    const idb = await openIDB();
    idbResult = await new Promise<LibraryDatabase | null>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(RECORD_KEY);
      getReq.onsuccess = () => resolve((getReq.result as LibraryDatabase) ?? null);
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {
    idbResult = null;
  }

  if (idbResult && Array.isArray(idbResult.books)) {
    return idbResult;
  }

  // Fallback 1: check localStorage (critical when running from file:// or restricted browser)
  const localData = readLocalStorageBackup();
  if (localData) {
    await saveDatabaseToIDB(localData);
    return localData;
  }

  // Fallback 2: check embedded portable snapshot baked into offline/USB HTML
  const embeddedBackup = readEmbeddedPortableBackup();
  if (embeddedBackup) {
    await saveDatabaseToIDB(embeddedBackup);
    return embeddedBackup;
  }

  return null;
}

export async function saveDatabaseToIDB(data: LibraryDatabase): Promise<void> {
  let savedToIdb = false;
  try {
    const idb = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const putReq = store.put(data, RECORD_KEY);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    });
    savedToIdb = true;
  } catch {
    savedToIdb = false;
  }

  // Keep localStorage synced when IndexedDB failed or on file:// protocol
  if (!savedToIdb || (typeof window !== 'undefined' && window.location.protocol === 'file:')) {
    writeLocalStorageBackup(data);
  }
}
