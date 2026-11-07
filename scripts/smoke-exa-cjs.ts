import { resolveExaConstructor } from '../src/server/lib/search/exaClient';

const ExaConstructor = resolveExaConstructor();
if (typeof ExaConstructor !== 'function') {
  console.error('❌ Exa constructor resolution failed:', typeof ExaConstructor);
  process.exit(1);
}

const client = new ExaConstructor('smoke-test-key');
if (!client || typeof client.searchAndContents !== 'function') {
  console.error('❌ Exa client did not expose searchAndContents');
  process.exit(1);
}

console.log('✅ Exa CJS constructor resolution OK');
