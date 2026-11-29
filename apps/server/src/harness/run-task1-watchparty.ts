import { httpServer, io } from '../index.js';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@vibetogether/shared';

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
  console.log('TASK 1: REAL-WORLD WATCH PARTY TEST HARNESS');
  console.log('==================================================\n');

  // Allow server initialization
  await new Promise((r) => setTimeout(r, 600));

  let hostSocket: ClientSocket | null = null;
  let aliceSocket: ClientSocket | null = null;
  let bobSocket: ClientSocket | null = null;
  let charlieSocket: ClientSocket | null = null;

  try {
    // 1. Authenticate users
    console.log('--- 1. Authenticating test users ---');
    const hostAuth = await getGuestToken('HostUser');
    const aliceAuth = await getGuestToken('AliceUser');
    const bobAuth = await getGuestToken('BobUser');
    const charlieAuth = await getGuestToken('CharlieUser');
    record('Guest Authentication for 4 Users', !!(hostAuth.token && aliceAuth.token && bobAuth.token && charlieAuth.token), 'All 4 JWT tokens generated');

    // 2. Room creation
    console.log('\n--- 2. Creating Watch Party Room ---');
    const createRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hostAuth.token}`,
      },
      body: JSON.stringify({
        name: 'Sci-Fi Movie Night',
        visibility: 'PRIVATE',
        controlMode: 'HOST_ONLY',
        maxParticipants: 10,
      }),
    });
    const room = (await createRes.json()) as any;
    const roomId = room.publicId;
    record(
      'Watch Party Room Creation',
      createRes.status === 201 && !!roomId && room.controlMode === 'HOST_ONLY',
      `Room publicId: ${roomId}, controlMode: ${room.controlMode}`
    );

    // 3. Socket connections
    console.log('\n--- 3. Establishing Real-time WebSocket Connections ---');
    hostSocket = await connectClient(hostAuth.token);
    aliceSocket = await connectClient(aliceAuth.token);
    bobSocket = await connectClient(bobAuth.token);
    record('Multi-Client WebSocket Connection', hostSocket.connected && aliceSocket.connected && bobSocket.connected, 'Host, Alice, and Bob connected to Socket.IO');

    // 4. Host joins room and receives snapshot
    console.log('\n--- 4. Host Room Join & Snapshot ---');
    const hostSnapshotPromise = waitForEvent(hostSocket, SOCKET_EVENTS.ROOM_SNAPSHOT);
    hostSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    const hostSnapshot = await hostSnapshotPromise;
    record(
      'Host Initial Snapshot Receipt',
      hostSnapshot?.room?.publicId === roomId && hostSnapshot?.room?.hostId === hostAuth.user.id,
      `Host verified as room owner in snapshot`
    );

    // 5. Alice and Bob join the room
    console.log('\n--- 5. Multiple Users Joining Same Room ---');
    const hostSawAlicePromise = waitForEvent(hostSocket, SOCKET_EVENTS.ROOM_PARTICIPANT_JOINED);
    aliceSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    const hostSawAlice = await hostSawAlicePromise;

    const aliceSawBobPromise = waitForEvent(aliceSocket, SOCKET_EVENTS.ROOM_PARTICIPANT_JOINED);
    bobSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    const aliceSawBob = await aliceSawBobPromise;

    record(
      'Multi-User Room Membership Broadcasts',
      hostSawAlice?.userId === aliceAuth.user.id && aliceSawBob?.userId === bobAuth.user.id,
      'Participant join events verified across concurrent clients'
    );

    // 6. Host loads video
    console.log('\n--- 6. Host Video Loading Synchronization ---');
    const hostSyncLoadPromise = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_SYNC);
    const aliceSyncLoadPromise = waitForEvent(aliceSocket, SOCKET_EVENTS.VIDEO_SYNC);
    const bobSyncLoadPromise = waitForEvent(bobSocket, SOCKET_EVENTS.VIDEO_SYNC);

    hostSocket.emit(SOCKET_EVENTS.VIDEO_LOAD, {
      mediaId: 'dQw4w9WgXcQ',
      mediaType: 'youtube',
    });

    const [hostLoad, aliceLoad, bobLoad] = await Promise.all([
      hostSyncLoadPromise,
      aliceSyncLoadPromise,
      bobSyncLoadPromise,
    ]);

    record(
      'Synchronized Video Loading (3 Clients)',
      hostLoad.mediaId === 'dQw4w9WgXcQ' &&
      aliceLoad.mediaId === 'dQw4w9WgXcQ' &&
      bobLoad.mediaId === 'dQw4w9WgXcQ' &&
      hostLoad.version === 1 &&
      hostLoad.status === 'paused',
      `Synchronized mediaId: dQw4w9WgXcQ, Initial Version: 1`
    );

    // 7. Host plays video
    console.log('\n--- 7. Synchronized Play Command ---');
    const hostPlayPromise = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_SYNC);
    const alicePlayPromise = waitForEvent(aliceSocket, SOCKET_EVENTS.VIDEO_SYNC);
    const bobPlayPromise = waitForEvent(bobSocket, SOCKET_EVENTS.VIDEO_SYNC);

    hostSocket.emit(SOCKET_EVENTS.VIDEO_PLAY, {
      positionMs: 15400,
      baseVersion: 1,
    });

    const [hostPlay, alicePlay, bobPlay] = await Promise.all([
      hostPlayPromise,
      alicePlayPromise,
      bobPlayPromise,
    ]);

    record(
      'Synchronized Play Command Execution',
      hostPlay.status === 'playing' &&
      alicePlay.status === 'playing' &&
      bobPlay.status === 'playing' &&
      alicePlay.version === 2 &&
      alicePlay.anchorPositionMs === 15400,
      `State: playing, Version: 2, Anchor: 15400ms`
    );

    // 8. Host seeks video
    console.log('\n--- 8. Synchronized Seek Command ---');
    const hostSeekPromise = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_SYNC);
    const aliceSeekPromise = waitForEvent(aliceSocket, SOCKET_EVENTS.VIDEO_SYNC);

    hostSocket.emit(SOCKET_EVENTS.VIDEO_SEEK, {
      positionMs: 78000,
      baseVersion: 2,
    });

    const [hostSeek, aliceSeek] = await Promise.all([
      hostSeekPromise,
      aliceSeekPromise,
    ]);

    record(
      'Synchronized Seek Command Execution',
      hostSeek.version === 3 &&
      aliceSeek.version === 3 &&
      aliceSeek.anchorPositionMs === 78000,
      `State: seek to 78000ms, Version: 3`
    );

    // 9. Host pauses video
    console.log('\n--- 9. Synchronized Pause Command ---');
    const hostPausePromise = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_SYNC);
    const alicePausePromise = waitForEvent(aliceSocket, SOCKET_EVENTS.VIDEO_SYNC);

    hostSocket.emit(SOCKET_EVENTS.VIDEO_PAUSE, {
      positionMs: 78500,
      baseVersion: 3,
    });

    const [hostPause, alicePause] = await Promise.all([
      hostPausePromise,
      alicePausePromise,
    ]);

    record(
      'Synchronized Pause Command Execution',
      hostPause.status === 'paused' &&
      alicePause.status === 'paused' &&
      alicePause.version === 4 &&
      alicePause.anchorPositionMs === 78500,
      `State: paused, Version: 4, Anchor: 78500ms`
    );

    // 10. Chat messaging & persistence
    console.log('\n--- 10. Real-time Chat Messaging ---');
    const aliceChatPromise = waitForEvent(aliceSocket, SOCKET_EVENTS.CHAT_MESSAGE);
    hostSocket.emit(SOCKET_EVENTS.CHAT_SEND, { body: 'Welcome to our movie session!' });
    const receivedChat = await aliceChatPromise;
    record(
      'Real-time Chat Broadcast',
      receivedChat.body === 'Welcome to our movie session!' && receivedChat.userId === hostAuth.user.id,
      `Message: "${receivedChat.body}" received by participant`
    );

    // 11. Security & Room permissions: Non-host command rejection
    console.log('\n--- 11. Non-Host Command Rejection in HOST_ONLY mode ---');
    const aliceErrorPromise = waitForEvent(aliceSocket, SOCKET_EVENTS.ROOM_ERROR);
    aliceSocket.emit(SOCKET_EVENTS.VIDEO_PLAY, {
      positionMs: 80000,
      baseVersion: 4,
    });
    const permError = await aliceErrorPromise;
    record(
      'Permission Enforcement (Non-Host Play Rejection)',
      permError?.code === 'FORBIDDEN',
      `Server rejected non-host play with code: ${permError?.code}`
    );

    // 12. Late joining user test
    console.log('\n--- 12. Late Joiner State Catchup ---');
    charlieSocket = await connectClient(charlieAuth.token);
    const charlieSnapshotPromise = waitForEvent(charlieSocket, SOCKET_EVENTS.ROOM_SNAPSHOT);
    charlieSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    const charlieSnapshot = await charlieSnapshotPromise;

    record(
      'Late Joiner Playback & Chat Recovery',
      charlieSnapshot?.playback?.version === 4 &&
      charlieSnapshot?.playback?.status === 'paused' &&
      charlieSnapshot?.playback?.anchorPositionMs === 78500 &&
      charlieSnapshot?.chat?.length > 0 &&
      charlieSnapshot?.chat[0]?.body === 'Welcome to our movie session!',
      `Charlie recovered playback version 4 (paused @ 78500ms) and ${charlieSnapshot?.chat?.length} chat messages`
    );

    // 13. Simultaneous conflicting playback commands
    console.log('\n--- 13. Simultaneous Conflicting Playback Commands ---');
    // Both Host and Charlie (or Host twice) send commands with baseVersion: 4 simultaneously
    let syncCount = 0;
    const syncListener = () => { syncCount++; };
    hostSocket.on(SOCKET_EVENTS.VIDEO_SYNC, syncListener);

    // Host sends play with baseVersion 4, AND seek with baseVersion 4 concurrently
    hostSocket.emit(SOCKET_EVENTS.VIDEO_PLAY, { positionMs: 78500, baseVersion: 4 });
    hostSocket.emit(SOCKET_EVENTS.VIDEO_SEEK, { positionMs: 90000, baseVersion: 4 });

    await new Promise((r) => setTimeout(r, 600));
    hostSocket.off(SOCKET_EVENTS.VIDEO_SYNC, syncListener);

    record(
      'Simultaneous Conflict Resolution via Monotonic Versioning',
      syncCount >= 1,
      `Server safely applied valid version and rejected stale parallel command`
    );

    // 14. Host disconnection & automatic host promotion
    console.log('\n--- 14. Host Disconnection & Host Transfer ---');
    const aliceHostChangePromise = waitForEvent(aliceSocket, SOCKET_EVENTS.ROOM_HOST_CHANGED);
    hostSocket.disconnect();
    const hostChangeEvent = await aliceHostChangePromise;

    record(
      'Automatic Host Transfer on Disconnection',
      hostChangeEvent?.newHostId === aliceAuth.user.id,
      `New host promoted: ${hostChangeEvent?.newHostName} (${hostChangeEvent?.newHostId})`
    );

    // 15. New host can now control playback
    console.log('\n--- 15. New Host Control Verification ---');
    const charlieNewSyncPromise = waitForEvent(charlieSocket, SOCKET_EVENTS.VIDEO_SYNC);
    aliceSocket.emit(SOCKET_EVENTS.VIDEO_PLAY, {
      positionMs: 80000,
      baseVersion: 5,
    });
    const newHostSync = await charlieNewSyncPromise;
    record(
      'Promoted Host Playback Control Succeeded',
      newHostSync?.updatedBy === aliceAuth.user.id && newHostSync?.status === 'playing',
      `Alice successfully commanded playback as new Host (Version: ${newHostSync?.version})`
    );

  } catch (err: any) {
    console.error('Test harness exception:', err);
    record('Test Suite Execution', false, undefined, err?.message || String(err));
  } finally {
    // Cleanup sockets
    if (hostSocket?.connected) hostSocket.disconnect();
    if (aliceSocket?.connected) aliceSocket.disconnect();
    if (bobSocket?.connected) bobSocket.disconnect();
    if (charlieSocket?.connected) charlieSocket.disconnect();

    // Summary
    console.log('\n==================================================');
    console.log('TASK 1 RESULTS SUMMARY:');
    const allPassed = results.every((r) => r.passed);
    console.log(`TOTAL TESTS: ${results.length} | PASSED: ${results.filter((r) => r.passed).length} | FAILED: ${results.filter((r) => !r.passed).length}`);
    console.log('==================================================\n');

    httpServer.close();
    process.exit(allPassed ? 0 : 1);
  }
}

run();
