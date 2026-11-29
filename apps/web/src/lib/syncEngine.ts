import type { PlaybackState } from '@vibetogether/shared';
import { Socket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@vibetogether/shared';

export interface ClockSyncResult {
  offset: number; // serverNow - clientNow
  rtt: number;
}

export class ClockSync {
  private offset = 0;
  private samples: ClockSyncResult[] = [];
  private syncInterval: any = null;

  constructor(private socket: Socket) {
    this.socket.on(SOCKET_EVENTS.CLOCK_PONG, (data: { t0: number; ts: number }) => {
      const t1 = Date.now();
      const rtt = t1 - data.t0;
      const offset = data.ts + rtt / 2 - t1;

      this.samples.push({ offset, rtt });
      if (this.samples.length > 8) {
        this.samples.shift();
      }

      // Compute median offset of lowest RTT samples
      const sortedByRtt = [...this.samples].sort((a, b) => a.rtt - b.rtt);
      const bestSamples = sortedByRtt.slice(0, Math.min(5, sortedByRtt.length));
      const medianOffset = bestSamples[Math.floor(bestSamples.length / 2)].offset;

      // Smooth offset updates using EMA
      this.offset = this.offset === 0 ? medianOffset : this.offset * 0.7 + medianOffset * 0.3;
    });
  }

  public start() {
    this.ping();
    this.syncInterval = setInterval(() => this.ping(), 30000);
  }

  public stop() {
    if (this.syncInterval) clearInterval(this.syncInterval);
  }

  public ping() {
    this.socket.emit(SOCKET_EVENTS.CLOCK_PING, { t0: Date.now() });
  }

  public serverNow(): number {
    return Date.now() + this.offset;
  }

  public getOffset(): number {
    return this.offset;
  }
}

export class SyncController {
  private lastHardSeek = 0;
  private suppressNextEvent = false;

  constructor(
    private clock: ClockSync,
    private getLocalPositionMs: () => number,
    private seekToMs: (posMs: number) => void,
    private setPlaybackRate: (rate: number) => void,
  ) { }

  public isSuppressed(): boolean {
    if (this.suppressNextEvent) {
      this.suppressNextEvent = false;
      return true;
    }
    return false;
  }

  public triggerSuppression() {
    this.suppressNextEvent = true;
  }

  public computeExpectedPositionMs(state: PlaybackState): number {
    if (state.status !== 'playing') {
      return state.anchorPositionMs;
    }
    const elapsedMs = (this.clock.serverNow() - state.anchorServerTs) * (state.rate || 1);
    return Math.max(0, state.anchorPositionMs + elapsedMs);
  }

  public checkDrift(state: PlaybackState, isBuffering = false) {
    if (state.status !== 'playing' || isBuffering) {
      this.setPlaybackRate(1.0);
      return;
    }

    const expected = this.computeExpectedPositionMs(state);
    const actual = this.getLocalPositionMs();
    const driftMs = actual - expected; // + ahead, - behind

    const absDrift = Math.abs(driftMs);

    // < 250ms drift: perfect sync
    if (absDrift < 250) {
      this.setPlaybackRate(1.0);
      return;
    }

    // 250ms - 2000ms: soft rate nudge
    if (absDrift <= 2000) {
      if (driftMs > 0) {
        // ahead -> slow down slightly
        this.setPlaybackRate(0.95);
      } else {
        // behind -> speed up slightly
        this.setPlaybackRate(1.05);
      }
      return;
    }

    // > 2000ms: hard seek with 1s cooldown
    const now = Date.now();
    if (now - this.lastHardSeek > 1000) {
      this.lastHardSeek = now;
      this.triggerSuppression();
      this.seekToMs(expected);
      this.setPlaybackRate(1.0);
    }
  }
}

// ─── Local Video Fingerprint Computation ─────────────────────
export async function computeFileFingerprint(file: File, durationSec: number): Promise<{
  name: string;
  sizeBytes: number;
  durationSec: number;
  mimeType: string;
  partialHash: string;
}> {
  const CHUNK_SIZE = 1024 * 1024; // 1 MB
  const size = file.size;

  let bufferToHash: Uint8Array;
  if (size <= CHUNK_SIZE * 2) {
    bufferToHash = new Uint8Array(await file.arrayBuffer());
  } else {
    const head = new Uint8Array(await file.slice(0, CHUNK_SIZE).arrayBuffer());
    const tail = new Uint8Array(await file.slice(size - CHUNK_SIZE, size).arrayBuffer());
    bufferToHash = new Uint8Array(head.length + tail.length);
    bufferToHash.set(head, 0);
    bufferToHash.set(tail, head.length);
  }

  const hashBuffer = await crypto.subtle.digest('SHA-256', bufferToHash as unknown as BufferSource);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const partialHash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

  return {
    name: file.name,
    sizeBytes: file.size,
    durationSec: Math.round(durationSec),
    mimeType: file.type || 'video/mp4',
    partialHash,
  };
}
