/**
 * 🪨 Chisel: Extracted from useWorkflow.tsx
 * Purpose: Isolates the network side-effect and state management for fetching AI model
 * configurations into a dedicated hook. This decouples the API fetch logic from the
 * UI Workflow Context provider, improving modularity and testability.
 */
import { useState, useEffect } from 'react';
import { fetchModelsApi } from '../lib/apiClient';

export interface ModelOption {
  name: string;
  displayName?: string;
}

export function useModels() {
  const [availableModels, setAvailableModels] = useState<ModelOption[]>([]);

  useEffect(() => {
    let active = true;
    const fetchModels = async () => {
      try {
        const data = await fetchModelsApi();
        if (data.models && data.models.length > 0 && active) {
          const mappedModels = data.models
            .map((m: any) => ({
              name: String(m.name).replace('models/', ''),
              displayName: m.displayName || String(m.name).replace('models/', ''),
            }))
            .sort((a: any, b: any) => b.name.localeCompare(a.name));

          // Server default
          if (data.primaryModel) {
            const primary = mappedModels.find((m: any) => m.name === data.primaryModel);
            if (!primary) {
              mappedModels.unshift({ name: '', displayName: 'Server Default' });
            } else {
              primary.displayName = `${primary.displayName} (Server Default)`;
              // Move to top
              mappedModels.splice(mappedModels.indexOf(primary), 1);
              mappedModels.unshift(primary);
            }
          } else if (mappedModels.length > 0) {
            mappedModels.unshift({ name: '', displayName: 'Server Default' });
          }

          setAvailableModels(mappedModels);
        }
      } catch (err) {
        console.warn('Failed to fetch models dynamically, using defaults:', err);
      }
    };
    fetchModels();
    return () => {
      active = false;
    };
  }, []);

  return {
    availableModels,
    setAvailableModels,
  };
}
