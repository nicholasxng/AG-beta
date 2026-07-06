async function runTest() {
  console.log("Starting script...");
  
  const BASE_URL = "http://localhost:3000";
  
  // Create a new thread using /init
  const initRes = await fetch(`${BASE_URL}/api/onboarding/init`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({})
  });
  const initData = await initRes.json();
  const threadId = initData.thread_id;
  console.log("Thread created:", threadId);
  
  // Stream the initial AI message
  console.log("Streaming initial AI message...");
  const stream1Res = await fetch(`${BASE_URL}/api/onboarding/stream/${threadId}`);
  const stream1Text = await stream1Res.text();
  console.log("Stream 1 output:");
  console.log(stream1Text);
  
  // Send a user message
  console.log("Sending user message...");
  const msgRes = await fetch(`${BASE_URL}/api/onboarding/message/${threadId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Yes, that is accurate." })
  });
  console.log("Message response:", await msgRes.text());
  
  // Stream the AI response
  console.log("Streaming second AI message...");
  const stream2Res = await fetch(`${BASE_URL}/api/onboarding/stream/${threadId}`);
  const stream2Text = await stream2Res.text();
  console.log("Stream 2 output:");
  console.log(stream2Text);
}

runTest().catch(console.error);
