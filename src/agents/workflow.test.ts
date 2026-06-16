import { describe, it, expect, vi } from 'vitest';
import { createWorkflow } from './workflow';
import { MemorySaver } from '@langchain/langgraph';

// Mock LLM to avoid real API calls in tests
vi.mock('../lib/llm.ts', () => ({
  callLLM: vi.fn().mockImplementation(async (prompt: string) => {
    if (prompt.includes('Senior Executive Recruiter')) {
      return JSON.stringify({ assessments: [{ match_score: 90, pros: [], cons: [], verdict: "Good", proceed: true }] });
    }
    if (prompt.includes('Senior Copy Editor and Keyword Strategist')) {
      return "Generated Resume Mock";
    }
    if (prompt.includes('Application Optimization Specialist')) {
      return JSON.stringify({
        work_experience_summaries: [],
        screening_questions: [],
        personal_info: {},
        skills_list: "",
        education_specifics: ""
      });
    }
    return "Mock Response";
  })
}));

describe('Workflow graph with breakpoints', () => {
  it('should interrupt before writer and applier nodes', async () => {
    const cp = new MemorySaver();
    const workflow = createWorkflow(cp);

    const config = { configurable: { thread_id: "test-thread-1" } };

    // Initial invocation: should run recruiter and then interrupt before writer
    const result1 = await workflow.invoke({
      background: "Candidate Background",
      jobs: [{ title: "Software Engineer", link: "http://example.com/job" }],
      logs: []
    }, config);

    // Let's get the state: The execution should stop AFTER recruiter but BEFORE writer.
    let state = await workflow.getState(config);
    expect(state.next).toEqual(["writer"]);
    
    // Now we update the state with a selectedjobindex (simulating Human in the Loop)
    await workflow.updateState(config, { selectedJobIndex: 0 });
    
    // Resume execution
    const result2 = await workflow.invoke(null, config); // pass null to resume
    
    // Should now run writer and interrupt before applier
    state = await workflow.getState(config);
    expect(state.next).toEqual(["applier"]);
    expect(state.values.generatedResume).toBe("Generated Resume Mock");

    // Resume execution again
    const result3 = await workflow.invoke(null, config);

    // Should finish
    state = await workflow.getState(config);
    expect(state.next).toEqual([]);
    expect(state.values.applicationMapping.skills_list).toBe("");
  });
});

