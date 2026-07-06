import React from 'react';
import AppShell from './components/AppShell';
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
            <AppShell />
          </WorkflowUIProvider>
        </WorkflowStateProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}
