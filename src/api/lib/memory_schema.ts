import { z } from "zod";

export const MemoryEntrySchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  category: z.string(),
  sentiment: z.enum(["positive", "negative", "neutral"]).optional(),
  confidence: z.number().min(0).max(1),
  priority: z.enum(["high", "medium", "low"]),
  source: z.string(),
  // Timestamps are stored as ISO strings or Firestore Timestamps, parsing as strings for the API boundary
  created_at: z.string().datetime().optional(),
  updated_at: z.string().datetime().optional(),
});

export type MemoryEntry = z.infer<typeof MemoryEntrySchema>;

export const MemoryGraphSchema = z.object({
  uid: z.string().optional(), // Derived from path usually
  last_extracted_at: z.string().datetime().optional(),
  version: z.number().optional(),
  entities: z.array(MemoryEntrySchema).default([]),
  concepts: z.array(MemoryEntrySchema).default([]),
  workstreams: z.array(MemoryEntrySchema).default([]),
});

export type MemoryGraph = z.infer<typeof MemoryGraphSchema>;
