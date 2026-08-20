import { Profile, Message } from './types';
import { createEmptySearchBrief } from '@/shared/lib/mergeSearchBrief';

export const MOCK_USER_ID = 'mock-user-123';

export const INITIAL_PROFILE: Profile = {
  name: '',
  extractedSummary: 'Awaiting resume ingestion to build your strategic narrative.',
  skills: [],
  experience: [],
  readinessScore: 0,
  searchBrief: createEmptySearchBrief(),
};

export const INITIAL_MESSAGES: Message[] = [
  {
    id: 'msg1',
    sender: 'coach',
    text: 'Welcome to Atlas Collective. Please upload your resume so I can begin analyzing your professional history and build your strategic narrative.',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  },
];
