/**
 * PartnerView — Right-panel view for the Partner tab.
 * Renamed from CoachingView per AGY-60.
 * Extracted from JackAndJillLayout.tsx.
 *
 * This is a FUNCTIONAL view (part of the Account Partner onboarding flow).
 */
import React from 'react';
import { Briefcase, User, Info } from 'lucide-react';
import { PartnerTab } from '../partner/PartnerTab';
import { PartnerCard } from '../partner/PartnerCard';
import { ChatInterface } from '../chat/ChatInterface';
import { useWorkflowState } from '../../hooks/useAgentWorkflow';

export function PartnerView() {
  const workflowState = useWorkflowState();
  const threadId = workflowState?.workflowThreadId;

  return (
    <div className="p-8 h-full flex flex-col">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-semibold text-gray-900">Partner</h2>
          <Info size={16} className="text-gray-400" />
        </div>
      </div>

      <div className="flex gap-6 border-b border-gray-200 mb-8 overflow-x-auto">
        <PartnerTab label="General" icon={<Briefcase size={14} />} active />
        <PartnerTab label="Product" icon={<User size={14} />} />
        <PartnerTab label="Salary" icon={<Briefcase size={14} />} />
        <PartnerTab label="Consulting" icon={<Briefcase size={14} />} />
        <PartnerTab label="Mock interview" icon={<Briefcase size={14} />} />
        <PartnerTab label="Custom" icon={<User size={14} />} />
      </div>

      {threadId ? (
        <div className="flex-1 min-h-[400px]">
          <div className="mb-4 text-sm text-gray-600">
            Meet & Greet is active. Let's verify your profile.
          </div>
          <ChatInterface threadId={threadId} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <PartnerCard 
            title="Recover from a tough interview or rejection" 
            desc="Bad result? Turn it into one specific..."
          />
          <PartnerCard 
            title="Reflect on your job search progress" 
            desc="Mid-search check-in. What's working, what..."
          />
          <PartnerCard 
            title="Plan your next career move" 
            desc="Stuck deciding what's next? Map it out..."
          />
          <PartnerCard 
            title="Work through career anxiety" 
            desc="Feeling stuck, behind, or restless? Talk it..."
          />
          <PartnerCard 
            title="Get clarity on your career goals" 
            desc="What's your work personality? Find out..."
          />
        </div>
      )}
    </div>
  );
}
