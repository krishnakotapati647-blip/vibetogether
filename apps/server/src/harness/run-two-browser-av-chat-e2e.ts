/// <reference lib="dom" />
import { httpServer } from '../index.js';
import puppeteer, { Browser, BrowserContext, Page } from 'puppeteer-core';
import { spawn, ChildProcess } from 'child_process';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const API_PORT = 4000;
const WEB_PORT = 3000;
const API_URL = `http://localhost:${API_PORT}`;
const WEB_URL = `http://localhost:${WEB_PORT}`;

interface E2EResult {
  name: string;
  passed: boolean;
  details: string;
}

const results: E2EResult[] = [];

function record(name: string, passed: boolean, details: string) {
  results.push({ name, passed, details });
  console.log(`${passed ? '✅ PASS' : '❌ FAIL'}: ${name} — ${details}`);
}

async function waitForHttp(url: string, timeoutMs = 25000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function getGuest(displayName: string) {
  const res = await fetch(`${API_URL}/api/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  return (await res.json()) as { token: string; user: { id: string; name: string; isGuest: boolean } };
}

async function openRoomPage(context: BrowserContext, token: string, user: any, roomId: string): Promise<Page> {
  const page = await context.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' });
  await page.evaluate(
    (tok, usr) => {
      localStorage.setItem('vt_token', tok);
      localStorage.setItem('vt_user', JSON.stringify(usr));
    },
    token,
    user
  );
  await page.goto(`${WEB_URL}/room/${roomId}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1', { timeout: 15000 });
  return page;
}

async function run() {
  console.log('=== TWO-BROWSER E2E VERIFICATION (CHROME + NEXT.JS + LIVEKIT + CHAT) ===\n');
  let nextProc: ChildProcess | null = null;
  let browser: Browser | null = null;

  try {
    const apiOk = await waitForHttp(`${API_URL}/api/health`, 10000);
    if (!apiOk) throw new Error('API server not reachable on port 4000');

    const webDir = path.resolve(process.cwd(), '../web');
    nextProc = spawn('npx.cmd', ['next', 'start', '-p', String(WEB_PORT)], {
      cwd: webDir,
      shell: true,
      stdio: 'pipe',
    });

    const webOk = await waitForHttp(WEB_URL, 25000);
    if (!webOk) throw new Error('Next.js web server failed to start on port 3000');

    browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });

    const ctxA = await browser.createBrowserContext();
    const ctxB = await browser.createBrowserContext();

    const userA = await getGuest('PersonA');
    const userB = await getGuest('PersonB');

    const createRes = await fetch(`${API_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({ name: 'E2E Watch Party', visibility: 'PRIVATE', controlMode: 'EVERYONE' }),
    });
    const room = (await createRes.json()) as { publicId: string };
    const roomId = room.publicId;

    const pageA = await openRoomPage(ctxA, userA.token, userA.user, roomId);
    const pageB = await openRoomPage(ctxB, userB.token, userB.user, roomId);

    // Wait for both sockets & LiveKit to connect
    await new Promise((r) => setTimeout(r, 4000));

    const lkTextA = await pageA.evaluate(() => document.body.innerText);
    const lkConnected = lkTextA.includes('Live Party Call (2 Connected)');
    record('LiveKit 2-User Call Connected', lkConnected, lkConnected ? 'Both users connected to LiveKit room' : 'LiveKit did not reach 2 Connected state');

    // 1. Two-way Camera Test (A -> B and B -> A)
    await pageA.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Cam Off'));
      btn?.click();
    });
    await pageB.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Cam Off'));
      btn?.click();
    });
    await new Promise((r) => setTimeout(r, 3500));

    const camCheckA = await pageA.evaluate((bId) => {
      const remoteTile = document.querySelector(`[data-remote-participant="${bId}"] video`) as HTMLVideoElement | null;
      return {
        exists: !!remoteTile,
        readyState: remoteTile?.readyState ?? 0,
        videoWidth: remoteTile?.videoWidth ?? 0,
      };
    }, userB.user.id);

    const camCheckB = await pageB.evaluate((aId) => {
      const remoteTile = document.querySelector(`[data-remote-participant="${aId}"] video`) as HTMLVideoElement | null;
      return {
        exists: !!remoteTile,
        readyState: remoteTile?.readyState ?? 0,
        videoWidth: remoteTile?.videoWidth ?? 0,
      };
    }, userA.user.id);

    record(
      'Two-Way Camera (A -> B & B -> A)',
      camCheckA.videoWidth > 0 && camCheckB.videoWidth > 0,
      `A sees B width=${camCheckA.videoWidth}, B sees A width=${camCheckB.videoWidth}`
    );

    // 2. Two-way Microphone Test
    await pageA.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Mute'));
      btn?.click();
    });
    await pageB.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Mute'));
      btn?.click();
    });
    await new Promise((r) => setTimeout(r, 1500));

    const micStateA = await pageA.evaluate(() => document.body.innerText.includes('Unmuted'));
    const micStateB = await pageB.evaluate(() => document.body.innerText.includes('Unmuted'));
    record('Two-Way Microphone Unmute', micStateA && micStateB, `A unmuted=${micStateA}, B unmuted=${micStateB}`);

    // 3. Glassmorphism Notification + Floating Chat (open, minimize, restore, close)
    // B collapses sidebar chat so chat is closed
    await pageB.click('button[aria-label="Collapse sidebar chat"]');
    await new Promise((r) => setTimeout(r, 300));

    // A opens Floating Chat and sends a message
    await pageA.click('button[aria-label="Toggle Floating Chat"]');
    await pageA.waitForSelector('div[role="dialog"][aria-label="Floating Party Chat"]');
    await pageA.type('div[role="dialog"][aria-label="Floating Party Chat"] input[placeholder="Type a message..."]', 'Are you watching? This scene is amazing!');
    await pageA.click('div[role="dialog"][aria-label="Floating Party Chat"] button[aria-label="Send message"]');
    await new Promise((r) => setTimeout(r, 800));

    // Verify A has NO notification for own message, and B HAS glass notification
    const aHasNotif = await pageA.evaluate(() => document.body.innerText.includes('NOW'));
    const bNotifVisible = await pageB.evaluate(() => {
      const text = document.body.innerText;
      return text.includes('PersonA') && text.includes('Are you watching? This scene is amazing!');
    });
    record(
      'Glassmorphism Notification (B receives, A suppressed)',
      !aHasNotif && bNotifVisible,
      `A suppressed=${!aHasNotif}, B visible=${bNotifVisible}`
    );

    // B clicks the notification to open Floating Chat
    await pageB.evaluate(() => {
      const notif = document.querySelector('div[aria-live="polite"] div[role="button"]') as HTMLElement | null;
      notif?.click();
    });
    await pageB.waitForSelector('div[role="dialog"][aria-label="Floating Party Chat"]');
    const bChatHasMsg = await pageB.evaluate(() => {
      const dlg = document.querySelector('div[role="dialog"][aria-label="Floating Party Chat"]');
      return dlg?.textContent?.includes('Are you watching? This scene is amazing!') ?? false;
    });
    record('Notification click opens Floating Chat with message', bChatHasMsg, `opened=${bChatHasMsg}`);

    // B minimizes and restores Floating Chat
    await pageB.click('button[aria-label="Minimize floating chat"]');
    const bMinimized = await pageB.evaluate(() => !!document.querySelector('div[role="region"][aria-label="Minimized Party Chat"]'));
    await pageB.click('button[aria-label="Restore floating chat"]');
    const bRestored = await pageB.evaluate(() => !!document.querySelector('div[role="dialog"][aria-label="Floating Party Chat"]'));
    record('Floating Chat Minimize & Restore', bMinimized && bRestored, `minimized=${bMinimized}, restored=${bRestored}`);

    // 4. Reply, Reaction, Edit in Browser UI
    await pageB.click('div[role="dialog"] button[aria-label="Reply to PersonA"]');
    await pageB.type('div[role="dialog"] input[placeholder*="Reply to PersonA"]', 'Yes! Iconic!');
    await pageB.click('div[role="dialog"] button[aria-label="Send message"]');
    await new Promise((r) => setTimeout(r, 600));

    const aSawReply = await pageA.evaluate(() => {
      const dlg = document.querySelector('div[role="dialog"]');
      return (dlg?.textContent?.includes('Yes! Iconic!') && dlg?.textContent?.includes('Are you watching?')) ?? false;
    });
    record('Instagram-style Reply synced in Browser UI', aSawReply, `aSawReply=${aSawReply}`);

    // A reacts to first message
    await pageA.click('div[role="dialog"] button[aria-label="React to message"]');
    await pageA.click('div[role="dialog"] button[aria-label="React with 🔥"]');
    await new Promise((r) => setTimeout(r, 500));
    const bSawReaction = await pageB.evaluate(() => {
      const dlg = document.querySelector('div[role="dialog"]');
      return dlg?.textContent?.includes('🔥') ?? false;
    });
    record('Per-Message Reaction synced in Browser UI', bSawReaction, `bSawReaction=${bSawReaction}`);

    // A edits own message
    await pageA.click('div[role="dialog"] button[aria-label="Edit message"]');
    const editInput = await pageA.$('div[role="dialog"] input[value="Are you watching? This scene is amazing!"]');
    if (editInput) {
      await editInput.click({ count: 3 });
      await editInput.type('Edited scene comment!');
      await pageA.click('div[role="dialog"] button[aria-label="Save edit"]');
    }
    await new Promise((r) => setTimeout(r, 600));
    const bSawEdit = await pageB.evaluate(() => {
      const dlg = document.querySelector('div[role="dialog"]');
      return (dlg?.textContent?.includes('Edited scene comment!') && dlg?.textContent?.includes('(edited)')) ?? false;
    });
    record('Message Edit synced in Browser UI', bSawEdit, `bSawEdit=${bSawEdit}`);

    // 5. Audio Mixer & Mini Camera Mode
    await pageA.click('button[aria-label="Audio Mixer"]');
    const mixerOpen = await pageA.evaluate(() => document.body.innerText.includes('Auto-Duck Movie Audio'));
    await pageA.click('button[aria-label="Toggle Mini Camera"]');
    const miniCamOpen = await pageA.evaluate(() => !!document.querySelector('div[role="region"][aria-label="Mini Camera View"]'));
    record('Audio Mixer & Mini Camera Mode', mixerOpen && miniCamOpen, `mixerOpen=${mixerOpen}, miniCamOpen=${miniCamOpen}`);

    // 6. Party Clock Video Sync Regression
    await pageA.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Party Clock');
      btn?.click();
    });
    await pageA.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Play');
      btn?.click();
    });
    await new Promise((r) => setTimeout(r, 700));
    const bSyncedPlaying = await pageB.evaluate(() => document.body.innerText.includes('Pause'));
    record('Video Sync Regression (Play/Party Clock)', bSyncedPlaying, `bSyncedPlaying=${bSyncedPlaying}`);
  } catch (err) {
    console.error('E2E error:', err);
    record('E2E Execution', false, String(err));
  } finally {
    if (browser) await browser.close();
    if (nextProc) nextProc.kill();
    httpServer.close();
    const passed = results.filter((r) => r.passed).length;
    console.log(`\nE2E SUMMARY: ${passed}/${results.length} passed`);
    process.exit(passed === results.length ? 0 : 1);
  }
}

run();
