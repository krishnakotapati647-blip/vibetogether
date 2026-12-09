process.env.LIVEKIT_URL ||= 'wss://test-livekit.example.invalid';
process.env.LIVEKIT_API_KEY ||= 'test-api-key';
process.env.LIVEKIT_API_SECRET ||= 'test-api-secret-for-unit-jwt-only';

import { httpServer } from '../index.js';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@vibetogether/shared';

const PORT = process.env.PORT || 4000;
const SERVER_URL = `http://localhost:${PORT}`;

interface TestResult {
  name: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function record(name: string, passed: boolean, details?: string) {
  results.push({ name, passed, details });
  console.log(`${passed ? '✅ PASS' : '❌ FAIL'}: ${name}${details ? ` — ${details}` : ''}`);
}

async function getGuestToken(displayName: string) {
  const res = await fetch(`${SERVER_URL}/api/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  return (await res.json()) as { token: string; user: { id: string; name: string } };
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
    socket.on('connect_error', reject);
  });
}

function waitForEvent<T = any>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${event}`)), timeoutMs);
    socket.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

async function run() {
  console.log('=== SOCIAL CHAT & AV INTEGRATION TESTS ===\n');
  await new Promise((r) => setTimeout(r, 500));

  let socketA: ClientSocket | null = null;
  let socketB: ClientSocket | null = null;
  let socketC: ClientSocket | null = null;

  try {
    const userA = await getGuestToken('PersonA');
    const userB = await getGuestToken('PersonB');
    const intruder = await getGuestToken('Intruder');

    // Create room as A
    const createRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({ name: 'Social Chat & AV Test', visibility: 'PRIVATE' }),
    });
    const room = (await createRes.json()) as { publicId: string };
    const roomId = room.publicId;

    // Non-member LiveKit token request must be rejected (403)
    const nonMemberLkRes = await fetch(`${SERVER_URL}/api/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${intruder.token}` },
    });
    record('LiveKit token rejects non-member', nonMemberLkRes.status === 403, `status=${nonMemberLkRes.status}`);

    // B joins room via API, then requests LiveKit token
    await fetch(`${SERVER_URL}/api/rooms/${roomId}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userB.token}` },
      body: JSON.stringify({ displayName: 'PersonB' }),
    });
    const memberLkRes = await fetch(`${SERVER_URL}/api/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    record('LiveKit token succeeds for room member', memberLkRes.status === 200);

    // Missing LiveKit secret fails securely with 503 (never mints with 'secret')
    const savedSecret = process.env.LIVEKIT_API_SECRET;
    delete process.env.LIVEKIT_API_SECRET;
    const missingSecretRes = await fetch(`${SERVER_URL}/api/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    process.env.LIVEKIT_API_SECRET = savedSecret;
    record('LiveKit token fails securely (503) when LIVEKIT_API_SECRET is missing', missingSecretRes.status === 503, `status=${missingSecretRes.status}`);

    // Connect sockets A and B
    socketA = await connectClient(userA.token);
    socketB = await connectClient(userB.token);

    const snapAPromise = waitForEvent(socketA, SOCKET_EVENTS.ROOM_SNAPSHOT);
    socketA.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    await snapAPromise;

    const snapBPromise = waitForEvent(socketB, SOCKET_EVENTS.ROOM_SNAPSHOT);
    socketB.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    await snapBPromise;

    // 1. Single AV broadcast per av:state_change (no duplicate handler!)
    let avBroadcastCount = 0;
    const avListener = () => {
      avBroadcastCount++;
    };
    socketB.on(SOCKET_EVENTS.AV_STATE_BROADCAST, avListener);
    socketA.emit(SOCKET_EVENTS.AV_STATE_CHANGE, { micEnabled: true, camEnabled: true });
    await new Promise((r) => setTimeout(r, 350));
    socketB.off(SOCKET_EVENTS.AV_STATE_BROADCAST, avListener);
    record('AV state change produces exactly 1 broadcast (no duplicate handler)', avBroadcastCount === 1, `count=${avBroadcastCount}`);

    // 2. Normal chat message A -> B
    const msgBPromise = waitForEvent(socketB, SOCKET_EVENTS.CHAT_MESSAGE);
    socketA.emit(SOCKET_EVENTS.CHAT_SEND, { body: 'Hello from A!' });
    const msg1 = await msgBPromise;
    record('Normal message A -> B with stable ID', msg1.body === 'Hello from A!' && typeof msg1.id === 'string' && msg1.id.length > 0);

    // 3. Reply B -> A referencing msg1.id
    const replyAPromise = waitForEvent(socketA, SOCKET_EVENTS.CHAT_MESSAGE);
    socketB.emit(SOCKET_EVENTS.CHAT_SEND, { body: 'Replying to A!', replyToId: msg1.id });
    const reply1 = await replyAPromise;
    record(
      'Reply B -> A preserves replyTo reference',
      reply1.replyToId === msg1.id && reply1.replyTo?.id === msg1.id && reply1.replyTo?.body === 'Hello from A!'
    );

    // 4. Cross-room reply rejected
    const otherRoomRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${intruder.token}` },
      body: JSON.stringify({ name: 'Other Room', visibility: 'PRIVATE' }),
    });
    const otherRoom = (await otherRoomRes.json()) as { publicId: string };
    socketC = await connectClient(intruder.token);
    const snapCPromise = waitForEvent(socketC, SOCKET_EVENTS.ROOM_SNAPSHOT);
    socketC.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: otherRoom.publicId });
    await snapCPromise;
    const crossRoomErrPromise = waitForEvent(socketC, SOCKET_EVENTS.ROOM_ERROR);
    socketC.emit(SOCKET_EVENTS.CHAT_SEND, { body: 'Cross room reply', replyToId: msg1.id });
    const crossRoomErr = await crossRoomErrPromise;
    record('Cross-room reply rejected', crossRoomErr.code === 'INVALID_REPLY_TARGET');

    // 5. Reaction add & remove
    const reactAddPromise = waitForEvent(socketB, SOCKET_EVENTS.CHAT_REACTION_UPDATED);
    socketA.emit(SOCKET_EVENTS.CHAT_REACTION, { messageId: msg1.id, emoji: '🔥' });
    const reactAdded = await reactAddPromise;
    record(
      'Per-message reaction added & synced',
      reactAdded.messageId === msg1.id && reactAdded.action === 'added' && reactAdded.reactions[0]?.count === 1
    );

    const reactRemovePromise = waitForEvent(socketB, SOCKET_EVENTS.CHAT_REACTION_UPDATED);
    socketA.emit(SOCKET_EVENTS.CHAT_REACTION, { messageId: msg1.id, emoji: '🔥' });
    const reactRemoved = await reactRemovePromise;
    record(
      'Per-message reaction toggled/removed & synced',
      reactRemoved.messageId === msg1.id && reactRemoved.action === 'removed' && reactRemoved.reactions.length === 0
    );

    // 6. Author edit within 60 minutes
    const editBPromise = waitForEvent(socketB, SOCKET_EVENTS.CHAT_EDITED);
    socketA.emit(SOCKET_EVENTS.CHAT_EDIT, { messageId: msg1.id, body: 'Hello from A (edited)!' });
    const edited = await editBPromise;
    record(
      'Author edit within 60m succeeds & preserves ID',
      edited.id === msg1.id && edited.body === 'Hello from A (edited)!' && !!edited.editedAt
    );

    // 7. Unauthorized edit by B on A's message rejected
    const unauthEditErrPromise = waitForEvent(socketB, SOCKET_EVENTS.ROOM_ERROR);
    socketB.emit(SOCKET_EVENTS.CHAT_EDIT, { messageId: msg1.id, body: 'Hacked by B' });
    const unauthEditErr = await unauthEditErrPromise;
    record('Unauthorized edit by another user rejected', unauthEditErr.code === 'FORBIDDEN');

    // 8. Late joiner recovers chat history via ROOM_SNAPSHOT
    const lateUser = await getGuestToken('LateJoiner');
    const lateSocket = await connectClient(lateUser.token);
    const lateSnapPromise = waitForEvent(lateSocket, SOCKET_EVENTS.ROOM_SNAPSHOT);
    lateSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    const lateSnap = await lateSnapPromise;
    lateSocket.disconnect();
    record(
      'Late joiner recovers chat history (with edited text & reply)',
      Array.isArray(lateSnap.chat) &&
        lateSnap.chat.length === 2 &&
        lateSnap.chat[0].body === 'Hello from A (edited)!' &&
        lateSnap.chat[1].replyTo?.id === msg1.id
    );

    // 9. HOST_ONLY authorization: non-host play, pause, seek rejected; host succeeds
    const hostRoomRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({ name: 'Host Only Room', visibility: 'PRIVATE', controlMode: 'HOST_ONLY' }),
    });
    const hostRoom = (await hostRoomRes.json()) as { publicId: string };
    const hostRoomId = hostRoom.publicId;

    const hostSock = await connectClient(userA.token);
    const memberSock = await connectClient(userB.token);
    const snapH = waitForEvent(hostSock, SOCKET_EVENTS.ROOM_SNAPSHOT);
    hostSock.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: hostRoomId });
    await snapH;
    const snapM = waitForEvent(memberSock, SOCKET_EVENTS.ROOM_SNAPSHOT);
    memberSock.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: hostRoomId });
    await snapM;

    const errPlayP = waitForEvent(memberSock, SOCKET_EVENTS.ROOM_ERROR);
    memberSock.emit(SOCKET_EVENTS.VIDEO_PLAY, { baseVersion: 1, positionMs: 1000 });
    const errPlay = await errPlayP;

    const errPauseP = waitForEvent(memberSock, SOCKET_EVENTS.ROOM_ERROR);
    memberSock.emit(SOCKET_EVENTS.VIDEO_PAUSE, { baseVersion: 1, positionMs: 1000 });
    const errPause = await errPauseP;

    const errSeekP = waitForEvent(memberSock, SOCKET_EVENTS.ROOM_ERROR);
    memberSock.emit(SOCKET_EVENTS.VIDEO_SEEK, { baseVersion: 1, positionMs: 5000 });
    const errSeek = await errSeekP;

    record(
      'HOST_ONLY rejects non-host play, pause, and seek',
      errPlay.code === 'FORBIDDEN' && errPause.code === 'FORBIDDEN' && errSeek.code === 'FORBIDDEN',
      `play=${errPlay.code}, pause=${errPause.code}, seek=${errSeek.code}`
    );

    const hostSyncPlayP = waitForEvent(memberSock, SOCKET_EVENTS.VIDEO_SYNC);
    hostSock.emit(SOCKET_EVENTS.VIDEO_PLAY, { baseVersion: 1, positionMs: 2500 });
    const hostSyncPlay = await hostSyncPlayP;
    record('HOST_ONLY allows authorized host play', hostSyncPlay.status === 'playing' && hostSyncPlay.anchorPositionMs === 2500);

    hostSock.disconnect();
    memberSock.disconnect();
  } catch (err) {
    console.error('Test error:', err);
    record('Suite execution', false, String(err));
  } finally {
    socketA?.disconnect();
    socketB?.disconnect();
    socketC?.disconnect();
    const passed = results.filter((r) => r.passed).length;
    console.log(`\nSUMMARY: ${passed}/${results.length} passed`);
    httpServer.close();
    process.exit(passed === results.length ? 0 : 1);
  }
}

run();
