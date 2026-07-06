import React, { createContext, useContext, useState, useEffect } from "react";
import { fetchModelsApi } from "../lib/apiClient";

export interface ModelOption {
  name: string;
  displayName?: string;
}

export interface WorkflowUIContextType {
  showDiff: boolean;
  setShowDiff: React.Dispatch<React.SetStateAction<boolean>>;
  isTuningExpanded: boolean;
  setIsTuningExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  tuningTab: 'agents';
  setTuningTab: React.Dispatch<React.SetStateAction<'agents'>>;
  activeTuningAgent: 'assessment' | 'writer' | 'application';
  setActiveTuningAgent: React.Dispatch<React.SetStateAction<'assessment' | 'writer' | 'application'>>;
  availableModels: ModelOption[];
  setAvailableModels: React.Dispatch<React.SetStateAction<ModelOption[]>>;
}

export const WorkflowUIContext = createContext<WorkflowUIContextType | null>(null);


export const WorkflowUIProvider = ({ children }: { children: React.ReactNode }) => {
  const [showDiff, setShowDiff] = useState(false);
  const [isTuningExpanded, setIsTuningExpanded] = useState(false);
  const [tuningTab, setTuningTab] = useState<'agents'>('agents');
  const [activeTuningAgent, setActiveTuningAgent] = useState<'assessment' | 'writer' | 'application'>('assessment');
  const [availableModels, setAvailableModels] = useState<ModelOption[]>([]);

  useEffect(() => {
    let active = true;
    const fetchModels = async () => {
      try {
        const data = await fetchModelsApi();
        if (data.models && data.models.length > 0 && active) {
          const geminiModels = data.models
            .filter((m: any) => m.name.includes("gemini") || m.name.includes("gemma"))
            .map((m: any) => ({
              name: m.name.replace('models/', ''),
              displayName: m.displayName || m.name.replace('models/', '')
            }))
            .sort((a: any, b: any) => b.name.localeCompare(a.name));
            
          
          // Server default
          if (data.primaryModel) {
            const primary = geminiModels.find((m: any) => m.name === data.primaryModel);
            if (!primary) {
              geminiModels.unshift({ name: "", displayName: "Server Default" });
            } else {
              primary.displayName = `${primary.displayName} (Server Default)`;
              // Move to top
              geminiModels.splice(geminiModels.indexOf(primary), 1);
              geminiModels.unshift(primary);
            }
          } else if (geminiModels.length > 0) {
            geminiModels.unshift({ name: "", displayName: "Server Default" });
          }
            
          setAvailableModels(geminiModels);
        }
      } catch (err) {
        console.warn("Failed to fetch models dynamically, using defaults:", err);
      }
    };
    fetchModels();
    return () => { active = false; };
  }, []);

  const value = {
    showDiff, setShowDiff,
    isTuningExpanded, setIsTuningExpanded,
    tuningTab, setTuningTab,
    activeTuningAgent, setActiveTuningAgent,
    availableModels, setAvailableModels
  };

  return (
    <WorkflowUIContext.Provider value={value}>
      {children}
    </WorkflowUIContext.Provider>
  );
}

export const useWorkflowUI = (): WorkflowUIContextType => {
  const context = useContext(WorkflowUIContext);
  if (!context) {
    throw new Error("useWorkflowUI must be used within a WorkflowUIProvider");
  }
  return context;
};
