# Agent Kit (`_agent-kit`)

> Reusable infrastructure for building distributed, autonomous background agents without race conditions.

## Why This Exists

When multiple background agents (or multiple cron triggers) try to process the same candidate or job simultaneously, they step on each other, causing duplicated work, wasted LLM tokens, and data corruption. 

The `_agent-kit` provides the canonical chassis for building autonomous agents. It abstracts away distributed locking, context hydration, and execution observability so your domain agents can focus purely on business logic.

## Core Capabilities

- **Lease Locks (`leaseLock.ts`)**: Distributed locks in Firestore that prevent concurrent execution of the same agent on the same target.
- **Execution Tracking (`executionRecordWriter.ts`)**: Standardized observability logging for every agent attempt, success, and failure.
- **Agent Factory (`agentFactory.ts`)**: A standard wrapper that wires up locks, hydration, and error handling automatically.

## Quick Start

The fastest way to build a new agent is to use `createAgentRunner` from the `agentFactory.ts`. It handles lock acquisition, context hydration, and lock release automatically.

```typescript
import { createAgentRunner } from '../_agent-kit/agentFactory';
import { myContextSource } from './contextSource';

// 1. Define your agent configuration
const config = {
  agentId: 'resume-tailor',
  lockTtlMs: 5 * 60 * 1000, // 5 minutes
};

// 2. Wrap your execution logic in the factory
const runner = createAgentRunner(
  config,
  myContextSource, 
  async (context, options) => {
    // Write your domain-specific LLM calls here!
    // The lock is already held, and context is hydrated.
    const result = await generateResume(context);
    return result;
  }
);

// 3. Run it
const outcome = await runner.run('candidate_123');
if (!outcome.success) {
  console.error('Agent failed or lock was busy:', outcome.error);
}
```

## Manual Usage

If you need more granular control, you can use the primitives directly.

### 1. Acquire a Lease Lock

Always wrap your agent's entry point in a lease lock to prevent concurrent executions.

```typescript
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';

const lock = await acquireLeaseLock('target_id_123', 'my-agent', 60000);

if (!lock.acquired) {
  console.log('Another instance is currently running this agent on this target.');
  return;
}

try {
  // Do agent work...
} finally {
  await releaseLeaseLock('target_id_123', lock.lockId);
}
```

### 2. Record Executions

To ensure observability, log the result of the execution attempt using the record writer.

```typescript
import { writeExecutionRecord } from '../_agent-kit/executionRecordWriter';

await writeExecutionRecord('target_id_123', 'my-agent', {
  status: 'SUCCESS', // or 'FAILED', 'PARTIAL'
  yield: 5,
  errorReason: null,
  diagnostics: { tokensUsed: 1500 }
});
```

## Design Principles

- **No Domain Leakage**: This directory MUST NOT import from domain-specific agent folders (e.g., `job-finder`). It is a generic, pure infrastructure layer. See [ADR 004](../../../../docs/adr/004-standardize-extensionless-imports-and-agent-kit-boundaries.md).
- **Extensionless Imports**: Standard relative imports inside this directory should omit `.ts` extensions.
