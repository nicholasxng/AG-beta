import { describe, it, expect, beforeEach } from 'vitest';
import { mockAdminDb, mockAdminAuth, clearMockStore } from './firestore-mock';

// Tests: Coverage for firestore-mock.ts mock database functionality
describe('firestore-mock', () => {
  beforeEach(() => {
    clearMockStore();
  });

  describe('MockDocumentReference', () => {
    it('should set, update, get, and delete data', async () => {
      const docRef = mockAdminDb.collection('users').doc('user1');

      // set
      await docRef.set({ name: 'Alice', age: 30 });
      let snap = await docRef.get();
      expect(snap.exists).toBe(true);
      expect(snap.id).toBe('user1');
      expect(snap.data()).toEqual({ name: 'Alice', age: 30, exists: true });

      // update
      await docRef.update({ age: 31 });
      snap = await docRef.get();
      expect(snap.data()).toEqual({ name: 'Alice', age: 31, exists: true });

      // delete
      await docRef.delete();
      snap = await docRef.get();
      expect(snap.exists).toBe(false);
      expect(snap.data()).toEqual({});
    });

    it('should support subcollections', async () => {
      const colRef = mockAdminDb.collection('users').doc('user1').collection('posts');
      expect(colRef).toBeDefined();
      expect(colRef.path).toBe('users/user1/posts');
    });
  });

  describe('MockCollectionReference', () => {
    it('should generate an auto-id if doc() is called without id', () => {
      const colRef = mockAdminDb.collection('posts');
      const docRef = colRef.doc();
      expect(docRef.id).toMatch(/^auto-id-\d+$/);
    });

    it('should add data with an auto-id', async () => {
      const colRef = mockAdminDb.collection('items');
      const docRef = await colRef.add({ title: 'Item 1' });

      const snap = await docRef.get();
      expect(snap.exists).toBe(true);
      expect(snap.data().title).toBe('Item 1');
    });

    it('should query with where, orderBy, and limit, and return get()', async () => {
      const colRef = mockAdminDb.collection('products');
      await colRef.doc('p1').set({ category: 'electronics', price: 100 });
      await colRef.doc('p2').set({ category: 'books', price: 20 });
      await colRef.doc('p3').set({ category: 'electronics', price: 300 });

      // Note: orderBy and limit return the collection itself in the mock
      const queryRef = colRef.where('category', '==', 'electronics').orderBy('price', 'desc').limit(10);
      const snap = await queryRef.get();

      expect(snap.empty).toBe(false);
      expect(snap.docs.length).toBe(2);
      expect(snap.docs[0].data().category).toBe('electronics');
      expect(snap.docs[1].data().category).toBe('electronics');

      const noMatch = await colRef.where('category', '==', 'cars').get();
      expect(noMatch.empty).toBe(true);
      expect(noMatch.docs.length).toBe(0);

      const ignoreOp = await colRef.where('category', '>', 'books').get();
      // 'op' not equal to '==' currently just returns true for everything
      expect(ignoreOp.docs.length).toBe(3);
    });
  });

  describe('mockAdminDb', () => {
    it('should support global document access with absolute path', async () => {
      const docRef = mockAdminDb.doc('users/user1');
      await docRef.set({ name: 'Bob' });
      const snap = await docRef.get();
      expect(snap.data().name).toBe('Bob');
    });

    it('should handle transactions', async () => {
      await mockAdminDb.doc('users/txUser').set({ count: 1 });

      await mockAdminDb.runTransaction(async (t: any) => {
        const docRef = mockAdminDb.doc('users/txUser');
        const snap = await t.get(docRef);
        t.set(docRef, { count: snap.data().count + 1 });
      });

      const updatedSnap = await mockAdminDb.doc('users/txUser').get();
      expect(updatedSnap.data().count).toBe(2);

      // Delete in tx
      await mockAdminDb.runTransaction(async (t: any) => {
        const docRef = mockAdminDb.doc('users/txUser');
        t.delete(docRef);
      });
      const delSnap = await mockAdminDb.doc('users/txUser').get();
      expect(delSnap.exists).toBe(false);
    });

    it('should handle batches', async () => {
      const batch = mockAdminDb.batch();
      const docRef1 = mockAdminDb.doc('users/b1');
      const docRef2 = mockAdminDb.doc('users/b2');

      await docRef2.set({ old: true });

      batch.set(docRef1, { new: true });
      batch.delete(docRef2);
      await batch.commit();

      const snap1 = await docRef1.get();
      const snap2 = await docRef2.get();

      expect(snap1.data().new).toBe(true);
      expect(snap2.exists).toBe(false);
    });
  });

  describe('mockAdminAuth', () => {
    it('should verify valid token', async () => {
      const res = await mockAdminAuth.verifyIdToken('valid-mock-token');
      expect(res.uid).toBe('mock-user');
    });

    it('should throw on invalid token', async () => {
      await expect(mockAdminAuth.verifyIdToken('invalid')).rejects.toThrow('Invalid token');
    });
  });
});
