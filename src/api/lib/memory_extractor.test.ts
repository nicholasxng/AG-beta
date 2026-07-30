import { describe, it, expect, vi, beforeEach } from "vitest";
import { pruneMemoryGraph, estimateTokens, processMemoryEvents } from "./memory_extractor";
import { MemoryGraph } from "./memory_schema";
import { adminDb } from "./firestore-admin";

// Mocks for Integration Test
vi.mock("./firestore-admin", () => {
const mockBatch = {
    update: vi.fn(),
    delete: vi.fn(),
    set: vi.fn(),
    commit: vi.fn().mockResolvedValue(undefined),
  };
  const mockTransaction = {
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  };
  return {
    adminDb: {
      collection: vi.fn().mockReturnThis(),
      doc: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      get: vi.fn(),
      batch: vi.fn().mockReturnValue(mockBatch),
      runTransaction: vi.fn((callback: any) => callback(mockTransaction)),
    },
  };
});

const { mockInvoke } = vi.hoisted(() => {
  return { mockInvoke: vi.fn() };
});
vi.mock("@langchain/google-genai", () => {
  return {
    ChatGoogleGenerativeAI: class {
      withStructuredOutput() {
        return this;
      }
      invoke = mockInvoke;
    },
  };
});

describe("memory_extractor pruning", () => {
  it("should not prune if within token limit", () => {
    const graph: MemoryGraph = {
      uid: "user-123",
      entities: [
        {
          id: "1",
          label: "Company",
          value: "Google",
          category: "Target",
          confidence: 0.9,
          priority: "high",
          source: "thread-1",
        },
      ],
      concepts: [],
      workstreams: [],
    };

    const pruned = pruneMemoryGraph(graph, 2000);
    expect(pruned.entities.length).toBe(1);
    expect(pruned).toEqual(graph);
  });

  it("should drop low priority before high priority", () => {
    // Construct a large value to inflate tokens
    const largeValue = "A".repeat(4000); // 1000 tokens each
    const graph: MemoryGraph = {
      uid: "user-123",
      entities: [
        {
          id: "1",
          label: "Important",
          value: largeValue, // 1000 tokens
          category: "Target",
          confidence: 0.9,
          priority: "high",
          source: "thread-1",
        },
        {
          id: "2",
          label: "Not Important",
          value: largeValue, // 1000 tokens
          category: "Detail",
          confidence: 0.9,
          priority: "low",
          source: "thread-1",
        },
      ],
      concepts: [],
      workstreams: [],
    };

    // Both together are ~2000 tokens of just value strings, plus overhead. Total > 2000 tokens.
    // It should prune the low priority one.
    const pruned = pruneMemoryGraph(graph, 1500);
    
    expect(pruned.entities.length).toBe(1);
    expect(pruned.entities[0].priority).toBe("high");
    expect(pruned.entities[0].id).toBe("1");
    // Ensure the resulting token count is indeed <= 1500
    expect(estimateTokens(pruned)).toBeLessThanOrEqual(1500);
  });

  it("should drop older items before newer items of the same priority", () => {
    const largeValue = "A".repeat(3000); // 750 tokens each
    const graph: MemoryGraph = {
      uid: "user-123",
      entities: [
        {
          id: "old-item",
          label: "Old",
          value: largeValue,
          category: "Detail",
          confidence: 0.9,
          priority: "medium",
          source: "thread-1",
          updated_at: "2026-01-01T00:00:00Z",
        },
        {
          id: "new-item",
          label: "New",
          value: largeValue,
          category: "Detail",
          confidence: 0.9,
          priority: "medium",
          source: "thread-1",
          updated_at: "2026-06-01T00:00:00Z",
        },
        {
          id: "mid-item",
          label: "Mid",
          value: largeValue,
          category: "Detail",
          confidence: 0.9,
          priority: "medium",
          source: "thread-1",
          updated_at: "2026-03-01T00:00:00Z",
        },
      ],
      concepts: [],
      workstreams: [],
    };

    // 3 items * 750 tokens = 2250 tokens just from value. Total > 2000.
    // With maxTokens = 2000, it should drop the oldest one (old-item), and if it still needs more space, the mid-item.
    // In fact, 2 items * 750 = 1500 tokens, which easily fits in 2000.
    const pruned = pruneMemoryGraph(graph, 2000);
    
    // Check it kept 2 items
    expect(pruned.entities.length).toBe(2);
    // Check it kept the newest ones
    const ids = pruned.entities.map(e => e.id).sort();
    expect(ids).toEqual(["mid-item", "new-item"]);
  });

  it("should respect maxTokens stringently and drop until it fits", () => {
    // 5 items * 200 tokens each = 1000 tokens. 
    // Setting maxTokens to 300 should keep only 1 item.
    const mediumValue = "A".repeat(800); 
    const graph: MemoryGraph = {
      uid: "user-123",
      entities: [],
      concepts: [
        {
          id: "1",
          label: "C1",
          value: mediumValue,
          category: "C",
          confidence: 0.9,
          priority: "high",
          source: "thread-1",
        },
        {
          id: "2",
          label: "C2",
          value: mediumValue,
          category: "C",
          confidence: 0.9,
          priority: "medium",
          source: "thread-1",
        }
      ],
      workstreams: [],
    };

    // Total around 450 tokens. Limit to 300 tokens -> drops the medium one.
    const pruned = pruneMemoryGraph(graph, 300);
    expect(pruned.concepts.length).toBe(1);
    expect(pruned.concepts[0].priority).toBe("high");
    expect(estimateTokens(pruned)).toBeLessThanOrEqual(300);
  });
});

describe("Integration: processMemoryEvents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInvoke.mockReset();
  });

  it("should process memory events, trigger intent classifier, and update graph via semantic merge", async () => {
    // 1. Mock Firestore fetching events
    const mockEvents = {
      empty: false,
      docs: [
        {
          data: () => ({ text: "I want a job in AI", sender: "user", created_at: "2026-07-28T00:00:00Z" }),
          ref: "mock-ref-1"
        }
      ]
    };
    adminDb.get
      .mockResolvedValueOnce(mockEvents)
      .mockResolvedValueOnce({ exists: false, data: () => undefined });

    // 2. Mock Intent Classifier LLM to return true (has actionable facts)
    // 3. Mock Semantic Merger LLM to return merged graph
    mockInvoke.mockResolvedValueOnce({
      hasActionableFacts: true,
      reasoning: "User stated a factual preference for AI jobs."
    }).mockResolvedValueOnce({
      entities: [
        {
          id: "e1",
          label: "Target Industry",
          value: "AI",
          category: "Preference",
          confidence: 0.9,
          priority: "high",
          source: "events"
        }
      ],
      concepts: [],
      workstreams: []
    });

    // 4. Mock Firestore transaction get existing memory doc
    const mockTransactionGet = vi.fn().mockResolvedValue({
      exists: false,
      data: () => undefined
    });
    
    // override transaction in this test
    const mockSet = vi.fn();
    const mockDelete = vi.fn();
    adminDb.runTransaction.mockImplementationOnce(async (callback: any) => {
      await callback({
        get: mockTransactionGet,
        set: mockSet,
        delete: mockDelete
      });
    });

    await processMemoryEvents("test-user");

    // Verify LLM invocations
    expect(mockInvoke).toHaveBeenCalledTimes(2); // Classifier + Merger

    // Verify Transaction writes
    expect(mockSet).toHaveBeenCalled();
    const writtenGraph = mockSet.mock.calls[0][1];
    expect(writtenGraph.entities[0].value).toBe("AI");
    expect(writtenGraph.version).toBe(1); // Version incremented

    // Verify Event Deletion
    expect(mockDelete).toHaveBeenCalledWith("mock-ref-1");
  });

  it("should ignore phatic chatter and delete event without merging", async () => {
    const mockEvents = {
      empty: false,
      docs: [
        {
          data: () => ({ text: "Hello", sender: "user", created_at: "2026-07-28T00:00:00Z" }),
          ref: "mock-ref-2"
        }
      ]
    };
    adminDb.get.mockResolvedValueOnce(mockEvents);

    // Intent Classifier returns false
    mockInvoke.mockResolvedValueOnce({
      hasActionableFacts: false,
      reasoning: "Just saying hello."
    });

    await processMemoryEvents("test-user");

    // LLM should only be called once (Classifier)
    expect(mockInvoke).toHaveBeenCalledTimes(1);

    // The event should be deleted in a batch
    const batchDeleteMock = adminDb.batch().delete;
    expect(batchDeleteMock).toHaveBeenCalledWith("mock-ref-2");
  });

  it("should handle empty payloads by returning early", async () => {
    const mockEvents = { empty: true, docs: [] };
    adminDb.get.mockResolvedValueOnce(mockEvents);
    await processMemoryEvents("test-user");
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("should handle poison pills (processing_attempts >= 3) by deleting them silently", async () => {
    const mockEvents = {
      empty: false,
      docs: [
        {
          data: () => ({ text: "Bad Data", sender: "user", created_at: "2026-07-28T00:00:00Z", processing_attempts: 3 }),
          ref: "poison-pill-ref"
        }
      ]
    };
    adminDb.get.mockResolvedValueOnce(mockEvents);
    await processMemoryEvents("test-user");
    
    // Poison pills are moved to DLQ before intent classifier
    expect(mockInvoke).not.toHaveBeenCalled();
    const batchDeleteMock = adminDb.batch().delete;
    const batchSetMock = adminDb.batch().set;
    expect(batchDeleteMock).toHaveBeenCalledWith("poison-pill-ref");
    expect(batchSetMock).toHaveBeenCalled();
  });

  it("should handle external API failures during intent classifier", async () => {
    const mockEvents = {
      empty: false,
      docs: [
        {
          data: () => ({ text: "Valid fact", sender: "user", created_at: "2026-07-28T00:00:00Z" }),
          ref: "valid-ref"
        }
      ]
    };
    adminDb.get.mockResolvedValueOnce(mockEvents);
    
    // Simulate API failure (e.g., 500 error)
    mockInvoke.mockRejectedValueOnce(new Error("500 Internal Server Error"));

    await processMemoryEvents("test-user");

    // LLM intent classifier throws, transaction should not proceed, events should not be deleted yet.
    // The event just gets its processing_attempts incremented during the lock phase, which is handled in a batch earlier.
    const batchUpdateMock = adminDb.batch().update;
    expect(batchUpdateMock).toHaveBeenCalledWith("valid-ref", expect.objectContaining({
      processing_attempts: 1
    }));
  });

  it("should handle external API failures during semantic merger", async () => {
    const mockEvents = {
      empty: false,
      docs: [
        {
          data: () => ({ text: "Valid fact", sender: "user", created_at: "2026-07-28T00:00:00Z" }),
          ref: "valid-ref"
        }
      ]
    };
    adminDb.get
      .mockResolvedValueOnce(mockEvents)
      .mockResolvedValueOnce({ exists: true, data: () => ({ version: 1 }) });

    mockInvoke.mockResolvedValueOnce({
      hasActionableFacts: true,
      reasoning: "Valid"
    }).mockRejectedValueOnce(new Error("500 Internal Server Error"));

    await processMemoryEvents("test-user");

    const batchUpdateMock = adminDb.batch().update;
    expect(batchUpdateMock).toHaveBeenCalledWith("valid-ref", expect.objectContaining({
      processing_attempts: 1
    }));
  });

  it("should handle OCC collisions by retrying and succeeding", async () => {
    const mockEvents = {
      empty: false,
      docs: [
        {
          data: () => ({ text: "Valid fact", sender: "user", created_at: "2026-07-28T00:00:00Z" }),
          ref: "valid-ref-2"
        }
      ]
    };
    adminDb.get
      .mockResolvedValueOnce(mockEvents) // 1. fetch events
      .mockResolvedValueOnce({ exists: true, data: () => ({ version: 1 }) }) // attempt 1 read memory outside
      .mockResolvedValueOnce({ exists: true, data: () => ({ version: 2 }) }); // attempt 2 read memory outside

    mockInvoke.mockResolvedValueOnce({
      hasActionableFacts: true,
      reasoning: "Valid"
    }).mockResolvedValue({
      entities: [], concepts: [], workstreams: []
    });

    const mockTransactionGet = vi.fn()
      .mockResolvedValueOnce({ exists: true, data: () => ({ version: 2 }) }) // attempt 1 transaction: collision! fresh(2) != current(1)
      .mockResolvedValueOnce({ exists: true, data: () => ({ version: 2 }) }); // attempt 2 transaction: success! fresh(2) == current(2)

    const mockTransactionSet = vi.fn();
    const mockTransactionDelete = vi.fn();
    adminDb.runTransaction.mockImplementation(async (callback: any) => {
      await callback({
        get: mockTransactionGet,
        set: mockTransactionSet,
        delete: mockTransactionDelete
      });
    });

    await processMemoryEvents("test-user");

    // Semantic merger should be called twice because of the retry
    expect(mockInvoke).toHaveBeenCalledTimes(3); // 1 intent + 2 merges
    expect(mockTransactionGet).toHaveBeenCalledTimes(2);
  });
});
