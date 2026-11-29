import { httpServer } from '../index.js';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@vibetogether/shared';
import jwt from 'jsonwebtoken';

const PORT = process.env.PORT || 4000;
const SERVER_URL = `http://localhost:${PORT}`;
const AUTH_SECRET = process.env.AUTH_SECRET || 'dev-auth-secret';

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

function connectClient(token?: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(SERVER_URL, {
      auth: token ? { token } : undefined,
      transports: ['websocket'],
      reconnection: false,
      timeout: 3000,
    });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

function waitForEvent<T = any>(socket: ClientSocket, event: string, timeoutMs = 3000): Promise<T> {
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
  console.log('TASK 4: SECURITY, AUTHENTICATION & RATE LIMIT HARNESS');
  console.log('==================================================\n');

  await new Promise((r) => setTimeout(r, 600));

  let hostSocket: ClientSocket | null = null;
  let intruderSocket: ClientSocket | null = null;

  try {
    // 1. Unauthenticated API access
    console.log('--- 1. Testing Unauthenticated Protected API Access ---');
    const unauthRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Hacked Room' }),
    });
    record(
      'Rejection of Missing Authorization Header',
      unauthRes.status === 401,
      `HTTP status: ${unauthRes.status} (expected 401 Unauthorized)`
    );

    // 2. Tampered JWT
    console.log('\n--- 2. Testing Tampered JWT Token ---');
    const tamperedRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.tampered.signature',
      },
      body: JSON.stringify({ name: 'Hacked Room' }),
    });
    record(
      'Rejection of Tampered JWT Signature',
      tamperedRes.status === 401,
      `HTTP status: ${tamperedRes.status} (expected 401 Unauthorized)`
    );

    // 3. Expired JWT
    console.log('\n--- 3. Testing Expired JWT Token ---');
    const expiredToken = jwt.sign(
      { sub: 'usr_expired', name: 'ExpiredUser', isGuest: false },
      AUTH_SECRET,
      { expiresIn: '-10s' }
    );
    const expiredRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${expiredToken}`,
      },
      body: JSON.stringify({ name: 'Hacked Room' }),
    });
    record(
      'Rejection of Expired JWT Token',
      expiredRes.status === 401,
      `HTTP status: ${expiredRes.status} (expected 401 Unauthorized)`
    );

    // 4. Unauthenticated Socket.IO connection
    console.log('\n--- 4. Testing Unauthenticated Socket Connection ---');
    let socketUnauthError = '';
    try {
      intruderSocket = await connectClient(undefined);
    } catch (err: any) {
      socketUnauthError = err?.message || String(err);
    }
    record(
      'Rejection of Unauthenticated WebSocket Handshake',
      socketUnauthError.includes('Authentication required'),
      `Handshake rejected with message: "${socketUnauthError}"`
    );

    // 5. Expired Token Socket.IO connection
    console.log('\n--- 5. Testing Expired Token Socket Connection ---');
    let socketExpiredError = '';
    try {
      intruderSocket = await connectClient(expiredToken);
    } catch (err: any) {
      socketExpiredError = err?.message || String(err);
    }
    record(
      'Rejection of Expired Token in WebSocket Handshake',
      socketExpiredError.includes('Invalid token'),
      `Handshake rejected with message: "${socketExpiredError}"`
    );

    // 6. Valid user setups
    console.log('\n--- 6. Setting Up Authenticated Roles (Host & Intruder) ---');
    const host = await getGuestToken('LegitHost');
    const intruder = await getGuestToken('SneakyGuest');

    // 7. Password-protected room enforcement
    console.log('\n--- 7. Password-Protected Room Security ---');
    const passRoomRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${host.token}`,
      },
      body: JSON.stringify({
        name: 'VIP Private Lounge',
        visibility: 'PRIVATE',
        password: 'TopSecretPassword99!',
      }),
    });
    const passRoom = (await passRoomRes.json()) as any;
    const passRoomId = passRoom.publicId;

    // Join with no password
    const noPassJoinRes = await fetch(`${SERVER_URL}/api/rooms/${passRoomId}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${intruder.token}`,
      },
      body: JSON.stringify({}),
    });
    record(
      'Password Enforcement: Rejection of Empty Password',
      noPassJoinRes.status === 401,
      `HTTP status: ${noPassJoinRes.status} (PASSWORD_REQUIRED)`
    );

    // Join with wrong password
    const wrongPassJoinRes = await fetch(`${SERVER_URL}/api/rooms/${passRoomId}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${intruder.token}`,
      },
      body: JSON.stringify({ password: 'WrongGuess123' }),
    });
    record(
      'Password Enforcement: Rejection of Incorrect Password',
      wrongPassJoinRes.status === 403,
      `HTTP status: ${wrongPassJoinRes.status} (INVALID_PASSWORD)`
    );

    // Join with correct password
    const correctPassJoinRes = await fetch(`${SERVER_URL}/api/rooms/${passRoomId}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${intruder.token}`,
      },
      body: JSON.stringify({ password: 'TopSecretPassword99!' }),
    });
    record(
      'Password Enforcement: Successful Entry with Valid Password',
      correctPassJoinRes.status === 200,
      `HTTP status: ${correctPassJoinRes.status} (Access Granted)`
    );

    // 8. Secret protection: passwordHash never leaked
    console.log('\n--- 8. Verifying Password Hash Sanitization ---');
    const roomDetailsRes = await fetch(`${SERVER_URL}/api/rooms/${passRoomId}`, {
      headers: { Authorization: `Bearer ${intruder.token}` },
    });
    const roomDetails = (await roomDetailsRes.json()) as any;
    const isSecretSanitized =
      roomDetails.passwordHash === undefined &&
      roomDetails.hasPassword === true;
    record(
      'Production Secret Protection: Password Hash Never Exposed',
      isSecretSanitized,
      `Response contains hasPassword: ${roomDetails.hasPassword}, passwordHash is strictly undefined`
    );

    // 9. Locked Room Enforcement
    console.log('\n--- 9. Locked Room Enforcement ---');
    // Host locks room
    await fetch(`${SERVER_URL}/api/rooms/${passRoomId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${host.token}`,
      },
      body: JSON.stringify({ locked: true }),
    });

    const intruder2 = await getGuestToken('LateGuest');
    const lockedJoinRes = await fetch(`${SERVER_URL}/api/rooms/${passRoomId}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${intruder2.token}`,
      },
      body: JSON.stringify({ password: 'TopSecretPassword99!' }),
    });
    record(
      'Room Lockout Enforcement: Rejection of Non-Host Joining Locked Room',
      lockedJoinRes.status === 403,
      `HTTP status: ${lockedJoinRes.status} (ROOM_LOCKED)`
    );

    // 10. Host Authorization Boundary
    console.log('\n--- 10. Host-Only Authorization Boundary ---');
    // Non-host attempts to modify room settings
    const unauthorizedPatchRes = await fetch(`${SERVER_URL}/api/rooms/${passRoomId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${intruder.token}`,
      },
      body: JSON.stringify({ name: 'Hostile Takeover Room' }),
    });
    record(
      'Authorization Boundary: Non-Host Modification Rejection',
      unauthorizedPatchRes.status === 403,
      `HTTP status: ${unauthorizedPatchRes.status} (FORBIDDEN)`
    );

    // Non-host attempts to end room
    const unauthorizedEndRes = await fetch(`${SERVER_URL}/api/rooms/${passRoomId}/end`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${intruder.token}`,
      },
    });
    record(
      'Authorization Boundary: Non-Host Room Termination Rejection',
      unauthorizedEndRes.status === 403,
      `HTTP status: ${unauthorizedEndRes.status} (FORBIDDEN)`
    );

    // 11. WebSocket Chat Rate Limiting
    console.log('\n--- 11. WebSocket Chat Rate Limiting ---');
    hostSocket = await connectClient(host.token);
    hostSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: passRoomId });
    await new Promise((r) => setTimeout(r, 200));

    // Send 7 messages rapidly (limit is 5 in 5 seconds per CHAT_RATE_LIMIT)
    let rateLimitTriggered = false;
    hostSocket.on(SOCKET_EVENTS.ROOM_ERROR, (err: any) => {
      if (err?.code === 'RATE_LIMITED') {
        rateLimitTriggered = true;
      }
    });

    for (let i = 0; i < 7; i++) {
      hostSocket.emit(SOCKET_EVENTS.CHAT_SEND, { body: `Spam message test ${i}` });
    }
    await new Promise((r) => setTimeout(r, 400));

    record(
      'WebSocket Chat Rate Limiting Protection',
      rateLimitTriggered,
      'Server throttled rapid chat burst with RATE_LIMITED error'
    );

  } catch (err: any) {
    console.error('Test harness exception:', err);
    record('Test Suite Execution', false, undefined, err?.message || String(err));
  } finally {
    if (hostSocket?.connected) hostSocket.disconnect();
    if (intruderSocket?.connected) intruderSocket.disconnect();

    console.log('\n==================================================');
    console.log('TASK 4 RESULTS SUMMARY:');
    const allPassed = results.every((r) => r.passed);
    console.log(`TOTAL TESTS: ${results.length} | PASSED: ${results.filter((r) => r.passed).length} | FAILED: ${results.filter((r) => !r.passed).length}`);
    console.log('==================================================\n');

    httpServer.close();
    process.exit(allPassed ? 0 : 1);
  }
}

run();
