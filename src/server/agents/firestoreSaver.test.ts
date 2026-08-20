import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FirestoreSaver } from './firestoreSaver';
import { adminDb } from '../api/lib/firestore-admin';

vi.mock('../api/lib/firestore-admin', () => {
  const setMock = vi.fn().mockResolvedValue(undefined);
  const deleteMock = vi.fn().mockResolvedValue(undefined);
  const getMock = vi.fn();
  const docMock = vi.fn().mockReturnValue({
    set: setMock,
    get: getMock,
    delete: deleteMock,
    collection: vi.fn().mockReturnValue({
      doc: vi.fn().mockReturnValue({
        set: setMock,
        get: getMock,
      }),
      get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
    }),
  });

  return {
    adminDb: {
      collection: vi.fn().mockReturnValue({
        doc: docMock,
      }),
      recursiveDelete: vi.fn().mockResolvedValue(undefined),
      batch: vi.fn().mockReturnValue({
        delete: vi.fn(),
        commit: vi.fn().mockResolvedValue(undefined),
      }),
    },
  };
});

describe('FirestoreSaver', () => {
  let saver: FirestoreSaver;

  beforeEach(() => {
    vi.clearAllMocks();
    saver = new FirestoreSaver();
  });

  it('puts and gets a checkpoint tuple', async () => {
    const config = { configurable: { thread_id: 'thread-test-1' } };
    const checkpoint: any = {
      v: 1,
      id: 'chk-1',
      ts: '2026-08-20T00:00:00Z',
      channel_values: { message: 'hello' },
      channel_versions: { message: 1 },
      versions_seen: {},
      pending_sends: [],
    };
    const metadata: any = { source: 'input', step: 1 };

    await saver.put(config, checkpoint, metadata);
    expect(adminDb.collection).toHaveBeenCalledWith('checkpoints');

    const serialized = JSON.stringify(checkpoint);
    const serializedMeta = JSON.stringify(metadata);

    // Mock get response
    const docMock = vi.mocked(adminDb.collection('checkpoints').doc);
    const getMock = docMock().get;
    vi.mocked(getMock).mockResolvedValueOnce({
      exists: true,
      data: () => ({
        checkpointData: serialized,
        metadataData: serializedMeta,
      }),
    } as any);

    const tuple = await saver.getTuple(config);
    expect(tuple).toBeDefined();
    expect(tuple?.checkpoint.id).toBe('chk-1');
  });

  it('serializes and puts pending writes to writes subcollection', async () => {
    const config = { configurable: { thread_id: 'thread-test-1', checkpoint_id: 'chk-1' } };
    const writes: [string, any][] = [
      ['messages', { content: 'test message', role: 'user' }],
      ['profile', { status: 'COMPLETE' }],
    ];

    await saver.putWrites(config, writes, 'task-123', 'task/path/1');

    expect(adminDb.collection).toHaveBeenCalledWith('checkpoints');
    const docMock = vi.mocked(adminDb.collection('checkpoints').doc);
    const subColMock = docMock().collection;
    expect(subColMock).toHaveBeenCalledWith('writes');
  });

  it('deletes thread idempotently', async () => {
    await saver.deleteThread('thread-test-1');
    expect(adminDb.recursiveDelete).toHaveBeenCalled();
  });
});
