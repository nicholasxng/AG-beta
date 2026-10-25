import 'dotenv/config';
import { getJevConfig } from '../src/server/config/env';
import {
  createTypeSafeClient,
  JevTimeoutError,
  TYPESAFE_SYSTEMONE_ENDPOINT,
  type JevEvaluationInput,
} from '../src/server/lib/jev/typesafeClient';
import { runSystem1Screening } from '../src/server/agents/job-finder/simulator';
import type { CandidateContextSnapshot, ListingCandidate } from '../src/server/agents/job-finder/types';

function buildLongDescription(baseText: string, minWords = 220): string {
  const filler =
    'We are seeking an experienced technical program leader to drive cross-functional AI data center infrastructure programs, partner with distributed engineering and hardware operations teams, manage critical-path cluster commissioning schedules, mitigate supply-chain and capacity risks, and deliver high-availability GPU compute platforms.';
  const words = baseText.split(/\s+/);
  while (words.length < minWords) {
    words.push(...filler.split(/\s+/));
  }
  return words.join(' ');
}

async function main() {
  console.log('====================================================');
  console.log('⚡ JEV SYSTEM 1 LIVE SMOKE TEST (@typesafe-ai/sdk)');
  console.log('====================================================\n');

  const config = getJevConfig();
  const smokeTimeoutMs = Number(process.env.JEV_SMOKE_TIMEOUT_MS) || 10000;

  if (!config.apiKey) {
    console.error('❌ JEV_API_KEY is missing or empty. Configure JEV_API_KEY in .env before running smoke:jev.');
    process.exit(1);
  }

  if (config.apiKeySource !== 'JEV_API_KEY') {
    console.error(
      `❌ Expected apiKeySource === "JEV_API_KEY", but got "${config.apiKeySource}". Ensure primary JEV_API_KEY is set in .env.`,
    );
    process.exit(1);
  }

  console.log(`🔑 Key Source:      ${config.apiKeySource} (verified)`);
  console.log(`🌐 Target Endpoint: ${TYPESAFE_SYSTEMONE_ENDPOINT}`);
  console.log(`🤖 Model Requested: ${config.model}`);
  console.log(`⏱️  Smoke Timeout:   ${smokeTimeoutMs}ms\n`);

  const sampleDescription = buildLongDescription(
    'Crusoe is seeking a Staff Technical Program Manager to coordinate AI data center construction, MEP commissioning, and multi-region GPU cluster deployment schedules across cloud infrastructure teams.',
  );

  const sampleInput: JevEvaluationInput = {
    jobId: 'smoke-crusoe-staff-tpm',
    state: {
      candidate: {
        targetDiscipline: 'Staff Technical Program Manager',
        location: { city: 'San Francisco', state: 'CA', country: 'USA', isRemote: true },
        compensationExpectations: { target: 220000, currency: 'USD' },
        resumeText:
          'STAFF TECHNICAL PROGRAM MANAGER\nLed multi-region cloud cluster provisioning, distributed infrastructure programs, and capacity governance at Stripe and Apple.',
        careerMemories: [
          {
            id: 'mem-smoke-1',
            memory: 'Delivered 10,000+ GPU cluster readiness and cross-functional infrastructure roadmaps.',
            confidence: 0.96,
          },
        ],
      },
      job: {
        title: 'Staff Technical Program Manager, AI Data Center Infrastructure',
        company: 'Crusoe',
        level: 'staff',
        location: { city: 'San Francisco', state: 'CA', country: 'USA', isRemote: false },
        publishedSalary: '$210,000 - $250,000',
        descriptionText: sampleDescription,
      },
    },
  };

  // Step 1: Cold direct SDK client evaluation
  console.log('🧪 [1/2] Executing cold createTypeSafeClient().evaluate() call...');
  const client = createTypeSafeClient({
    apiKey: config.apiKey,
    model: config.model,
    timeoutMs: smokeTimeoutMs,
  });

  const coldStart = Date.now();
  const coldRes = await client.evaluate(sampleInput);
  const coldLatencyMs = Date.now() - coldStart;

  console.log(`✅ [1/2] Cold call succeeded in ${coldLatencyMs}ms`);
  console.log(`   • Model Returned: ${coldRes.model ?? '(unspecified)'}`);
  console.log(`   • Token Usage:    ${JSON.stringify(coldRes.usage ?? {})}`);
  console.log(
    `   • Defensibility:  ${coldRes.answers.hiring_manager_defensibility.choice} (conf: ${coldRes.answers.hiring_manager_defensibility.confidence})`,
  );
  console.log(
    `   • Depth Score:    ${coldRes.answers.functional_depth_level.score} (conf: ${coldRes.answers.functional_depth_level.confidence})`,
  );
  console.log(`   • ATS Noul:       ${coldRes.answers.ats_keyword_vulnerability.noul}`);
  console.log(
    `   • Bridgeable Gap: ${coldRes.answers.bridgeable_gap_type.choice} (conf: ${coldRes.answers.bridgeable_gap_type.confidence})\n`,
  );

  // Step 2: Warm end-to-end runSystem1Screening call with strictLiveJev
  console.log('🧪 [2/2] Executing warm runSystem1Screening(..., { strictLiveJev: true })...');
  const sampleCandidate: ListingCandidate = {
    identityHash: 'smoke-live-crusoe-tpm',
    company: 'Crusoe',
    title: 'Staff Technical Program Manager, AI Data Center Infrastructure',
    normalizedTitle: 'staff technical program manager ai data center infrastructure',
    level: 'staff',
    url: 'https://boards.greenhouse.io/crusoe/jobs/999999',
    canonicalUrl: 'https://boards.greenhouse.io/crusoe/jobs/999999',
    location: { city: 'San Francisco', state: 'CA', country: 'USA', isRemote: false },
    descriptionText: sampleDescription,
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
    source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
  };

  const sampleContext: CandidateContextSnapshot = {
    candidateId: 'smoke-candidate',
    snapshotTimestamp: new Date().toISOString(),
    searchBrief: {
      schemaVersion: 2,
      targetJobs: {
        exampleRoleTitles: [{ text: 'Staff Technical Program Manager', provenance: 'user' }],
      },
      location: {
        mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }],
      },
    } as any,
    careerMemories: [
      {
        id: 'mem-smoke-1',
        memory: 'Delivered 10,000+ GPU cluster readiness and cross-functional infrastructure roadmaps.',
        confidence: 0.96,
      },
    ],
    resume: {
      role: 'Staff Technical Program Manager',
      company: 'Stripe',
      period: '2021 - Present',
      bullets: [
        'Led multi-region cloud cluster provisioning, distributed infrastructure programs, and capacity governance.',
        'Delivered 10,000+ GPU cluster readiness and cross-functional infrastructure roadmaps.',
      ],
    },
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    },
  };

  const warmStart = Date.now();
  const outcome = await runSystem1Screening(sampleCandidate, sampleContext, {
    strictLiveJev: true,
    timeoutMs: smokeTimeoutMs,
  });
  const warmLatencyMs = Date.now() - warmStart;

  if (outcome.evaluationMode !== 'full_jev' || outcome.needsResimulation !== false) {
    console.error(
      `❌ Expected evaluationMode === "full_jev" and needsResimulation === false, but got evaluationMode="${outcome.evaluationMode}", needsResimulation=${outcome.needsResimulation}`,
    );
    process.exit(1);
  }

  console.log(`✅ [2/2] Warm runSystem1Screening succeeded in ${warmLatencyMs}ms`);
  console.log(`   • Evaluation Mode:    ${outcome.evaluationMode}`);
  console.log(`   • Needs Resimulation: ${outcome.needsResimulation}`);
  console.log(`   • Substantive Score:  ${outcome.substantiveScore}/100`);
  console.log(`   • Verdict:            ${outcome.verdict}`);
  if (warmLatencyMs > 1500) {
    console.warn(
      `⚠️  Note: Warm latency (${warmLatencyMs}ms) exceeded default 1500ms SLA. Consider increasing JEV_TIMEOUT_MS if this persists.`,
    );
  }

  console.log('\n🎉 LIVE JEV SYSTEM 1 SMOKE TEST PASSED!');
}

main().catch((err: unknown) => {
  if (err instanceof JevTimeoutError || (err as { name?: string })?.name === 'JevTimeoutError') {
    console.error('⏱️  LIVE JEV SMOKE TIMEOUT:', (err as Error).message);
    process.exit(2);
  }
  console.error('❌ LIVE JEV SMOKE FAILED:', err);
  process.exit(1);
});
