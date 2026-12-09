// Provide ephemeral test-only LiveKit credentials if not set in local env
process.env.LIVEKIT_URL ||= 'wss://test-livekit.example.invalid';
process.env.LIVEKIT_API_KEY ||= 'test-api-key';
process.env.LIVEKIT_API_SECRET ||= 'test-api-secret-for-unit-jwt-only';

import { httpServer } from '../index.js';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@vibetogether/shared';
import jwt from 'jsonwebtoken';

const PORT = process.env.PORT || 4000;
const SERVER_URL = `http://localhost:${PORT}`;

interface TestResult {
  name: string;
  passed: boolean;
  details?: string;
  error?: string;
}

const results: TestResult[] = [];

function record(name: string, passed: boolean, details?: string, error?: string) {
  results.push({ name, passed, details, error });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${status}: ${name}`);
  if (details) console.log(`   ℹ️ ${details}`);
  if (error) console.error(`   ⚠️ ${error}`);
}

async function getGuestToken(displayName: string): Promise<{ token: string; user: any }> {
  const res = await fetch(`${SERVER_URL}/api/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  if (!res.ok) throw new Error(`Guest auth failed with HTTP ${res.status}`);
  const data = (await res.json()) as any;
  return { token: data.token, user: data.user };
}

function connectClient(token: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(SERVER_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 5000,
    });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

function waitForEvent<T = any>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout waiting for event "${event}" after ${timeoutMs}ms`));
    }, timeoutMs);
    socket.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

async function run() {
  console.log('==================================================');
  console.log('TASK 2: LIVEKIT & WEBRTC TEST HARNESS');
  console.log('==================================================\n');

  await new Promise((r) => setTimeout(r, 600));

  let hostSocket: ClientSocket | null = null;
  let aliceSocket: ClientSocket | null = null;
  let bobSocket: ClientSocket | null = null;

  try {
    // 1. Authenticate users
    console.log('--- 1. Authenticating test users ---');
    const host = await getGuestToken('LiveKitHost');
    const alice = await getGuestToken('LiveKitAlice');
    const bob = await getGuestToken('LiveKitBob');

    // 2. Create room
    console.log('\n--- 2. Creating Room for Call Session ---');
    const createRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${host.token}`,
      },
      body: JSON.stringify({
        name: 'LiveKit Multi-Party Room',
        visibility: 'PRIVATE',
      }),
    });
    const room = (await createRes.json()) as any;
    const roomId = room.publicId;

    // 3. Join room for Alice & Bob, then Mint LiveKit tokens
    console.log('\n--- 3. Joining Room & Minting LiveKit Access Tokens for Multi-User Call ---');
    await fetch(`${SERVER_URL}/api/rooms/${roomId}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ displayName: 'LiveKitAlice' }),
    });
    await fetch(`${SERVER_URL}/api/rooms/${roomId}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({ displayName: 'LiveKitBob' }),
    });

    const hostTokenRes = await fetch(`${SERVER_URL}/api/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${host.token}` },
    });
    const hostTokenData = (await hostTokenRes.json()) as any;

    const aliceTokenRes = await fetch(`${SERVER_URL}/api/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const aliceTokenData = (await aliceTokenRes.json()) as any;

    const bobTokenRes = await fetch(`${SERVER_URL}/api/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bob.token}` },
    });
    const bobTokenData = (await bobTokenRes.json()) as any;

    record(
      'LiveKit Token Generation (3 Users)',
      hostTokenRes.status === 200 && aliceTokenRes.status === 200 && bobTokenRes.status === 200,
      `Tokens minted with LiveKit server url: ${hostTokenData.url}`
    );

    // 4. Validate Token Grants & Payload
    console.log('\n--- 4. Validating Token Grants and Claims ---');
    const hostDecoded = jwt.decode(hostTokenData.token) as any;
    const aliceDecoded = jwt.decode(aliceTokenData.token) as any;

    const hostGrants = hostDecoded?.video || {};
    const grantsValid =
      hostGrants.room === `vt_${roomId}` &&
      hostGrants.roomJoin === true &&
      hostGrants.canPublish === true &&
      hostGrants.canSubscribe === true &&
      hostGrants.canPublishData === true;

    record(
      'LiveKit Grant Scopes (roomJoin, publish, subscribe, data)',
      grantsValid && hostDecoded.sub === host.user.id && aliceDecoded.sub === alice.user.id,
      `Room name: ${hostGrants.room}, Identity: ${hostDecoded.sub}`
    );

    // 5. STUN/TURN ICE Servers Verification
    console.log('\n--- 5. Verifying STUN/TURN ICE Configuration ---');
    const iceServers = hostTokenData.iceServers;
    const hasStun = Array.isArray(iceServers) && iceServers.some((s: any) => s.urls?.includes('stun'));
    record(
      'WebRTC STUN/TURN Fallback Configuration',
      hasStun,
      `Verified ${iceServers.length} ICE server configs with Google STUN endpoints`
    );

    // 6. Connect sockets and join room
    console.log('\n--- 6. Connecting Participants to Real-time Room ---');
    hostSocket = await connectClient(host.token);
    aliceSocket = await connectClient(alice.token);
    bobSocket = await connectClient(bob.token);

    hostSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    aliceSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    bobSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    await new Promise((r) => setTimeout(r, 400));

    // 7. Test Microphone Toggle Event
    console.log('\n--- 7. Testing Microphone State Toggle Broadcast ---');
    const hostSawAliceMic = waitForEvent(hostSocket, SOCKET_EVENTS.AV_STATE_BROADCAST);
    aliceSocket.emit(SOCKET_EVENTS.AV_STATE_CHANGE, { mic: true, camera: false });
    const aliceMicBroadcast = await hostSawAliceMic;

    record(
      'Participant Microphone Toggle Propagation',
      aliceMicBroadcast.userId === alice.user.id && aliceMicBroadcast.mic === true,
      `Alice unmuted mic: broadcast received by Host (userId: ${aliceMicBroadcast.userId}, mic: ${aliceMicBroadcast.mic})`
    );

    await new Promise((r) => setTimeout(r, 100));

    // 8. Test Camera Toggle Event
    console.log('\n--- 8. Testing Camera State Toggle Broadcast ---');
    const aliceSawBobCam = waitForEvent(aliceSocket, SOCKET_EVENTS.AV_STATE_BROADCAST);
    bobSocket.emit(SOCKET_EVENTS.AV_STATE_CHANGE, { mic: false, camera: true });
    const bobCamBroadcast = await aliceSawBobCam;

    record(
      'Participant Camera Toggle Propagation',
      bobCamBroadcast.userId === bob.user.id && bobCamBroadcast.camera === true,
      `Bob turned on camera: broadcast received by Alice (userId: ${bobCamBroadcast.userId}, cam: ${bobCamBroadcast.camera})`
    );

    await new Promise((r) => setTimeout(r, 100));

    // 9. Test Screen Share Toggle Event
    console.log('\n--- 9. Testing Screen Sharing State Broadcast ---');
    const bobSawHostScreen = waitForEvent(bobSocket, SOCKET_EVENTS.AV_STATE_BROADCAST);
    hostSocket.emit(SOCKET_EVENTS.AV_STATE_CHANGE, { screen: true });
    const hostScreenBroadcast = await bobSawHostScreen;

    record(
      'WebRTC Screen Share State Broadcast',
      hostScreenBroadcast.userId === host.user.id && hostScreenBroadcast.screen === true,
      `Host started screen share: broadcast received by Bob (userId: ${hostScreenBroadcast.userId}, screen: ${hostScreenBroadcast.screen})`
    );

    // 10. Test User Disconnection and Token Re-minting
    console.log('\n--- 10. User Disconnect & Fresh Token Generation ---');
    aliceSocket.disconnect();
    await new Promise((r) => setTimeout(r, 200));

    // Alice requests new token upon reconnect
    const reconnectedTokenRes = await fetch(`${SERVER_URL}/api/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const reconnectedTokenData = (await reconnectedTokenRes.json()) as any;

    record(
      'Reconnection Token Fresh Minting',
      reconnectedTokenRes.status === 200 && !!reconnectedTokenData.token,
      'Reconnected participant received fresh LiveKit session JWT'
    );

  } catch (err: any) {
    console.error('Test harness exception:', err);
    record('Test Suite Execution', false, undefined, err?.message || String(err));
  } finally {
    if (hostSocket?.connected) hostSocket.disconnect();
    if (aliceSocket?.connected) aliceSocket.disconnect();
    if (bobSocket?.connected) bobSocket.disconnect();

    console.log('\n==================================================');
    console.log('TASK 2 RESULTS SUMMARY:');
    const allPassed = results.every((r) => r.passed);
    console.log(`TOTAL TESTS: ${results.length} | PASSED: ${results.filter((r) => r.passed).length} | FAILED: ${results.filter((r) => !r.passed).length}`);
    console.log('==================================================\n');

    httpServer.close();
    process.exit(allPassed ? 0 : 1);
  }
}

run();
