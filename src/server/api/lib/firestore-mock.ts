import { FieldValue } from 'firebase-admin/firestore';

class MockDocumentReference {
  id: string;
  parentPath: string;
  data: any = {};
  constructor(id: string, parentPath = '') {
    this.id = id;
    this.parentPath = parentPath;
  }
  async get() {
    return {
      exists: !!this.data.exists,
      data: () => { const { exists, ...rest } = this.data; return rest; },
      id: this.id,
    };
  }
  async set(data: any) {
    const updated = { ...this.data, ...data, exists: true };
    for (const [k, v] of Object.entries(data)) {
      if (
        v === FieldValue.delete() ||
        (v && ((v as any).constructor?.name === 'DeleteTransform' || (v as any)._methodName === 'FieldValue.delete'))
      ) {
        delete updated[k];
      }
    }
    this.data = updated;
  }
  async update(data: any) {
    const updated = { ...this.data, ...data, exists: true };
    for (const [k, v] of Object.entries(data)) {
      if (
        v === FieldValue.delete() ||
        (v && ((v as any).constructor?.name === 'DeleteTransform' || (v as any)._methodName === 'FieldValue.delete'))
      ) {
        delete updated[k];
      }
    }
    this.data = updated;
  }
  async delete() {
    this.data = {};
  }
  collection(path: string) {
    const fullPath = this.parentPath ? `${this.parentPath}/${this.id}/${path}` : `${this.id}/${path}`;
    if (!globalStore[fullPath]) {
      globalStore[fullPath] = new MockCollectionReference(fullPath);
    }
    return globalStore[fullPath];
  }
}

class MockCollectionReference {
  path: string;
  docs: Map<string, MockDocumentReference> = new Map();
  filters: Array<{ field: string; op: string; val: any }> = [];

  constructor(path: string, filters: Array<{ field: string; op: string; val: any }> = []) {
    this.path = path;
    this.filters = filters;
  }

  doc(id?: string) {
    const docId = id || `auto-id-${Date.now()}`;
    if (!this.docs.has(docId)) {
      this.docs.set(docId, new MockDocumentReference(docId, this.path));
    }
    return this.docs.get(docId)!;
  }

  async add(data: any) {
    const d = this.doc();
    await d.set(data);
    return d;
  }

  where(field: string, op: string, val: any) {
    const nextQuery = new MockCollectionReference(this.path, [...this.filters, { field, op, val }]);
    nextQuery.docs = this.docs;
    return nextQuery;
  }
  orderBy() {
    return this;
  }
  limit() {
    return this;
  }

  async get() {
    let filteredDocs = Array.from(this.docs.values()).filter((d) => !!d.data?.exists);
    for (const f of this.filters) {
      filteredDocs = filteredDocs.filter((d) => {
        if (f.op === '==') {
          return d.data?.[f.field] === f.val;
        }
        return true;
      });
    }
    return {
      empty: filteredDocs.length === 0,
      docs: filteredDocs.map((d) => ({
        id: d.id,
        ref: d,
        data: () => d.data,
      })),
    };
  }
}

const globalStore: Record<string, MockCollectionReference> = {};

export const mockAdminDb = {
  collection: (path: string) => {
    if (!globalStore[path]) {
      globalStore[path] = new MockCollectionReference(path);
    }
    return globalStore[path];
  },
  doc: (path: string) => {
    const parts = path.split('/');
    const docId = parts.pop()!;
    const colPath = parts.join('/');
    return mockAdminDb.collection(colPath).doc(docId);
  },
  runTransaction: async (callback: any) => {
    return callback({
      get: async (docRef: any) => docRef.get(),
      set: (docRef: any, data: any) => docRef.set(data),
      delete: (docRef: any) => docRef.delete(),
    });
  },
  batch: () => ({
    set: (docRef: any, data: any) => docRef.set(data),
    delete: (docRef: any) => docRef.delete(),
    commit: async () => {},
  }),
} as any;

export const mockAdminAuth = {
  verifyIdToken: async (token: string) => {
    if (token === 'valid-mock-token') {
      return { uid: 'mock-user' };
    }
    throw new Error('Invalid token');
  },
} as any;

export function clearMockStore(): void {
  for (const key of Object.keys(globalStore)) {
    delete globalStore[key];
  }
}
