import 'dotenv/config';
import { adminDb } from '../src/server/api/lib/firestore-admin.ts';
import { createOnboardingWorkflow } from '../src/server/agents/onboardingWorkflow.ts';
import { GoogleGenAI, Type } from '@google/genai';
import { getLlmModels } from '../src/server/config/models.ts';
import { computeSectionHash } from '../src/shared/lib/searchBriefNarrative.ts';

async function runSynthesis(uid: string) {
  const workflow = createOnboardingWorkflow();
  const state = await workflow.getState({ configurable: { thread_id: uid } });
  const profile = state.values?.profile;

  console.log('Profile loaded:', profile.name);

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const prompt = `You are an expert executive search partner synthesizing a finalized Search Brief for a candidate.
Constraints:
- Overview Structure: Exactly 2 paragraphs.
  * Paragraph 1: Who they are—seniority, domain expertise, proven strengths (e.g. Gemini Infra at Google, Apple MDM, Rally Health, Box, Machine Zone).
  * Paragraph 2: What they want next—target scope/level (Senior to Staff/Principal TPM), domain passion (high-impact strategic systems), key working conditions (outcomes over process, psychological safety, zero-blame, strong ownership).
  * No bullet lists in overview.
- Section Narratives: For each section, write 1-2 rich positioning sentences grounded in the candidate's real profile facts.
- HARD-STOP PROHIBITION: Do NOT state exclusions, compensation minimums, or level floors in section prose narratives (those belong strictly in bullet lists).

Candidate Snapshot:
Name: ${profile.name || 'Nicholas Ng'}
Experience: ${profile.experience || ''}
Skills: ${(profile.skills || []).join(', ')}
Next Role: ${profile.nextRole || ''}
Sectors: ${JSON.stringify(state.values?.vectors?.sectors?.value || '')}
Environment: ${JSON.stringify(state.values?.vectors?.environment?.value || '')}
Motivations: ${profile.motivations || ''}
Intangibles: ${profile.intangibles || ''}`;

  console.log('Generating content via GoogleGenAI SDK...');
  const response = await ai.models.generateContent({
    model: getLlmModels().primary,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overview: { type: Type.STRING, description: '2-paragraph executive overview' },
          targetSectorsNarrative: { type: Type.STRING, description: '1-2 rich sentences for target sectors' },
          targetCompaniesNarrative: { type: Type.STRING, description: '1-2 rich sentences for target companies' },
          targetJobsNarrative: { type: Type.STRING, description: '1-2 rich sentences for target jobs/level' },
          locationNarrative: { type: Type.STRING, description: '1-2 rich sentences for location' },
          compensationNarrative: { type: Type.STRING, description: '1-2 rich sentences for compensation' },
          skillsAndToolsNarrative: { type: Type.STRING, description: '1-2 rich sentences for skills' },
          fitCalibration: {
            type: Type.OBJECT,
            properties: {
              excellent: { type: Type.ARRAY, items: { type: Type.STRING } },
              good: { type: Type.ARRAY, items: { type: Type.STRING } },
              borderline: { type: Type.ARRAY, items: { type: Type.STRING } },
              notAFit: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['excellent', 'good', 'borderline', 'notAFit'],
          }
        },
        required: [
          'overview',
          'targetSectorsNarrative',
          'targetCompaniesNarrative',
          'targetJobsNarrative',
          'locationNarrative',
          'compensationNarrative',
          'skillsAndToolsNarrative',
          'fitCalibration'
        ]
      }
    }
  });

  const parsed = JSON.parse(response.text || '{}');
  console.log('=== SYNTHESIZED SEARCH BRIEF ===');
  console.log(JSON.stringify(parsed, null, 2));

  const brief = profile.searchBrief || {};
  brief.overview = {
    text: parsed.overview.trim(),
    provenance: 'ai',
    updatedAt: new Date().toISOString(),
  };

  const sectionMap = {
    targetSectors: parsed.targetSectorsNarrative,
    targetCompanies: parsed.targetCompaniesNarrative,
    targetJobs: parsed.targetJobsNarrative,
    location: parsed.locationNarrative,
    compensation: parsed.compensationNarrative,
    skillsAndTools: parsed.skillsAndToolsNarrative,
  };

  for (const [secKey, narrativeText] of Object.entries(sectionMap)) {
    if (narrativeText && brief[secKey]) {
      brief[secKey].narrative = {
        text: narrativeText.trim(),
        provenance: 'ai',
        sourceHash: computeSectionHash(brief[secKey]),
        updatedAt: new Date().toISOString(),
      };
    }
  }

  if (parsed.fitCalibration) {
    brief.fitCalibration = {
      excellent: parsed.fitCalibration.excellent?.map((t: string) => ({ text: t, provenance: 'ai' })) || [],
      good: parsed.fitCalibration.good?.map((t: string) => ({ text: t, provenance: 'ai' })) || [],
      borderline: parsed.fitCalibration.borderline?.map((t: string) => ({ text: t, provenance: 'ai' })) || [],
      notAFit: brief.fitCalibration?.notAFit || parsed.fitCalibration.notAFit?.map((t: string) => ({ text: t, provenance: 'ai' })) || [],
    };
  }

  // Update LangGraph checkpoint
  await workflow.updateState({ configurable: { thread_id: uid } }, {
    profile: {
      ...profile,
      searchBrief: brief,
    }
  });

  // Persist directly into Firestore user_profiles
  await adminDb.collection('user_profiles').doc(uid).set({
    searchBrief: brief,
    status: 'COMPLETE',
    updatedAt: new Date().toISOString(),
  }, { merge: true });

  console.log('Successfully saved to Firestore and LangGraph!');
}

runSynthesis('76GH6lb3mehuE0Tz89GaoqMFwlb2').catch(console.error);
