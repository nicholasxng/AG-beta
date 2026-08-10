import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';
import { adminDb } from './lib/firestore-admin.js';
import { MemoryService } from './memoryService.js';
import { sessionEventEmitter, setupEventListeners } from './events.js';
import logger from '../lib/logger.js';

vi.mock('./lib/firestore-admin.js', () => ({
  adminDb: {
    runTransaction: vi.fn(),
    collection: vi.fn(),
  },
}));

vi.mock('./memoryService.js', () => ({
  MemoryService: {
    add: vi.fn(),
  },
}));

vi.mock('../lib/logger.js', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe('events', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should process session_ended and add to memory if not extracted', async () => {
    // We will emit 'session_ended' and verify that it processes idempotency

    const mockTransaction = {
      get: vi.fn(),
      set: vi.fn(),
    };

    // Simulate document does not exist
    mockTransaction.get.mockResolvedValueOnce({ exists: false });

    vi.mocked(adminDb.runTransaction).mockImplementationOnce(async (callback: any) => {
      return callback(mockTransaction as any);
    });

    const docRef = { id: 'msg-123' };
    const innerCollectionRef = { doc: vi.fn().mockReturnValue(docRef) };
    const userDocRef = { collection: vi.fn().mockReturnValue(innerCollectionRef) };
    const collectionRef = { doc: vi.fn().mockReturnValue(userDocRef) };
    vi.mocked(adminDb.collection).mockReturnValue(collectionRef as any);

    vi.mocked(MemoryService.add).mockResolvedValueOnce(undefined);

    // Setup listeners if not already
    setupEventListeners();

    const payload = {
      userId: 'user-123',
      messageId: 'msg-123',
      text: 'I love programming in TS',
    };

    // Emit and wait for processing since listeners are synchronous triggers to async functions
    sessionEventEmitter.emit('session_ended', payload);

    // Wait for async listener to finish
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(adminDb.collection).toHaveBeenCalledWith('user_profiles');
    expect(collectionRef.doc).toHaveBeenCalledWith('user-123');

    // Verify memory was added
    expect(MemoryService.add).toHaveBeenCalledWith('user-123', 'I love programming in TS', 'user');

    // Verify transaction set the flag
    expect(mockTransaction.set).toHaveBeenCalledWith(docRef, { extractedAt: expect.any(String) });
  });

  it('should block duplicate extractions due to idempotency guard', async () => {
    const mockTransaction = {
      get: vi.fn(),
      set: vi.fn(),
    };

    // Simulate document DOES exist
    mockTransaction.get.mockResolvedValueOnce({ exists: true });

    vi.mocked(adminDb.runTransaction).mockImplementationOnce(async (callback: any) => {
      return callback(mockTransaction as any);
    });

    const docRef = { id: 'msg-456' };
    const innerCollectionRef = { doc: vi.fn().mockReturnValue(docRef) };
    const userDocRef = { collection: vi.fn().mockReturnValue(innerCollectionRef) };
    const collectionRef = { doc: vi.fn().mockReturnValue(userDocRef) };
    vi.mocked(adminDb.collection).mockReturnValue(collectionRef as any);

    setupEventListeners();

    sessionEventEmitter.emit('session_ended', {
      userId: 'user-123',
      messageId: 'msg-456',
      text: 'Duplicate message',
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(MemoryService.add).not.toHaveBeenCalled();
    expect(mockTransaction.set).not.toHaveBeenCalled();
  });

  it('should survive unhandled promise rejections from Mem0', async () => {
    const mockTransaction = {
      get: vi.fn(),
      set: vi.fn(),
    };

    mockTransaction.get.mockResolvedValueOnce({ exists: false });

    vi.mocked(adminDb.runTransaction).mockImplementationOnce(async (callback: any) => {
      return callback(mockTransaction as any);
    });

    const docRef = { id: 'msg-fail' };
    const innerCollectionRef = { doc: vi.fn().mockReturnValue(docRef) };
    const userDocRef = { collection: vi.fn().mockReturnValue(innerCollectionRef) };
    const collectionRef = { doc: vi.fn().mockReturnValue(userDocRef) };
    vi.mocked(adminDb.collection).mockReturnValue(collectionRef as any);

    // Simulate Mem0 rejecting
    vi.mocked(MemoryService.add).mockRejectedValueOnce(new Error('Mem0 API Down'));

    setupEventListeners();

    // Node should not crash because listener wraps in try/catch
    sessionEventEmitter.emit('session_ended', {
      userId: 'user-123',
      messageId: 'msg-fail',
      text: 'Fail message',
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('[Events] Error during background extraction'),
      expect.any(Error),
    );
  });

  // Tests: Invalid payload error handling
  it('should abort and log error if payload is missing userId, messageId, or text', async () => {
    setupEventListeners();

    sessionEventEmitter.emit('session_ended', {
      userId: 'user-123',
      messageId: '',
      text: 'Missing messageId',
    });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(logger.error).toHaveBeenCalledWith(
      '[Events] Invalid session_ended payload',
      expect.objectContaining({
        userId: 'user-123',
        messageId: '',
      }),
    );
    expect(adminDb.runTransaction).not.toHaveBeenCalled();
    expect(MemoryService.add).not.toHaveBeenCalled();
  });
});
