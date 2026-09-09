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
    expect(tuple?.pendingWrites).toEqual([]);
  });

  it('retrieves and deserializes pendingWrites matching checkpoint.id in idx order', async () => {
    const config = { configurable: { thread_id: 'thread-test-pending' } };
    const checkpoint: any = {
      v: 1,
      id: 'chk-target-1',
      ts: '2026-08-20T00:00:00Z',
      channel_values: {},
      channel_versions: {},
      versions_seen: {},
      pending_sends: [],
    };
    const metadata: any = { source: 'loop', step: 2 };

    const docMock = vi.mocked(adminDb.collection('checkpoints').doc);
    const getMock = docMock().get;
    vi.mocked(getMock).mockResolvedValueOnce({
      exists: true,
      data: () => ({
        checkpointData: JSON.stringify(checkpoint),
        metadataData: JSON.stringify(metadata),
      }),
    } as any);

    // Mock writes subcollection: one doc matching chk-target-1 (with out-of-order idx), one doc matching another checkpoint
    const subColMock = docMock().collection;
    vi.mocked(subColMock('writes').get).mockResolvedValueOnce({
      empty: false,
      docs: [
        {
          data: () => ({
            taskId: 'task-other',
            checkpoint_id: 'chk-other-999',
            writes: [{ channel: 'ignored', value: JSON.stringify('should not be included'), idx: 0 }],
          }),
        },
        {
          data: () => ({
            taskId: 'task-match',
            checkpoint_id: 'chk-target-1',
            writes: [
              { channel: 'messages', value: JSON.stringify({ content: 'second message' }), idx: 1 },
              { channel: 'messages', value: JSON.stringify({ content: 'first message' }), idx: 0 },
            ],
          }),
        },
      ],
    } as any);

    const tuple = await saver.getTuple(config);
    expect(tuple).toBeDefined();
    expect(tuple?.pendingWrites).toHaveLength(2);
    // idx ordering must be preserved: idx 0 then idx 1
    expect(tuple?.pendingWrites?.[0]).toEqual(['task-match', 'messages', { content: 'first message' }]);
    expect(tuple?.pendingWrites?.[1]).toEqual(['task-match', 'messages', { content: 'second message' }]);
  });

  it('serializes and puts pending writes to writes subcollection with collision-free key', async () => {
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
    const writeDocMock = subColMock('writes').doc;
    expect(writeDocMock).toHaveBeenCalled();
    const docKey = writeDocMock.mock.calls[0][0];
    expect(docKey).toContain('task-123_chk-1_');
  });

  it('purges only parent-scoped writes when put commits a new checkpoint', async () => {
    const config = { configurable: { thread_id: 'thread-test-purge', checkpoint_id: 'chk-parent-1' } };
    const checkpoint: any = { id: 'chk-new-2' };
    const metadata: any = { source: 'loop', step: 3 };

    const docMock = vi.mocked(adminDb.collection('checkpoints').doc);
    const subColMock = docMock().collection;
    const batchMock = vi.mocked(adminDb.batch());

    const parentWriteDocRef = { id: 'parent-write-doc' };
    const inFlightWriteDocRef = { id: 'inflight-write-doc' };

    vi.mocked(subColMock('writes').get).mockResolvedValueOnce({
      empty: false,
      docs: [
        {
          ref: parentWriteDocRef,
          data: () => ({ checkpoint_id: 'chk-parent-1', taskId: 't1' }),
        },
        {
          ref: inFlightWriteDocRef,
          data: () => ({ checkpoint_id: 'chk-new-2', taskId: 't2' }),
        },
      ],
    } as any);

    await saver.put(config, checkpoint, metadata);

    // Only the parent write doc must be purged; in-flight write doc must survive
    expect(batchMock.delete).toHaveBeenCalledWith(parentWriteDocRef);
    expect(batchMock.delete).not.toHaveBeenCalledWith(inFlightWriteDocRef);
    expect(batchMock.commit).toHaveBeenCalled();
  });

  it('deletes thread idempotently', async () => {
    await saver.deleteThread('thread-test-1');
    expect(adminDb.recursiveDelete).toHaveBeenCalled();
  });

  // Tests: deleteThread fallback logic when recursiveDelete is not available
  it('deletes thread using batch delete fallback', async () => {
    // Save the original mock
    const originalRecursiveDelete = adminDb.recursiveDelete;
    // @ts-ignore: Intentionally making it undefined to test fallback branch
    adminDb.recursiveDelete = undefined;

    const docMock = vi.mocked(adminDb.collection('checkpoints').doc);
    const subColMock = docMock().collection;
    const batchMock = vi.mocked(adminDb.batch());

    // Mock writes subcollection get to return some docs
    vi.mocked(subColMock('writes').get).mockResolvedValueOnce({
      empty: false,
      docs: [{ ref: 'doc1' }, { ref: 'doc2' }],
    } as any);

    await saver.deleteThread('thread-test-batch');

    expect(batchMock.delete).toHaveBeenCalledWith('doc1');
    expect(batchMock.delete).toHaveBeenCalledWith('doc2');
    expect(batchMock.commit).toHaveBeenCalled();
    expect(docMock().delete).toHaveBeenCalled();

    // Restore the mock
    adminDb.recursiveDelete = originalRecursiveDelete;
  });

  // Tests: async generator list method fallback logic for older JSON.stringify checkpoints
  it('lists checkpoint tuples using generator including pendingWrites', async () => {
    const config = { configurable: { thread_id: 'thread-test-list' } };
    const checkpoint: any = { id: 'chk-list' };
    const metadata: any = { source: 'list' };

    const serialized = JSON.stringify(checkpoint);
    const serializedMeta = JSON.stringify(metadata);

    const docMock = vi.mocked(adminDb.collection('checkpoints').doc);
    const getMock = docMock().get;
    vi.mocked(getMock).mockResolvedValueOnce({
      exists: true,
      data: () => ({
        checkpointData: serialized,
        metadataData: serializedMeta,
      }),
    } as any);

    const results = [];
    for await (const tuple of saver.list(config)) {
      results.push(tuple);
    }

    expect(results).toHaveLength(1);
    expect(results[0].checkpoint.id).toBe('chk-list');
    expect(results[0]?.metadata?.source).toBe('list');
    expect(results[0].pendingWrites).toEqual([]);
  });
});
