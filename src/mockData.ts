import { Profile, Message } from './types';

export const MOCK_USER_ID = 'mock-user-123';

const EMPTY_CATEGORY = { excellent: [], good: [], borderline: [], not_a_fit: [] };

export const INITIAL_PROFILE: Profile = {
  name: '',
  extractedSummary: 'Awaiting resume ingestion to build your strategic narrative.',
  skills: [],
  experience: [],
  readinessScore: 0,
  searchBrief: {
    location: { ...EMPTY_CATEGORY },
    compensation: { ...EMPTY_CATEGORY },
    culture: { ...EMPTY_CATEGORY },
    role: { ...EMPTY_CATEGORY },
  },
};

export const INITIAL_MESSAGES: Message[] = [
  {
    id: 'msg1',
    sender: 'coach',
    text: 'Welcome to Atlas Collective. Please upload your resume so I can begin analyzing your professional history and build your strategic narrative.',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  },
];
