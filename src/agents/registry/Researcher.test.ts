import { describe, it, expect, vi } from 'vitest';
import { ResearcherAgent } from './Researcher';
import { AgentState } from '../state';

describe('Researcher Agent', () => {
  it('should process user_context and return structured outputs', async () => {
    const initialState: AgentState = {
      routing_history: [],
      agent_outputs: {},
      user_context: 'I need to learn React',
      messages: [],
      human_feedback: null,
    };

    const result = await ResearcherAgent(initialState);
    
    // It should append its name to routing_history
    expect(result.routing_history).toEqual(['Researcher']);
    
    // It should add structured output based on user context
    expect(result.agent_outputs?.Researcher).toBeDefined();
    expect(result.agent_outputs?.Researcher?.analysis).toContain('React');
  });

  it('should handle empty user_context', async () => {
    const initialState: AgentState = {
      routing_history: [],
      agent_outputs: {},
      user_context: '',
      messages: [],
      human_feedback: null,
    };

    const result = await ResearcherAgent(initialState);
    
    expect(result.routing_history).toEqual(['Researcher']);
    expect(result.agent_outputs?.Researcher?.analysis).toBe('No context provided for research.');
  });
});
