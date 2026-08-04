import { Annotation } from '@langchain/langgraph';

export const AgentStateAnnotation = Annotation.Root({
  messages: Annotation<any[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  routing_history: Annotation<string[]>({
    reducer: (x, y) => {
      if (y.includes('__RESET__')) {
        return y.filter((item) => item !== '__RESET__');
      }
      return x.concat(y);
    },
    default: () => [],
  }),
  agent_outputs: Annotation<Record<string, any>>({
    reducer: (x, y) => {
      if (y.__RESET__) {
        // Strip the sentinel itself; downstream nodes see a clean slate
        const { __RESET__: _, ...rest } = y;
        return rest;
      }
      return { ...x, ...y };
    },
    default: () => ({}),
  }),
  user_context: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  human_feedback: Annotation<{ action: 'approve' | 'reject' | 'modify'; payload?: string } | null>({
    reducer: (x, y) => (y === null ? null : (y ?? x)),
    default: () => null,
  }),
});

export type AgentState = typeof AgentStateAnnotation.State;

export interface AgentConfig {
  name: string;
  description: string;
  model: string;
  systemPrompt?: string;
}
