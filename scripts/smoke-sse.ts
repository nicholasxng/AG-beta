import http from 'http';

interface InitResponse {
  thread_id?: string;
  error?: string;
}

async function runSseSmokeTest(): Promise<void> {
  const host = process.env.SERVER_HOST || 'localhost';
  const port = parseInt(process.env.PORT || '3000', 10);

  console.log(`📡 Connecting to local Express server at http://${host}:${port}...`);

  const initData = JSON.stringify({ intent: 'Smoke test SSE connection' });

  const options: http.RequestOptions = {
    hostname: host,
    port: port,
    path: '/api/onboarding/init',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(initData),
    },
  };

  const req = http.request(options, (res) => {
    let rawData = '';

    res.on('data', (chunk) => {
      rawData += chunk;
    });

    res.on('end', () => {
      try {
        const parsed: InitResponse = JSON.parse(rawData);
        const threadId = parsed.thread_id;

        if (!threadId) {
          console.error('❌ Failed to retrieve thread_id from /api/onboarding/init:', rawData);
          process.exit(1);
        }

        console.log(`✅ Initialized thread session: ${threadId}`);
        console.log('🌊 Listening to SSE stream...');
        console.time('⏱️  Time to First Chunk');
        console.time('⏱️  Total Stream Duration');

        let receivedFirstChunk = false;

        const sseReq = http.request(
          {
            hostname: host,
            port: port,
            path: `/api/onboarding/stream/${threadId}`,
            method: 'GET',
          },
          (sseRes) => {
            sseRes.on('data', (chunk: Buffer) => {
              const text = chunk.toString();

              if (!receivedFirstChunk && text.includes('"type":"chunk"')) {
                receivedFirstChunk = true;
                console.timeLog('⏱️  Time to First Chunk');
              }

              if (text.includes('"type":"done"') || text.includes('"type":"error"')) {
                console.timeEnd('⏱️  Total Stream Duration');
                console.log('✅ SSE Stream completed successfully.');
                process.exit(0);
              }
            });

            sseRes.on('error', (err) => {
              console.error('❌ SSE Stream error:', err.message);
              process.exit(1);
            });
          },
        );

        sseReq.end();
      } catch (err: unknown) {
        const error = err as Error;
        console.error('❌ Failed to parse response JSON:', error.message);
        process.exit(1);
      }
    });
  });

  req.on('error', (err) => {
    console.error(
      `❌ Could not connect to Express server on http://${host}:${port}. Ensure server is running!`,
      err.message,
    );
    process.exit(1);
  });

  req.write(initData);
  req.end();
}

runSseSmokeTest();
