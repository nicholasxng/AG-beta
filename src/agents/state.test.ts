import { describe, it, expect } from 'vitest';
import { StateGraph, START, END } from '@langchain/langgraph';
import { AgentStateAnnotation, AgentConfig } from './state';

describe('AgentState', () => {
  it('should define state annotation correctly with reducers working', async () => {
    // Create a dummy graph to test state reducers
    const graph = new StateGraph(AgentStateAnnotation)
      .addNode('dummy', (state) => {
        return {
          routing_history: ['dummyNode'],
          agent_outputs: { dummyNode: { status: 'success' } },
          user_context: 'updated context'
        };
      })
      .addEdge(START, 'dummy')
      .addEdge('dummy', END)
      .compile();
    
    const initialState = {
      routing_history: ['init'],
      agent_outputs: {},
      user_context: 'initial'
    };

    const finalState = await graph.invoke(initialState);
    
    // routing_history reducer should concat
    expect(finalState.routing_history).toEqual(['init', 'dummyNode']);
    
    // agent_outputs reducer should merge
    expect(finalState.agent_outputs).toEqual({ dummyNode: { status: 'success' } });
    
    // user_context reducer should overwrite
    expect(finalState.user_context).toEqual('updated context');
  });
});

describe('AgentConfig', () => {
  it('should define properties', () => {
    const config: AgentConfig = {
      name: 'Test',
      description: 'A test agent',
      model: 'test-model'
    };
    expect(config.name).toBe('Test');
  });
});
