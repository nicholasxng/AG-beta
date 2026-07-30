import { AgentState } from "../state";

export async function ResearcherAgent(state: AgentState): Promise<Partial<AgentState>> {
  const analysis = state.user_context 
    ? `Analyzed context: ${state.user_context}`
    : "No context provided for research.";

  return {
    routing_history: ["Researcher"],
    agent_outputs: {
      Researcher: {
        analysis
      }
    }
  };
}
