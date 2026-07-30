import { describe, it, expect, vi, beforeEach } from 'vitest';
import { saveChatMessage, getChatHistory, FirestoreSaver } from './firestore';

// Mock firebase/firestore
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((db, ...pathSegments) => ({ path: pathSegments.join('/') })),
  addDoc: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn((col) => col),
  orderBy: vi.fn(),
  limit: vi.fn(),
  serverTimestamp: vi.fn(() => 'MOCK_TIMESTAMP'),
}));

vi.mock('./auth', () => ({
  db: {},
}));

import { addDoc, getDocs } from 'firebase/firestore';

describe('firestore chat helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('saveChatMessage', () => {
    it('should add message to users/{userId}/messages collection with serverTimestamp', async () => {
      vi.mocked(addDoc).mockResolvedValueOnce({ id: 'msg-123' } as any);

      await saveChatMessage('user-456', { text: 'Hello Atlas', sender: 'user' });

      expect(addDoc).toHaveBeenCalledTimes(1);
      expect(addDoc).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'user_profiles/user-456/messages' }),
        {
          text: 'Hello Atlas',
          sender: 'user',
          timestamp: 'MOCK_TIMESTAMP',
        }
      );
    });

    it('should throw error if threadId is empty', async () => {
      await expect(saveChatMessage('', { text: 'Hi', sender: 'user' })).rejects.toThrow('threadId is required');
    });
  });

  describe('getChatHistory', () => {
    it('should query user_profiles/{userId}/messages and return sorted messages', async () => {
      const mockDocs = [
        { id: '1', data: () => ({ text: 'Hi', sender: 'user', timestamp: { seconds: 100 } }) },
        { id: '2', data: () => ({ text: 'Hello!', sender: 'coach', timestamp: { seconds: 101 } }) },
      ];
      vi.mocked(getDocs).mockResolvedValueOnce({ docs: mockDocs } as any);

      const history = await getChatHistory('user-456');

      expect(getDocs).toHaveBeenCalledTimes(1);
      expect(history).toEqual([
        { id: '1', text: 'Hi', sender: 'user', timestamp: { seconds: 100 } },
        { id: '2', text: 'Hello!', sender: 'coach', timestamp: { seconds: 101 } },
      ]);
    });

    it('should return empty array if userId is missing', async () => {
      const history = await getChatHistory('');
      expect(history).toEqual([]);
    });
  });
  describe('FirestoreSaver', () => {
    it('should be instantiable', () => {
      const saver = new FirestoreSaver();
      expect(saver).toBeDefined();
    });
  });
});
