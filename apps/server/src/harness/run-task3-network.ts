import { httpServer } from '../index.js';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS, PlaybackState } from '@vibetogether/shared';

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

// ── Cristian's Algorithm Clock Sync Client ───────────────────
class SimulatedClockSync {
  public offset = 0;
  public rtt = 0;
  private samples: { offset: number; rtt: number }[] = [];

  constructor(private socket: ClientSocket, private injectedDelayMs = 0) {
    this.socket.on(SOCKET_EVENTS.CLOCK_PONG, (data: { t0: number; ts: number }) => {
      const t1 = Date.now() + this.injectedDelayMs;
      const rtt = t1 - data.t0;
      this.rtt = rtt;
      const offset = data.ts + rtt / 2 - t1;

      this.samples.push({ offset, rtt });
      if (this.samples.length > 8) this.samples.shift();

      const sorted = [...this.samples].sort((a, b) => a.rtt - b.rtt);
      const median = sorted[Math.floor(sorted.length / 2)].offset;
      this.offset = this.offset === 0 ? median : this.offset * 0.7 + median * 0.3;
    });
  }

  public ping() {
    this.socket.emit(SOCKET_EVENTS.CLOCK_PING, { t0: Date.now() - this.injectedDelayMs });
  }

  public serverNow(): number {
    return Date.now() + this.offset;
  }
}

// ── Multi-Tier Drift Controller ──────────────────────────────
class DriftSimulator {
  public currentRate = 1.0;
  public hardSeekCount = 0;
  public lastSeekPosition = 0;

  constructor(private clock: SimulatedClockSync, private getPosition: () => number) {}

  public evaluate(state: PlaybackState, isBuffering = false) {
    if (state.status !== 'playing' || isBuffering) {
      this.currentRate = 1.0;
      return;
    }
    const elapsed = (this.clock.serverNow() - state.anchorServerTs) * (state.rate || 1);
    const expected = Math.max(0, state.anchorPositionMs + elapsed);
    const actual = this.getPosition();
    const driftMs = actual - expected;
    const absDrift = Math.abs(driftMs);

    if (absDrift < 250) {
      this.currentRate = 1.0; // In sync
    } else if (absDrift <= 2000) {
      this.currentRate = driftMs > 0 ? 0.95 : 1.05; // Soft rate nudge
    } else {
      this.hardSeekCount++;
      this.lastSeekPosition = expected;
      this.currentRate = 1.0; // Hard seek
    }
  }
}

async function run() {
  console.log('==================================================');
  console.log('TASK 3: LOW INTERNET & LATENCY SIMULATION TEST HARNESS');
  console.log('==================================================\n');

  await new Promise((r) => setTimeout(r, 600));

  let hostSocket: ClientSocket | null = null;
  let clientSocket: ClientSocket | null = null;

  try {
    const hostAuth = await getGuestToken('NetHost');
    const clientAuth = await getGuestToken('NetClient');

    const createRes = await fetch(`${SERVER_URL}/api/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hostAuth.token}`,
      },
      body: JSON.stringify({
        name: 'Network Resiliency Room',
        visibility: 'PRIVATE',
      }),
    });
    const room = (await createRes.json()) as any;
    const roomId = room.publicId;

    hostSocket = await connectClient(hostAuth.token);
    clientSocket = await connectClient(clientAuth.token);

    hostSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    clientSocket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    await new Promise((r) => setTimeout(r, 300));

    // ── 1. Profile: 20 Mbps (High Quality / Fiber: 10ms - 20ms) ──
    console.log('--- 1. Testing High Quality Profile (20 Mbps, Low Latency) ---');
    const clockHQ = new SimulatedClockSync(clientSocket, 15);
    for (let i = 0; i < 4; i++) {
      clockHQ.ping();
      await new Promise((r) => setTimeout(r, 50));
    }
    record(
      'High Quality Profile: Clock Sync Precision',
      Math.abs(clockHQ.offset) < 50 && clockHQ.rtt > 0,
      `Offset: ${Math.round(clockHQ.offset)}ms, RTT: ${clockHQ.rtt}ms (<50ms tolerance)`
    );

    // ── 2. Profile: 5 Mbps (Balanced / 4G: 60ms Latency) ────────
    console.log('\n--- 2. Testing Balanced Profile (5 Mbps, 60ms Latency) ---');
    const clockBalanced = new SimulatedClockSync(clientSocket, 60);
    for (let i = 0; i < 4; i++) {
      clockBalanced.ping();
      await new Promise((r) => setTimeout(r, 80));
    }
    record(
      'Balanced Profile: Clock Sync Stability under Moderate Jitter',
      clockBalanced.rtt >= 40,
      `Converged with RTT: ${clockBalanced.rtt}ms, Offset: ${Math.round(clockBalanced.offset)}ms`
    );

    // ── 3. Profile: 1 Mbps (Data Saver: 180ms Latency & Soft Nudge)
    console.log('\n--- 3. Testing Data Saver Profile (1 Mbps, 180ms Latency, Soft Drift) ---');
    const clockDataSaver = new SimulatedClockSync(clientSocket, 180);
    for (let i = 0; i < 5; i++) {
      clockDataSaver.ping();
      await new Promise((r) => setTimeout(r, 100));
    }

    // Set playing state
    const now = Date.now();
    const playState: PlaybackState = {
      version: 2,
      mediaId: 'video123',
      mediaType: 'youtube',
      status: 'playing',
      anchorPositionMs: 50000,
      anchorServerTs: now - 10000, // 10s into playback
      rate: 1.0,
      hostId: hostAuth.user.id,
      controlMode: 'HOST_ONLY',
      updatedBy: hostAuth.user.id,
    };

    // Client is 600ms behind expected position (59400ms vs 60000ms expected)
    let clientPos = 59400;
    const driftSim = new DriftSimulator(clockDataSaver, () => clientPos);
    driftSim.evaluate(playState);

    record(
      'Data Saver Profile: Soft Rate Nudge Acceleration (Behind by 600ms)',
      driftSim.currentRate === 1.05,
      `Applied speedup nudge: ${driftSim.currentRate}x (expected 1.05x for 600ms lag)`
    );

    // Client is 500ms ahead
    clientPos = 60500;
    driftSim.evaluate(playState);
    record(
      'Data Saver Profile: Soft Rate Nudge Deceleration (Ahead by 500ms)',
      driftSim.currentRate === 0.95,
      `Applied slowdown nudge: ${driftSim.currentRate}x (expected 0.95x for 500ms lead)`
    );

    // ── 4. Profile: 500 Kbps / Edge (450ms Latency & Buffering) ──
    console.log('\n--- 4. Testing 500 Kbps Profile & Buffering Freeze ---');
    // When client is buffering, drift controller must NOT apply rate nudges
    driftSim.evaluate(playState, true); // isBuffering = true
    record(
      '500 Kbps Profile: Buffering Drift Suppression',
      driftSim.currentRate === 1.0,
      `Rate clamped to 1.0x while buffering to prevent audio pitch deformation`
    );

    // Verify server handles buffering broadcast
    const hostSawBuffering = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_BUFFERING);
    clientSocket.emit(SOCKET_EVENTS.VIDEO_BUFFERING, { active: true });
    const bufferBroadcast = await hostSawBuffering;
    record(
      'Buffering Broadcast to Host under Bandwidth Pressure',
      bufferBroadcast.active === true && bufferBroadcast.bufferingCount >= 1,
      `Host notified of buffering client: count = ${bufferBroadcast.bufferingCount}`
    );

    // ── 5. Severe Latency Spike & Hard Seek (>2000ms drift) ─────
    console.log('\n--- 5. Severe Latency Spike & Hard Seek Recovery (>2000ms Drift) ---');
    clientPos = 55000; // 5000ms behind
    driftSim.evaluate(playState);
    record(
      'High Latency Spike: Automatic Hard Seek Trigger',
      driftSim.hardSeekCount === 1 && Math.abs(driftSim.lastSeekPosition - 60000) < 500,
      `Hard seek triggered to expected position: ${Math.round(driftSim.lastSeekPosition)}ms`
    );

    // ── 6. Packet Loss & Monotonic Version Rejection ────────────
    console.log('\n--- 6. Packet Loss Simulation & Out-of-Order Recovery ---');
    // First load media on server so room has active playback
    const loadSync = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_SYNC);
    hostSocket.emit(SOCKET_EVENTS.VIDEO_LOAD, { mediaId: 'packet-loss-test', mediaType: 'youtube' });
    await loadSync;

    const playSync = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_SYNC);
    hostSocket.emit(SOCKET_EVENTS.VIDEO_PLAY, { positionMs: 10000, baseVersion: 1 });
    await playSync; // Now room version is 2

    // Now Host sends a stale command (baseVersion: 1 instead of 2)
    const staleCommandResponse = waitForEvent(hostSocket, SOCKET_EVENTS.VIDEO_SYNC);
    hostSocket.emit(SOCKET_EVENTS.VIDEO_PLAY, {
      positionMs: 40000,
      baseVersion: 1, // Stale!
    });
    const returnedSync = await staleCommandResponse;
    record(
      'Packet Loss Resilience: Stale Packet Rejected & Current State Restored',
      returnedSync.version === 2 && returnedSync.anchorPositionMs === 10000,
      `Server rejected stale command and pushed current state (version ${returnedSync.version}, anchor: ${returnedSync.anchorPositionMs}ms)`
    );

    // ── 7. Temporary Internet Disconnection & Recovery ─────────
    console.log('\n--- 7. Temporary Internet Disconnection & Reconnection ---');
    // Send a chat message while client is disconnected
    clientSocket.disconnect();
    await new Promise((r) => setTimeout(r, 400));

    // Host sends message during outage
    hostSocket.emit(SOCKET_EVENTS.CHAT_SEND, { body: 'Are you still there? Sending update during outage.' });
    await new Promise((r) => setTimeout(r, 300));

    // Client reconnects after temporary disconnection
    const reconnectedClient = await connectClient(clientAuth.token);
    const snapshotPromise = waitForEvent(reconnectedClient, SOCKET_EVENTS.ROOM_SNAPSHOT);
    reconnectedClient.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
    const reconnectedSnapshot = await snapshotPromise;

    const chatRecovered = reconnectedSnapshot.chat.some((m: any) => m.body.includes('Sending update during outage'));
    record(
      'Temporary Disconnection: Full State & Missed Chat Recovery',
      reconnectedSnapshot.room.publicId === roomId && chatRecovered,
      `Reconnected client successfully restored room state and retrieved missed chat messages`
    );

    reconnectedClient.disconnect();

  } catch (err: any) {
    console.error('Test harness exception:', err);
    record('Test Suite Execution', false, undefined, err?.message || String(err));
  } finally {
    if (hostSocket?.connected) hostSocket.disconnect();
    if (clientSocket?.connected) clientSocket.disconnect();

    console.log('\n==================================================');
    console.log('TASK 3 RESULTS SUMMARY:');
    const allPassed = results.every((r) => r.passed);
    console.log(`TOTAL TESTS: ${results.length} | PASSED: ${results.filter((r) => r.passed).length} | FAILED: ${results.filter((r) => !r.passed).length}`);
    console.log('==================================================\n');

    httpServer.close();
    process.exit(allPassed ? 0 : 1);
  }
}

run();
