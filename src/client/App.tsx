import React from 'react';
import AppShell from './components/AppShell';
import { AuthProvider } from './hooks/useAuth';
import { WorkflowStateProvider } from './hooks/useAgentWorkflow';
import { WorkflowUIProvider } from './hooks/useWorkflow';

export default function App() {
  return (
    <AuthProvider>
      <WorkflowStateProvider>
        <WorkflowUIProvider>
          <AppShell />
        </WorkflowUIProvider>
      </WorkflowStateProvider>
    </AuthProvider>
  );
}
