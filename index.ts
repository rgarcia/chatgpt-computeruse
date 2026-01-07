import Kernel from "@onkernel/sdk";
import * as fs from "fs";
import * as path from "path";

// Configuration
const KERNEL_API_KEY = process.env.KERNEL_API_KEY;
const BROWSER_TIMEOUT_SECONDS = 300; // 5 minutes
const SCREENSHOT_DIR = "./screenshots";
const MOUSE_COORDINATES_EXTENSION = "mouse-coordinates";

// The mouse coordinates extension displays coordinates relative to the browser viewport,
// but the Kernel API uses screen/display coordinates. Based on observed behavior:
// When we click at screen y=362, the extension shows viewport y=275
// So the offset is: 362 - 275 = 87 pixels
const VIEWPORT_Y_OFFSET = 87;

// Helper to sleep
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Helper to convert viewport coordinates to screen coordinates
function viewportToScreen(x: number, y: number): { x: number; y: number } {
  return { x, y: y + VIEWPORT_Y_OFFSET };
}

// Helper to save screenshot
async function saveScreenshot(
  client: Kernel,
  sessionId: string,
  name: string
): Promise<string> {
  const response = await client.browsers.computer.captureScreenshot(sessionId);
  const buffer = Buffer.from(await response.arrayBuffer());
  const filepath = path.join(SCREENSHOT_DIR, `${name}.png`);
  fs.writeFileSync(filepath, buffer);
  console.log(`Saved screenshot: ${filepath}`);
  return filepath;
}

// Playwright code to wait for streaming to complete and extract the response
const EXTRACT_RESPONSE_CODE = `
  // Wait for the stop streaming button to disappear (indicating response is complete)
  const stopButton = page.locator('button[aria-label="Stop streaming"]');
  
  // Wait up to 120 seconds for streaming to complete
  try {
    await stopButton.waitFor({ state: 'hidden', timeout: 120000 });
  } catch (e) {
    // Button might already be hidden, that's fine
  }
  
  // Small delay to ensure DOM is fully updated
  await page.waitForTimeout(500);
  
  // Extract the assistant's response
  const el = await page.$('div[data-message-author-role="assistant"]');
  const text = el ? await el.textContent() : null;
  
  return { text };
`;

async function main() {
  if (!KERNEL_API_KEY) {
    console.error("Error: KERNEL_API_KEY environment variable is required");
    process.exit(1);
  }

  // Ensure screenshot directory exists
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }

  const client = new Kernel({
    apiKey: KERNEL_API_KEY,
    environment: "production",
  });

  let sessionId: string | null = null;

  try {
    // Step 1: Create browser with stealth mode, 5-minute timeout, and mouse coordinates extension
    console.log("Creating browser session...");
    const browser = await client.browsers.create({
      stealth: true,
      timeout_seconds: BROWSER_TIMEOUT_SECONDS,
      viewport: { width: 1920, height: 1080 },
      extensions: [{ name: MOUSE_COORDINATES_EXTENSION }],
    });

    sessionId = browser.session_id;
    console.log(`Browser created: ${sessionId}`);
    console.log(`Live view: ${browser.browser_live_view_url}`);

    // Start recording a replay
    console.log("Starting replay recording...");
    const replay = await client.browsers.replays.start(sessionId);
    const replayId = replay.replay_id;
    console.log(`Replay started: ${replayId}`);
    console.log(`Replay view URL: ${replay.replay_view_url}`);

    // Wait for browser to fully initialize
    await sleep(3000);

    await saveScreenshot(client, sessionId, "01-initial");

    // Step 2: Close the extension tab using Ctrl+W
    console.log("Closing extension tab...");
    await client.browsers.computer.pressKey(sessionId, {
      keys: ["ctrl+w"],
    });
    await sleep(1000);

    await saveScreenshot(client, sessionId, "02-extension-tab-closed");

    // Step 3: Navigate to chatgpt.com using address bar
    // Address bar is in browser chrome, around screen y=33
    console.log("Navigating to chatgpt.com...");
    await client.browsers.computer.clickMouse(sessionId, { x: 500, y: 33 });
    await sleep(500);

    await client.browsers.computer.typeText(sessionId, {
      text: "chatgpt.com",
    });
    await sleep(500);

    await saveScreenshot(client, sessionId, "03-url-typed");

    await client.browsers.computer.pressKey(sessionId, { keys: ["Return"] });

    // Wait for ChatGPT to load
    console.log("Waiting for ChatGPT to load...");
    await sleep(6000);

    await saveScreenshot(client, sessionId, "04-chatgpt-loaded");

    // Step 4: Click on the input field
    // Viewport coordinates for input field: approximately x=512, y=282
    console.log("Clicking on input field...");
    const inputPos = viewportToScreen(512, 282);
    console.log(`  Input field screen coordinates: x=${inputPos.x}, y=${inputPos.y}`);
    await client.browsers.computer.clickMouse(sessionId, inputPos);
    await sleep(1000);

    await saveScreenshot(client, sessionId, "05-after-input-click");

    // Step 5: Type a query (long query that requires waiting)
    const query = "Give me a 500 word summary of War and Peace";
    console.log(`Typing query: "${query}"`);
    await client.browsers.computer.typeText(sessionId, { text: query });
    await sleep(1000);

    await saveScreenshot(client, sessionId, "06-query-typed");

    // Step 6: Click on the "Search" option to enable web search
    // Viewport coordinates from extension: x=733, y=488
    console.log("Clicking on Search option to enable web search...");
    const searchPos = viewportToScreen(733, 488);
    console.log(`  Search button screen coordinates: x=${searchPos.x}, y=${searchPos.y}`);
    await client.browsers.computer.clickMouse(sessionId, searchPos);
    await sleep(1000);

    await saveScreenshot(client, sessionId, "07-after-search-click");

    // Step 7: Click on send button using coordinates
    // Viewport coordinates from extension: x=1316, y=489
    console.log("Clicking send button...");
    const sendPos = viewportToScreen(1316, 489);
    console.log(`  Send button screen coordinates: x=${sendPos.x}, y=${sendPos.y}`);
    await client.browsers.computer.clickMouse(sessionId, sendPos);
    await sleep(1000);

    await saveScreenshot(client, sessionId, "08-after-send-click");

    // Step 8: Use Playwright to wait for streaming to complete and extract response
    console.log("Waiting for ChatGPT to finish streaming response...");
    const playwrightResult = await client.browsers.playwright.execute(sessionId, {
      code: EXTRACT_RESPONSE_CODE,
      timeout_sec: 180, // 3 minutes max for long responses
    });

    await saveScreenshot(client, sessionId, "09-response-complete");

    if (playwrightResult.success && playwrightResult.result) {
      const result = playwrightResult.result as { text: string | null };
      if (result.text) {
        console.log("\n--- ChatGPT Response ---");
        console.log(result.text);
        console.log("--- End Response ---\n");
      } else {
        console.log("No response text found");
      }
    } else {
      console.error("Failed to extract response:", playwrightResult.error);
    }

    // Stop the replay recording
    console.log("Stopping replay recording...");
    await client.browsers.replays.stop(replayId, { id: sessionId });
    console.log("Replay recording stopped");

    // Get the replay info to show the URL
    const replays = await client.browsers.replays.list(sessionId);
    const finishedReplay = replays.find((r) => r.replay_id === replayId);
    if (finishedReplay?.replay_view_url) {
      console.log(`\nReplay URL: ${finishedReplay.replay_view_url}\n`);
    }

    console.log("Script completed successfully");
    console.log(`Screenshots saved to: ${path.resolve(SCREENSHOT_DIR)}`);
  } catch (error) {
    console.error("Error:", error);

    // Try to take an error screenshot
    if (sessionId) {
      try {
        await saveScreenshot(client, sessionId, "error-screenshot");
      } catch (screenshotError) {
        console.error("Failed to take error screenshot:", screenshotError);
      }
    }

    throw error;
  } finally {
    // Clean up: delete the browser session
    if (sessionId) {
      console.log("Cleaning up browser session...");
      try {
        await client.browsers.deleteByID(sessionId);
        console.log("Browser session deleted");
      } catch (deleteError) {
        console.error("Failed to delete browser session:", deleteError);
      }
    }
  }
}

main().catch(console.error);
