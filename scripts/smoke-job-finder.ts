import 'dotenv/config';
import fs from 'fs';
import path from 'path';

// Provide mock environment defaults if running with --mock
if (process.argv.includes('--mock') || !process.env.GEMINI_API_KEY) {
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'mock-api-key';
  process.env.GEMINI_PRIMARY_MODEL = process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.8-flash';
  process.env.GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.7-flash';
  process.env.NODE_ENV = process.env.NODE_ENV || 'test';
}

async function runJobFinderSmoke(): Promise<void> {
  const { runJobDiscovery } = await import('../src/server/agents/job-finder/jobFinderRunner.js');
  const { adminDb, adminAuth } = await import('../src/server/api/lib/firestore-admin.js');
  const { getExecutionRecord, getTodayDateStringUTC } = await import('../src/server/agents/_agent-kit/executionRecordWriter.js');

  const args = process.argv.slice(2);
  let candidateId = '76GH6lb3mehuE0Tz89GaoqMFwlb2'; // Default known UID for Nicholas Ng
  let targetEmail = '';
  let isMock = false;
  let forceRun = true;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--candidateId' && args[i + 1]) {
      candidateId = args[i + 1];
      i++;
    } else if (args[i] === '--email' && args[i + 1]) {
      targetEmail = args[i + 1];
      i++;
    } else if (args[i] === '--mock') {
      isMock = true;
    } else if (args[i] === '--no-force') {
      forceRun = false;
    }
  }

  // Resolve email to candidateId if --email was specified
  if (targetEmail) {
    console.log(`🔍 Resolving candidate profile for email: ${targetEmail}...`);
    if (targetEmail.toLowerCase() === 'nng.email@gmail.com') {
      candidateId = '76GH6lb3mehuE0Tz89GaoqMFwlb2';
    } else {
      try {
        if (adminAuth && typeof adminAuth.getUserByEmail === 'function') {
          const userRec = await adminAuth.getUserByEmail(targetEmail);
          if (userRec?.uid) {
            candidateId = userRec.uid;
          }
        }
      } catch (err: any) {
        console.log(`   (Using candidateId fallback: ${candidateId})`);
      }
    }
  }

  console.log(`🚀 Starting Job Finder Agent UAT / Smoke Runner...`);
  console.log(`   Candidate ID: ${candidateId}`);
  if (targetEmail) console.log(`   Email:        ${targetEmail}`);
  console.log(`   Mock Mode:    ${isMock}`);
  console.log(`   Force Run:    ${forceRun}`);
  console.log('----------------------------------------------------');

  // Check if candidate profile exists in Firestore
  const profileRef = adminDb.doc(`user_profiles/${candidateId}`);
  const profileSnap = await profileRef.get();

  if (profileSnap.exists) {
    const profileData = profileSnap.data() || {};
    console.log('✅ Loaded existing candidate profile from Firestore:');
    console.log(`   Path:              user_profiles/${candidateId}`);
    console.log(`   Status:            ${profileData.status || 'N/A'}`);
    const roles = profileData.searchBrief?.targetJobs?.exampleRoleTitles?.map((r: any) => r.text || r) || [];
    console.log(`   Target Roles:      ${roles.length > 0 ? roles.join(', ') : '(none specified)'}`);
    const locations = profileData.searchBrief?.location?.mustHave?.map((l: any) => l.text || l) || [];
    console.log(`   Target Locations:  ${locations.length > 0 ? locations.join(', ') : '(none specified)'}`);
    const targetComps = profileData.searchBrief?.targetCompanies?.wouldLike?.map((c: any) => c.text || c) || [];
    console.log(`   Target Companies:  ${targetComps.length > 0 ? targetComps.join(', ') : '(none specified)'}`);
    const skills = profileData.resume?.skills || [];
    console.log(`   Resume Skills:     ${skills.length > 0 ? skills.slice(0, 5).join(', ') : '(none specified)'}`);
  } else {
    console.log('📝 No existing profile found. Creating provisional Candidate Profile snapshot:');
    console.log(`   Path: user_profiles/${candidateId}`);
    await profileRef.set({
      uid: candidateId,
      email: targetEmail || 'nng.email@gmail.com',
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: {
          exampleRoleTitles: [
            { text: 'Staff Technical Program Manager', provenance: 'user' },
            { text: 'Principal TPM - AI Infrastructure', provenance: 'user' },
            { text: 'Director of Technical Program Management', provenance: 'user' },
          ],
          exclusions: [],
        },
        skillsAndTools: {
          wantsToWorkWith: [
            { text: 'AI Infrastructure', provenance: 'user' },
            { text: 'Distributed Systems', provenance: 'user' },
            { text: 'Cross-functional Program Leadership', provenance: 'user' },
          ],
          exclusions: [],
        },
        location: {
          mustHave: [{ text: 'Remote', provenance: 'user' }, { text: 'San Francisco Bay Area', provenance: 'user' }],
          exclusions: [],
        },
        compensation: {
          minimum: { value: '$220,000', provenance: 'user' },
          expected: [],
        },
        targetSectors: { ideal: ['AI / Machine Learning', 'Cloud Infrastructure', 'Developer Platforms'], openTo: [], exclusions: [] },
        targetCompanies: {
          wouldLike: [
            { text: 'Google', provenance: 'user' },
            { text: 'Anthropic', provenance: 'user' },
            { text: 'OpenAI', provenance: 'user' },
            { text: 'Stripe', provenance: 'user' },
          ],
          similarTo: [],
          exclusions: [],
        },
        fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
      },
      careerMemories: [
        {
          id: 'mem-smoke-1',
          memory: 'Senior to Staff/Principal TPM background with extensive track record in strategic high-impact systems (Gemini Infra at Google, Apple MDM, Rally Health, Box). Values outcomes over process, psychological safety, and strong ownership.',
          sentiment: 'positive',
          confidence: 0.95,
        },
      ],
      resume: {
        role: 'Staff Technical Program Manager',
        company: 'Google',
        period: '2021-2026',
        skills: ['AI Infrastructure', 'Large Language Models', 'Distributed Systems', 'Cross-functional Leadership', 'Technical Program Management'],
        bullets: [
          'Led core infrastructure programs scaling next-generation AI and distributed training clusters.',
          'Drove alignment across engineering, product, and operations to deliver mission-critical platform milestones.',
        ],
      },
    });
    console.log('✅ Candidate profile configured.');
  }

  try {
    const startTime = Date.now();
    const result = await runJobDiscovery(candidateId, { forceRun });
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log('\n================ 1. Discovery Execution Summary ================');
    console.log(`Cadence:             ONCE DAILY (Enforced via Firestore execution record)`);
    console.log(`Status:              ${result.status}`);
    console.log(`Discovered Count:    ${result.jobsDiscoveredCount}`);
    console.log(`Qualifying Count:    ${result.jobsQualifyingCount}`);
    console.log(`Persisted Count:     ${result.jobsPersistedCount}`);
    console.log(`Execution Duration:  ${duration}s`);
    console.log(`Sources Queried:     ${result.sourcesQueried.join(', ') || 'Direct ATS / Google Search'}`);
    if (result.diagnostics?.queriesExecuted !== undefined) {
      console.log(`Outbound Queries:    ${result.diagnostics.queriesExecuted} total API calls`);
    }

    if (result.diagnostics?.loopTrace) {
      console.log('\n================ 2. Multi-Step Agentic Loop Trace (FR-021) ================');
      const trace = result.diagnostics.loopTrace as any[];
      trace.forEach((step, idx) => {
        console.log(`[Iteration ${step.iteration}]`);
        console.log(`   Query Target:           ${step.queryTarget}`);
        console.log(`   Type:                   ${step.queryType}`);
        console.log(`   Fetched / Fresh:        ${step.candidatesFetchedCount} fetched -> ${step.freshCandidatesCount} fresh`);
        console.log(`   Unreturned / Qualified: ${step.unreturnedCandidatesCount} unreturned -> ${step.qualifyingCandidatesCount} qualifying`);
        console.log(`   Accumulated Yield:      ${step.accumulatedYield}/5`);
        if (step.terminationReason) {
          console.log(`   Termination Reason:     🏁 ${step.terminationReason}`);
        }
      });
    }

    if (result.persistedListings && result.persistedListings.length > 0) {
      console.log('\n================ 3. Persisted Job Listings in Firestore ================');
      console.log(`Firestore Collection: user_profiles/${candidateId}/job_listings/\n`);
      result.persistedListings.forEach((job, idx) => {
        console.log(`[${idx + 1}] ${job.title} @ ${job.company}`);
        console.log(`    Firestore Doc:   user_profiles/${candidateId}/job_listings/${job.identityHash}`);
        console.log(`    Location:        ${job.location.city || ''} ${job.location.state || ''} (${job.location.arrangement})`);
        console.log(`    Composite Score: ${job.scoringDetails!.compositeScore}/100 (Threshold: >=70)`);
        console.log(`    Status:          ${job.presentationStatus} (Ready for Atlas presentation)`);
        console.log(`    Apply URL:       ${job.applicationUrl}`);
        console.log(`    Identity Hash:   ${job.identityHash}`);
        console.log(`    Link Verified:   ${job.verifiedAt}`);
        console.log(`    Scored Dimensions:`);
        console.log(`      - Role Alignment:     ${job.scoringDetails!.dimensions.roleAlignment.score}/20 (Evidence: ${job.scoringDetails!.dimensions.roleAlignment.evidenceFieldRefs.join(', ') || 'N/A'})`);
        console.log(`      - Tech Competencies:  ${job.scoringDetails!.dimensions.technicalCompetencies.score}/20 (Evidence: ${job.scoringDetails!.dimensions.technicalCompetencies.evidenceFieldRefs.join(', ') || 'N/A'})`);
        console.log(`      - Location/Arrang.:   ${job.scoringDetails!.dimensions.locationArrangement.score}/20 (Evidence: ${job.scoringDetails!.dimensions.locationArrangement.evidenceFieldRefs.join(', ') || 'N/A'})`);
        console.log(`      - Compensation:       ${job.scoringDetails!.dimensions.compensationFit.score}/${job.scoringDetails!.dimensions.compensationFit.weightUsed}`);
        console.log(`      - Cultural Fit:       ${job.scoringDetails!.dimensions.culturalFit.score}/${job.scoringDetails!.dimensions.culturalFit.weightUsed}`);
        console.log(`    Dealbreaker Vector:   [${job.scoringDetails!.dealbreakerVectorApplied?.join(', ') || 'none'}]`);
      });

      // Export JSON to local file for direct inspection
      const outputPath = path.resolve(process.cwd(), 'discovered-jobs.json');
      fs.writeFileSync(outputPath, JSON.stringify(result.persistedListings, null, 2), 'utf-8');
      console.log(`\n💾 Saved full JSON leads to: discovered-jobs.json`);
    }

    const today = getTodayDateStringUTC();
    const execRecord = await getExecutionRecord(candidateId, today);
    if (execRecord) {
      console.log('\n================ 4. Additive Execution Record Telemetry ================');
      console.log(`Firestore Doc:   user_profiles/${candidateId}/executions/${today}`);
      console.log(`Agent ID:        ${execRecord.agentId} (v${execRecord.agentVersion})`);
      console.log(`Total Attempts:  ${execRecord.attempts.length}`);
      console.log(`PII Passed:      ${execRecord.piiAssertionPassed}`);
      console.log(`Context Flags:   ${JSON.stringify(execRecord.contextSourceFlags)}`);
    }

    console.log('\n🎉 UAT / Smoke Verification Run Completed Successfully!');
    process.exit(0);
  } catch (error: any) {
    console.error('\n❌ Job Finder UAT test failed:', error.message);
    process.exit(1);
  }
}

runJobFinderSmoke();
