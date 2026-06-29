import React from 'react';
import JackAndJillLayout from './components/JackAndJillLayout';
import { AuthProvider } from './hooks/useAuth';
import { SettingsProvider } from './hooks/useSettings';
import { WorkflowStateProvider } from './hooks/useAgentWorkflow';
import { WorkflowUIProvider } from './hooks/useWorkflow';

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <WorkflowStateProvider>
          <WorkflowUIProvider>
            <JackAndJillLayout />
          </WorkflowUIProvider>
        </WorkflowStateProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}
