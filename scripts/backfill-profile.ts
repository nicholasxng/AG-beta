import 'dotenv/config';
import { readProfileFromCheckpoint } from '../src/server/api/lib/profileCheckpoint.js';
import { persistProfileSnapshot } from '../src/server/api/lib/profilePersistence.js';

/**
 * Backfills a completed onboarding profile from the LangGraph checkpoint into
 * the `user_profiles` read model used by Artemis.
 *
 * Usage:
 *   npx tsx scripts/backfill-profile.ts <uid> [--scan]
 *
 * This script intentionally does not reset execution records or release a
 * discovery lock. Use `forceRun: true` (the `--scan` flag) to bypass the
 * 24-hour guard, and let an active lock expire or release it explicitly with
 * the current lockId if you know the holder is dead.
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const uid = args.find((arg) => !arg.startsWith('--'));
  const shouldScan = args.includes('--scan');

  if (!uid) {
    console.error('Usage: npx tsx scripts/backfill-profile.ts <uid> [--scan]');
    process.exitCode = 1;
    return;
  }

  console.log(`\n🔧 Backfilling profile for ${uid}`);
  const snapshot = await readProfileFromCheckpoint(uid);
  if (!snapshot?.profile?.searchBrief) {
    console.error('❌ No completed profile with a searchBrief found in checkpoints/' + uid);
    process.exitCode = 1;
    return;
  }

  console.log(`   Checkpoint status: ${snapshot.profile.status || 'unknown'}`);
  console.log(`   Resume text:       ${snapshot.resumeText ? `${snapshot.resumeText.length} chars` : 'none'}`);

  const persisted = await persistProfileSnapshot(uid, snapshot.profile, {
    resumeText: snapshot.resumeText,
    source: 'backfill-script',
  });
  if (!persisted) {
    console.error('❌ Failed to persist profile snapshot');
    process.exitCode = 1;
    return;
  }

  console.log('✅ Profile snapshot persisted to user_profiles/' + uid);

  if (shouldScan) {
    console.log('\n🚀 Starting forced discovery scan...');
    const { runJobDiscovery } = await import('../src/server/agents/job-finder/jobFinderRunner.js');
    const result = await runJobDiscovery(uid, { forceRun: true });
    console.log(
      JSON.stringify(
        {
          status: result.status,
          discovered: result.jobsDiscoveredCount,
          qualifying: result.jobsQualifyingCount,
          persisted: result.jobsPersistedCount,
          contextSourceFlags: result.contextSourceFlags,
          diagnostics: result.diagnostics,
        },
        null,
        2,
      ),
    );
  }
}

main().catch((err) => {
  console.error('❌ Backfill failed:', err);
  process.exitCode = 1;
});
