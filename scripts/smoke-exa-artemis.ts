import 'dotenv/config';
import { executeExaDiscovery } from '../src/server/agents/job-finder/adapters/exaAdapter';
import { evaluateDealbreakers } from '../src/server/agents/job-finder/dealbreakerFilter';
import { checkLinkStatus } from '../src/server/lib/link_checker';
import { CandidateContextSnapshot } from '../src/server/agents/job-finder/types';

async function main() {
  console.log('====================================================');
  console.log('🏹 ARTEMIS POC: LIVE EXA NEURAL DISCOVERY');
  console.log('====================================================\n');

  if (!process.env.EXA_API_KEY) {
    console.error('❌ EXA_API_KEY is not set in environment or .env file.');
    process.exit(1);
  }

  // 1. Build Candidate Context Snapshot for Nick (Senior/Staff TPM)
  const contextSnapshot: CandidateContextSnapshot = {
    candidateId: 'user-nicholas-ng',
    snapshotTimestamp: new Date().toISOString(),
    searchBrief: {
      schemaVersion: 2,
      targetJobs: {
        exampleRoleTitles: [
          { text: 'Senior Technical Program Manager', provenance: 'user' },
          { text: 'Staff Technical Program Manager', provenance: 'user' },
          { text: 'Technical Program Manager, Product Delivery', provenance: 'user' },
        ],
        levelFloor: { value: 'Senior', provenance: 'user' },
        exclusions: [{ text: 'Junior', provenance: 'user' }, { text: 'Entry Level', provenance: 'user' }],
      },
      location: {
        mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }, { text: 'Remote', provenance: 'user' }],
        wouldLike: [{ text: 'Bay Area', provenance: 'user' }],
        exclusions: [{ text: 'Relocation required outside USA', provenance: 'user' }],
      },
      skillsAndTools: {
        wantsToWorkWith: [
          { text: 'Product Delivery', provenance: 'user' },
          { text: 'SDLC', provenance: 'user' },
          { text: 'AI / LLM Integration', provenance: 'user' },
          { text: 'Cross-functional Execution', provenance: 'user' },
        ],
        exclusions: [{ text: 'Pure infrastructure with zero customer impact', provenance: 'user' }],
      },
      targetCompanies: {
        similarTo: [
          { text: 'Airbnb', provenance: 'user' },
          { text: 'Uber', provenance: 'user' },
          { text: 'Stripe', provenance: 'user' },
          { text: 'OpenAI', provenance: 'user' },
        ],
        wouldLike: [],
        exclusions: [],
      },
      targetSectors: {
        ideal: [{ text: 'Consumer Tech', provenance: 'user' }, { text: 'AI & Developer Platforms', provenance: 'user' }],
        openTo: [],
        exclusions: [],
      },
      compensation: {
        minimum: { value: '$190,000', provenance: 'user' },
        expected: [],
      },
      fitCalibration: {
        excellent: [],
        good: [],
        borderline: [],
        notAFit: [],
      },
    } as any,
    careerMemories: [
      {
        id: 'mem-1',
        memory: '20+ years of technical program management across Apple, King, Rally, and Machine Zone.',
        confidence: 0.95,
      },
      {
        id: 'mem-2',
        memory: 'Recently completed technical sabbatical focusing on modern AI agents and LLM application architectures.',
        confidence: 0.95,
      },
      {
        id: 'mem-3',
        memory: 'Prefers high-autonomy environments with clear product delivery and roadmap ownership.',
        confidence: 0.9,
      },
    ],
    resume: {
      role: 'Staff Technical Program Manager',
      company: 'Apple / King / Tech Startups',
      period: '2004 - Present',
      bullets: [
        'Led zero-to-one product launches across mobile, web, and platform ecosystems.',
        'Bridged engineering, product, UX, and executive leadership to ship high-impact features.',
      ],
    },
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    },
  };

  console.log('📋 Candidate Profile:');
  console.log(`   • Target Roles: Senior/Staff TPM (Product Delivery)`);
  console.log(`   • Target Locations: San Francisco, Bay Area, Remote`);
  console.log(`   • Target Focus: AI, Product Delivery, SDLC, High-growth Tech\n`);

  // 2. Step 1: Neural Discovery via Exa across ATS boards
  console.log('🔍 [1/4] Querying Exa Neural Search across Greenhouse, Lever, Ashby, Workable boards (Last 30 Days)...');
  const candidates = await executeExaDiscovery(
    ['Senior Technical Program Manager', 'Staff Technical Program Manager', 'TPM Product Delivery'],
    ['San Francisco, CA', 'Remote'],
    contextSnapshot,
    { numResults: 10, daysBack: 30 }
  );

  console.log(`✅ Ingested ${candidates.length} candidate postings from Exa.`);
  candidates.forEach((c, i) => {
    console.log(`   ${i + 1}. [${c.company}] ${c.title} (${c.level || 'unspecified'}) - ${c.url}`);
  });
  console.log('');

  if (candidates.length === 0) {
    console.log('⚠️ No listings returned. Exiting.');
    return;
  }

  // 3. Step 2: Link Liveness Pre-Check
  console.log('🌐 [2/4] Pre-checking link liveness (discarding dead links & 404s)...');
  const liveCandidates = [];
  for (const cand of candidates) {
    const status = await checkLinkStatus(cand.url);
    if (status.active) {
      liveCandidates.push(cand);
      console.log(`   ✓ LIVE: [${cand.company}] ${cand.title}`);
    } else {
      console.log(`   ✗ DEAD/INACTIVE: [${cand.company}] ${cand.title} (${status.error || status.status})`);
    }
  }
  console.log(`✅ ${liveCandidates.length}/${candidates.length} links active.\n`);

  // 4. Step 3: Deterministic Dealbreaker Filtering (Zero LLM cost)
  console.log('🛡️ [3/4] Applying Deterministic Dealbreaker Gate...');
  const survivors = liveCandidates.filter((cand) => {
    const result = evaluateDealbreakers(cand, contextSnapshot);
    if (result.isViolated) {
      console.log(`   ✗ REJECTED: [${cand.company}] ${cand.title} (${result.violations.join('; ')})`);
      return false;
    }
    return true;
  });
  console.log(`✅ ${survivors.length}/${liveCandidates.length} passed dealbreaker filter.\n`);

  if (survivors.length === 0) {
    console.log('⚠️ No candidates survived dealbreakers. Exiting.');
    return;
  }

  console.log(`\n====================================================`);
  console.log(`🏆 ARTEMIS DISCOVERY RESULTS (${survivors.length} Survivors)`);
  console.log(`====================================================\n`);

  survivors.forEach((job, idx) => {
    const locStr = `${job.location?.city || ''}${job.location?.state ? ', ' + job.location.state : ''}${job.location?.isRemote ? ' (Remote)' : ''}`;
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`#${idx + 1} | [${job.company}] ${job.title}`);
    console.log(`📍 Location: ${locStr || 'Unspecified'} | Level: ${job.level || 'unspecified'}`);
    console.log(`🔗 Link: ${job.url}`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
  });

  console.log('Scoring is Jev\'s job (`src/server/lib/jev`, `simulator.ts`); this smoke covers discovery only.');
}

main().catch((err) => {
  console.error('❌ Fatal error running Artemis Exa POC:', err);
  process.exit(1);
});
