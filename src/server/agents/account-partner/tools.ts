import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { phemeService } from '../market-pulse/phemeService';
import { runJobDiscovery } from '../job-finder/jobFinderRunner';
import logger from '../../lib/logger';

// 60-second in-memory deduplication map for research mission dispatches (prevents double-firing on stream retries)
const recentMissions = new Map<string, { timestamp: number; result: { missionId: string; acknowledgedMessage: string } }>();

export const commissionResearchMission = tool(
  async ({ companyOrTopic }, config) => {
    const candidateId =
      config?.configurable?.thread_id || config?.configurable?.userId || 'default-candidate';
    const normalizedPrompt = companyOrTopic.trim();
    const dedupeKey = `${candidateId}:${normalizedPrompt.toLowerCase()}`;
    const now = Date.now();

    const existing = recentMissions.get(dedupeKey);
    if (existing && now - existing.timestamp < 60000) {
      logger.info('[Tools] Returning deduplicated mission dispatch', { candidateId, companyOrTopic });
      return existing.result;
    }

    try {
      const result = await phemeService.commissionMission(candidateId, normalizedPrompt);
      recentMissions.set(dedupeKey, { timestamp: now, result });
      return result;
    } catch (err: any) {
      logger.error('[Tools] Failed to commission research mission', { candidateId, companyOrTopic, error: err.message });
      return {
        error: `Failed to commission mission: ${err.message}`,
      };
    }
  },
  {
    name: 'commission_research_mission',
    description:
      'Dispatches Pheme to conduct an autonomous background research mission or deep-dive investigation on a company or industry topic.',
    schema: z.object({
      companyOrTopic: z
        .string()
        .describe('The company name or market intelligence topic to investigate (e.g. "Stripe", "FinOps tooling").'),
    }),
  }
);

export const distillArticleOrUrl = tool(
  async ({ url, textExcerpt }, config) => {
    const candidateId =
      config?.configurable?.thread_id || config?.configurable?.userId || 'default-candidate';

    try {
      const distillResult = await phemeService.distillInChatContent(candidateId, {
        url,
        textExcerpt,
      });

      if (distillResult?.takeaways && distillResult.takeaways.length > 0) {
        const formattedTakeaways = distillResult.takeaways
          .map((t) => `• ${t.insight} (Tactical Advice: ${t.tacticalApplication})`)
          .join('\n');

        return `[PHEME IN-CHAT DISTILLATION TAKEAWAYS]:\n${distillResult.summaryMessage}\n${formattedTakeaways}\n\nINSTRUCTION: Present these insights warmly and conversationally to the candidate, framing them around interview positioning and career strategy.`;
      }

      return distillResult?.summaryMessage || 'No actionable takeaways could be extracted from this content.';
    } catch (err: any) {
      logger.warn('[Tools] In-chat distillation failed', { candidateId, url, error: err.message });
      return `Failed to distill content: ${err.message}`;
    }
  },
  {
    name: 'distill_article_or_url',
    description:
      'Distills a web article URL or raw text snippet into actionable career insights, interview takeaways, and tactical market advice.',
    schema: z.object({
      url: z.string().url().optional().describe('Public HTTP/HTTPS URL of the article or post to analyze.'),
      textExcerpt: z.string().optional().describe('Raw text excerpt, snippet, or post body to analyze.'),
    }),
  }
);

export const lookupDossier = tool(
  async ({ entityOrTopic }, config) => {
    const candidateId =
      config?.configurable?.thread_id || config?.configurable?.userId || 'default-candidate';

    try {
      const matchingDossier = await phemeService.getDossierForTopicOrEntity(candidateId, entityOrTopic);

      if (!matchingDossier) {
        return `No research dossier currently exists for "${entityOrTopic}". Let the candidate know and offer to dispatch a research mission if they would like an investigation.`;
      }

      let formattedOutput = '';

      if (matchingDossier.isStale) {
        formattedOutput += `<STALE_DOSSIER_WARNING>
A research dossier for "${matchingDossier.topicOrEntity}" exists but is older than 30 days.
Proactively inform the candidate: "This dossier is older than 30 days — would you like me to re-investigate?" (FR-013)
</STALE_DOSSIER_WARNING>\n\n`;
      }

      formattedOutput += `<ACTIVE_DOSSIER_PLAYBOOK>
Target: "${matchingDossier.topicOrEntity}"
Executive Summary: ${matchingDossier.executiveSummary}
The Standard: ${matchingDossier.sections.standard.summary}
Modern Edge: ${matchingDossier.sections.modernEdge.summary}
Dated Traps: ${matchingDossier.sections.traps.summary}
Candidate Positioning: ${matchingDossier.sections.positioningPlaybook.summary}
Key Talking Points:
${matchingDossier.sections.positioningPlaybook.bulletPoints.map((b) => `- ${b}`).join('\n')}

PROGRESSIVE DISCLOSURE INSTRUCTION (FR-012):
Summarize the top 1-2 strategic takeaways in 2-3 concise sentences. Do not dump the entire dossier at once. Offer to explore specific sections if the candidate is interested.
</ACTIVE_DOSSIER_PLAYBOOK>`;

      return formattedOutput;
    } catch (err: any) {
      logger.warn('[Tools] Dossier lookup failed', { candidateId, entityOrTopic, error: err.message });
      return `Error looking up dossier for "${entityOrTopic}": ${err.message}`;
    }
  },
  {
    name: 'lookup_dossier',
    description:
      'Retrieves an existing Pheme intelligence dossier, executive briefing, or interview playbook for a specific company or market topic.',
    schema: z.object({
      entityOrTopic: z.string().describe('The name of the company or topic to look up (e.g. "Stripe", "FinOps").'),
    }),
  }
);

export const triggerJobDiscovery = tool(
  async ({ forceRun }, config) => {
    const candidateId =
      config?.configurable?.thread_id || config?.configurable?.userId || 'default-candidate';

    // Asynchronous non-blocking dispatch to avoid blowing conversational turn latency
    runJobDiscovery(candidateId, { forceRun: forceRun ?? true }).catch((err) => {
      logger.error('[Tools] Async Artemis job discovery failed', { candidateId, error: err.message });
    });

    return {
      status: 'queued',
      message:
        'I have dispatched Artemis to run an autonomous job discovery sweep across your target companies and ATS boards. New matching openings will appear directly in your Jobs board shortly.',
    };
  },
  {
    name: 'trigger_job_discovery',
    description:
      'Triggers Artemis to autonomously search for matching job openings across target ATS boards and neural search in the background.',
    schema: z.object({
      forceRun: z
        .boolean()
        .optional()
        .default(true)
        .describe('Whether to force a fresh sweep even if one already ran today.'),
    }),
  }
);

export const atlasTools = [
  commissionResearchMission,
  distillArticleOrUrl,
  lookupDossier,
  triggerJobDiscovery,
];
