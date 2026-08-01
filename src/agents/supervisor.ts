import { StateGraph, START, END } from "@langchain/langgraph";
import { AgentStateAnnotation, AgentState } from "./state";
import { ResearcherAgent } from "./registry/Researcher";
import { FirestoreSaver } from "./firestoreSaver";

export const checkpointer = new FirestoreSaver();

const supervisorNode = (state: AgentState) => {
  if (state.routing_history.length > 5) {
    return {
      routing_history: ["__RESET__", "LOOP_BREAKER", "HumanReview"],
    };
  }

  if (state.human_feedback) {
    return {
      routing_history: [`SupervisorRoutingDecision:${state.human_feedback.action}`],
      human_feedback: null,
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

  if (last === "SupervisorRoutingDecision:approve") {
    return "__end__";
  }
  
  if (last === "SupervisorRoutingDecision:modify" || last === "SupervisorRoutingDecision:reject") {
    if (last === "SupervisorRoutingDecision:reject" && state.routing_history.includes("LOOP_BREAKER")) {
      return "__end__";
    }
    
    // Route to Researcher to incorporate the user's modification or rejection request.
    // The payload was prepended to user_context by /chat/resume before this
    // node ran, so Researcher receives it as part of its context.
    // NOTE: After Researcher completes, the graph returns here. If the original
    // trigger message (e.g. 'critical email') is still in state.messages, the
    // substring check below will re-park at HumanReview — by design, so the user
    // can review the refined output before the conversation terminates.
    // Only approve/reject terminate the review loop.
    return "Researcher";
  }

  const lastMsg = state.messages?.[state.messages.length - 1];
  // Substring-based HITL trigger. Intentionally checks the full message history
  // so that after a 'modify' refinement, the user reviews the updated output.
  // This means 'modify' enters a re-review loop until the user chooses approve/reject.
  // TODO: Hardcoded "critical email" HITL trigger is PoC debt. 
  // Replace with an LLM-based routing decision before the registry scales beyond Researcher.
  if (lastMsg?.content?.toString().includes("critical email")) {
    return "HumanReview";
  }
  
  if (state.agent_outputs?.Researcher) {
    return "__end__";
  }

  return "Researcher";
};

export const SupervisorWorkflow = new StateGraph(AgentStateAnnotation)
  .addNode("Supervisor", supervisorNode)
  .addNode("Researcher", ResearcherAgent)
  .addNode("HumanReview", (state) => {
    throw new Error("HumanReview node should never execute — check interruptBefore config");
  }) // Dummy node for interrupt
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
