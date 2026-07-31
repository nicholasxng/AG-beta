import { StateGraph, START, END } from "@langchain/langgraph";
import { AgentStateAnnotation, AgentState } from "./state";
import { ResearcherAgent } from "./registry/Researcher";
import { FirestoreSaver } from "./firestoreSaver";

export const checkpointer = new FirestoreSaver();

const supervisorNode = (state: AgentState) => {
  if (state.routing_history.length > 5) {
    return {
      routing_history: ["__RESET__", "HumanReview"],
    };
  }

  return {
    routing_history: ["SupervisorRoutingDecision"],
  };
};

const shouldRoute = (state: AgentState) => {
  const last = state.routing_history[state.routing_history.length - 1];
  if (last === "HumanReview") {
    return "HumanReview";
  }

  const lastMsg = state.messages?.[state.messages.length - 1];
  if (lastMsg?.content?.toString().includes("critical email")) {
    if (!state.human_feedback) {
      return "HumanReview";
    }
  }
  
  if (state.human_feedback) {
    if (state.human_feedback.action === "approve" || state.human_feedback.action === "reject") {
      return "__end__";
    }
    if (state.human_feedback.action === "modify") {
      return "Researcher";
    }
  }
  
  if (state.agent_outputs?.Researcher && !state.user_context.includes('loop') && !lastMsg?.content?.toString().includes("infinite loop")) {
    return "__end__";
  }

  return "Researcher";
};

export const SupervisorWorkflow = new StateGraph(AgentStateAnnotation)
  .addNode("Supervisor", supervisorNode)
  .addNode("Researcher", ResearcherAgent)
  .addNode("HumanReview", (state) => ({})) // Dummy node for interrupt
  .addEdge(START, "Supervisor")
  .addConditionalEdges("Supervisor", shouldRoute, {
    Researcher: "Researcher",
    HumanReview: "HumanReview",
    __end__: END,
  })
  .addEdge("HumanReview", "Supervisor")
  .addEdge("Researcher", "Supervisor")
  .compile({
    checkpointer,
    interruptBefore: ["HumanReview"],
  });
