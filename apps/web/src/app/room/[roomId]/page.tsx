'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Film,
  Users,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize,
  MessageSquare,
  Smile,
  Coffee,
  CheckCircle,
  Share2,
  Lock,
  Unlock,
  Settings,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Radio,
  QrCode,
  Shield,
  HelpCircle,
  Tv,
  FileVideo,
  Clock,
  Monitor,
  Sparkles,
  Send,
  Eye,
  EyeOff,
  X,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { api } from '@/services/api';
import { getSocket } from '@/services/socket';
import { ClockSync, SyncController, computeFileFingerprint } from '@/lib/syncEngine';
import { SOCKET_EVENTS, PlaybackState } from '@vibetogether/shared';
import { QRCodeSVG } from 'qrcode.react';
import { getPendingLocalFile, formatFileSize } from '@/lib/utils';

export default function WatchPartyRoom() {
  const params = useParams();
  const router = useRouter();
  const roomId = params.roomId as string;

  // ─── Room State ───────────────────────────────────────────
  const [room, setRoom] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // ─── Media State ──────────────────────────────────────────
  const [mediaType, setMediaType] = useState<'youtube' | 'local' | 'partyclock' | 'screen'>('youtube');
  const [youtubeId, setYoutubeId] = useState<string>('M7lc1UVf-VE'); // Default demo
  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');
  const [playbackState, setPlaybackState] = useState<PlaybackState>({
    version: 1,
    mediaId: null,
    mediaType: 'youtube',
    status: 'paused',
    anchorPositionMs: 0,
    anchorServerTs: Date.now(),
    rate: 1,
    hostId: '',
    controlMode: 'HOST_ONLY',
    updatedBy: '',
  });

  // ─── Local Video State ────────────────────────────────────
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [fingerprintStatus, setFingerprintStatus] = useState<string>('No file selected');

  // ─── Party Clock State ────────────────────────────────────
  const [partyClockSeconds, setPartyClockSeconds] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);

  // ─── Real-Time Chat & Reactions ───────────────────────────
  const [messages, setMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [reactions, setReactions] = useState<{ id: string; emoji: string; x: number }[]>([]);
  const [activePoll, setActivePoll] = useState<any>(null);
  const [activeBreak, setActiveBreak] = useState<any>(null);
  const [readyCount, setReadyCount] = useState(0);

  // ─── Modals ───────────────────────────────────────────────
  const [showShareModal, setShowShareModal] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['Yes, definitely!', 'No way', 'Maybe later']);
  const [showBreakModal, setShowBreakModal] = useState(false);

  // ─── A/V Controls (LiveKit/Mic) ───────────────────────────
  const [micEnabled, setMicEnabled] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [isMovieModeMic, setIsMovieModeMic] = useState(true);

  // ─── Refs ─────────────────────────────────────────────────
  const socketRef = useRef<any>(null);
  const clockRef = useRef<ClockSync | null>(null);
  const syncControllerRef = useRef<SyncController | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // ─── Initialize Room & Socket ─────────────────────────────
  useEffect(() => {
    let active = true;

    async function init() {
      try {
        let currentUser = null;
        const storedUser = localStorage.getItem('vt_user');
        let token = localStorage.getItem('vt_token');

        if (storedUser && token) {
          currentUser = JSON.parse(storedUser);
        } else {
          const guest = await api.guestLogin(`Guest-${Math.floor(1000 + Math.random() * 9000)}`);
          token = guest.token;
          currentUser = guest.user;
          localStorage.setItem('vt_token', guest.token);
          localStorage.setItem('vt_user', JSON.stringify(guest.user));
        }
        setUser(currentUser);

        // Fetch room info
        const roomData = await api.getRoom(roomId);
        if (!active) return;
        setRoom(roomData);
        setIsHost(roomData.hostId === currentUser.id);
        if (roomData.mediaType) setMediaType(roomData.mediaType);

        // Check if a saved YouTube URL exists for this room
        const savedYt = sessionStorage.getItem(`room_${roomId}_yt`);
        if (savedYt) {
          const match = savedYt.match(/(?:youtu\.be\/|v=)([\w-]{11})/);
          if (match) setYoutubeId(match[1]);
        }

        // Setup Socket
        const socket = getSocket(token);
        socketRef.current = socket;

        // Setup Clock sync
        const clock = new ClockSync(socket);
        clock.start();
        clockRef.current = clock;

        // Join room via socket
        socket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });

        // Auto-load pending local video file from party creator if available
        const pendingLocal = getPendingLocalFile(roomId);
        if (pendingLocal) {
          setLocalFile(pendingLocal);
          const objUrl = URL.createObjectURL(pendingLocal);
          setLocalVideoUrl(objUrl);
          setMediaType('local');
          computeFileFingerprint(pendingLocal, 7200).then((fp) => {
            setFingerprintStatus(`Verified: ${fp.name} (${formatFileSize(fp.sizeBytes)})`);
            socket.emit(SOCKET_EVENTS.VIDEO_LOAD, {
              mediaType: 'local',
              mediaId: fp.partialHash,
              title: fp.name,
            });
          }).catch(() => {
            setFingerprintStatus(`Loaded: ${pendingLocal.name}`);
          });
        }

        socket.on(SOCKET_EVENTS.ROOM_SNAPSHOT, (snapshot: any) => {
          if (!active) return;
          setParticipants(snapshot.participants || []);
          if (snapshot.playback) {
            setPlaybackState(snapshot.playback);
            if (snapshot.playback.mediaType) setMediaType(snapshot.playback.mediaType);
            if (snapshot.playback.mediaId && snapshot.playback.mediaType === 'youtube') {
              setYoutubeId(snapshot.playback.mediaId);
            }
          }
        });

        socket.on(SOCKET_EVENTS.ROOM_PARTICIPANT_JOINED, (data: any) => {
          setParticipants((prev) => [...prev, data]);
        });

        socket.on(SOCKET_EVENTS.ROOM_PARTICIPANT_LEFT, (data: any) => {
          setParticipants((prev) => prev.filter((p) => p.socketId !== data.socketId));
        });

        socket.on(SOCKET_EVENTS.VIDEO_SYNC, (state: PlaybackState) => {
          setPlaybackState(state);
          applyVideoSync(state);
        });

        socket.on(SOCKET_EVENTS.CHAT_MESSAGE, (msg: any) => {
          setMessages((prev) => [...prev, msg]);
        });

        socket.on(SOCKET_EVENTS.REACTION_BROADCAST, (data: any) => {
          triggerReaction(data.emoji);
        });

        socket.on(SOCKET_EVENTS.POLL_STARTED, (poll: any) => {
          setActivePoll(poll);
        });

        socket.on(SOCKET_EVENTS.POLL_UPDATE, (update: any) => {
          setActivePoll((prev: any) => (prev ? { ...prev, ...update } : prev));
        });

        socket.on(SOCKET_EVENTS.BREAK_STARTED, (brk: any) => {
          setActiveBreak(brk);
        });

        socket.on(SOCKET_EVENTS.BREAK_END, () => {
          setActiveBreak(null);
        });

        socket.on(SOCKET_EVENTS.READY_START, () => {
          setReadyCount(0);
        });

        socket.on(SOCKET_EVENTS.READY_STATUS, (data: any) => {
          setReadyCount(data.readyCount);
        });

        setIsLoading(false);
      } catch (err: any) {
        if (!active) return;
        setError(err.message || 'Failed to load room');
        setIsLoading(false);
      }
    }

    init();

    return () => {
      active = false;
      clockRef.current?.stop();
      if (socketRef.current) {
        socketRef.current.emit(SOCKET_EVENTS.ROOM_LEAVE, { publicId: roomId });
      }
    };
  }, [roomId]);

  // Scroll chat on new messages
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Load YouTube IFrame API
  useEffect(() => {
    if (mediaType !== 'youtube') return;

    if (!(window as any).YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);

      (window as any).onYouTubeIframeAPIReady = () => {
        initYouTubePlayer(youtubeId);
      };
    } else {
      initYouTubePlayer(youtubeId);
    }
  }, [mediaType, youtubeId]);

  function initYouTubePlayer(videoId: string) {
    if (ytPlayerRef.current) {
      ytPlayerRef.current.loadVideoById(videoId);
      return;
    }

    const player = new (window as any).YT.Player('yt-player-container', {
      height: '100%',
      width: '100%',
      videoId,
      playerVars: {
        autoplay: 0,
        controls: 1,
        modestbranding: 1,
        rel: 0,
      },
      events: {
        onReady: (event: any) => {
          ytPlayerRef.current = event.target;
        },
        onStateChange: (event: any) => {
          handleYouTubeStateChange(event);
        },
      },
    });
  }

  function handleYouTubeStateChange(event: any) {
    if (!socketRef.current) return;
    const playerState = event.data;
    const currentTimeMs = Math.round(ytPlayerRef.current.getCurrentTime() * 1000);

    // 1 = PLAYING, 2 = PAUSED
    if (playerState === 1 && playbackState.status !== 'playing') {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PLAY, {
        baseVersion: playbackState.version,
        positionMs: currentTimeMs,
      });
    } else if (playerState === 2 && playbackState.status !== 'paused') {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PAUSE, {
        baseVersion: playbackState.version,
        positionMs: currentTimeMs,
      });
    }
  }

  function applyVideoSync(state: PlaybackState) {
    if (mediaType === 'youtube' && ytPlayerRef.current) {
      const currentPosSec = ytPlayerRef.current.getCurrentTime?.() || 0;
      const targetPosSec = state.anchorPositionMs / 1000;

      if (Math.abs(currentPosSec - targetPosSec) > 1.5) {
        ytPlayerRef.current.seekTo(targetPosSec, true);
      }

      if (state.status === 'playing') {
        ytPlayerRef.current.playVideo();
      } else {
        ytPlayerRef.current.pauseVideo();
      }
    } else if (mediaType === 'local' && localVideoRef.current) {
      const video = localVideoRef.current;
      const targetPosSec = state.anchorPositionMs / 1000;

      if (Math.abs(video.currentTime - targetPosSec) > 1.5) {
        video.currentTime = targetPosSec;
      }

      if (state.status === 'playing') {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    } else if (mediaType === 'partyclock') {
      setPartyClockSeconds(Math.floor(state.anchorPositionMs / 1000));
    }
  }

  // Handle Play/Pause clicks
  const togglePlayPause = () => {
    if (!socketRef.current) return;
    const isPlaying = playbackState.status === 'playing';

    let currentPosMs = 0;
    if (mediaType === 'youtube' && ytPlayerRef.current) {
      currentPosMs = Math.round(ytPlayerRef.current.getCurrentTime() * 1000);
    } else if (mediaType === 'local' && localVideoRef.current) {
      currentPosMs = Math.round(localVideoRef.current.currentTime * 1000);
    } else if (mediaType === 'partyclock') {
      currentPosMs = partyClockSeconds * 1000;
    }

    if (isPlaying) {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PAUSE, {
        baseVersion: playbackState.version,
        positionMs: currentPosMs,
      });
    } else {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PLAY, {
        baseVersion: playbackState.version,
        positionMs: currentPosMs,
      });
    }
  };

  // Handle Local File Selection
  const handleLocalFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLocalFile(file);
    const url = URL.createObjectURL(file);
    setLocalVideoUrl(url);

    // Compute fingerprint
    setFingerprintStatus('Verifying file integrity...');
    const fp = await computeFileFingerprint(file, 7200);
    setFingerprintStatus(`Verified: ${fp.name} (${(fp.sizeBytes / 1024 / 1024).toFixed(1)} MB)`);

    if (socketRef.current) {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_LOAD, {
        mediaType: 'local',
        mediaId: fp.partialHash,
        title: fp.name,
      });
    }
  };

  // Handle YouTube Load
  const handleLoadYouTubeUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const match = youtubeUrlInput.match(/(?:youtu\.be\/|v=)([\w-]{11})/);
    if (match) {
      const vId = match[1];
      setYoutubeId(vId);
      if (socketRef.current) {
        socketRef.current.emit(SOCKET_EVENTS.VIDEO_LOAD, {
          mediaType: 'youtube',
          mediaId: vId,
        });
      }
      setYoutubeUrlInput('');
    } else {
      alert('Invalid YouTube URL');
    }
  };

  // Chat message sending
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !socketRef.current) return;

    socketRef.current.emit(SOCKET_EVENTS.CHAT_SEND, { body: chatInput.trim() });
    setChatInput('');
  };

  // Floating Reaction Animation
  const triggerReaction = (emoji: string) => {
    const id = Math.random().toString();
    const x = Math.floor(Math.random() * 80) + 10;
    setReactions((prev) => [...prev, { id, emoji, x }]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2000);
  };

  const sendReaction = (emoji: string) => {
    if (socketRef.current) {
      socketRef.current.emit(SOCKET_EVENTS.REACTION_SEND, { emoji });
    }
    triggerReaction(emoji);
  };

  // Start 3-2-1 Countdown for Party Clock / Resuming
  const triggerCountdown = () => {
    let count = 3;
    setCountdown(count);
    const interval = setInterval(() => {
      count--;
      if (count <= 0) {
        clearInterval(interval);
        setCountdown(null);
        togglePlayPause();
      } else {
        setCountdown(count);
      }
    }, 1000);
  };

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-[#7c5cff] to-[#3ea6ff] animate-spin flex items-center justify-center">
          <Film className="w-6 h-6 text-white" />
        </div>
        <p className="text-sm text-[#a0a0b8]">Entering Watch Party Room...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center space-y-4 px-4 text-center">
        <AlertCircle className="w-12 h-12 text-red-400" />
        <h2 className="text-xl font-bold text-white">Unable to Enter Party</h2>
        <p className="text-xs text-[#a0a0b8] max-w-sm">{error}</p>
        <Button variant="secondary" onClick={() => router.push('/join')}>
          Try Another Room Code
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-[1700px] mx-auto px-2 sm:px-4 lg:px-6 py-4 space-y-4">
      {/* ─── Top Bar ────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 glass-panel px-4 py-3 border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#7c5cff]/20 border border-[#7c5cff]/30 flex items-center justify-center text-[#7c5cff]">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-white tracking-tight">{room?.name || 'Watch Party'}</h1>
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-[#a0a0b8] uppercase font-mono tracking-wider">
                {roomId}
              </span>
            </div>
            <p className="text-[11px] text-[#6b6b80]">
              Mode: <span className="text-[#3ea6ff] capitalize font-medium">{mediaType}</span> •{' '}
              {isHost ? 'You are the Host' : 'Viewer'}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <Button variant="glass" size="sm" onClick={() => setShowBreakModal(true)}>
            <Coffee className="w-4 h-4 mr-1.5 text-amber-400" />
            Break Timer
          </Button>
          <Button variant="glass" size="sm" onClick={() => setShowPollModal(true)}>
            <Sparkles className="w-4 h-4 mr-1.5 text-[#7c5cff]" />
            Poll
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setShowShareModal(true)}>
            <Share2 className="w-4 h-4 mr-1.5 text-[#3ea6ff]" />
            Invite
          </Button>
        </div>
      </div>

      {/* ─── Main Grid: Player (Left) + Sidebar (Right) ──────── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Left Column: Video Player & Media Controls (3 cols) */}
        <div className="lg:col-span-3 space-y-4">
          <div className="relative aspect-video rounded-2xl overflow-hidden glass-panel border-white/15 bg-black shadow-2xl flex items-center justify-center">
            {/* Reaction Float Layer */}
            <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
              {reactions.map((r) => (
                <div
                  key={r.id}
                  style={{ left: `${r.x}%` }}
                  className="absolute bottom-6 text-3xl animate-bounce transition-all duration-1000 transform -translate-y-24 opacity-80"
                >
                  {r.emoji}
                </div>
              ))}
            </div>

            {/* Countdown Overlay */}
            {countdown !== null && (
              <div className="absolute inset-0 z-40 bg-black/80 flex items-center justify-center">
                <span className="text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-[#7c5cff] to-[#3ea6ff] animate-pulse">
                  {countdown}
                </span>
              </div>
            )}

            {/* Active Break Overlay */}
            {activeBreak && (
              <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center space-y-3">
                <Coffee className="w-12 h-12 text-amber-400 animate-bounce" />
                <h3 className="text-xl font-bold text-white capitalize">{activeBreak.type} Break in Progress</h3>
                <p className="text-xs text-[#a0a0b8]">Playback paused for everyone to grab snacks or stretch.</p>
                {isHost && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => socketRef.current?.emit(SOCKET_EVENTS.BREAK_END)}
                  >
                    End Break Early & Resume
                  </Button>
                )}
              </div>
            )}

            {/* 1. YouTube Mode */}
            {mediaType === 'youtube' && (
              <div className="w-full h-full">
                <div id="yt-player-container" className="w-full h-full" />
              </div>
            )}

            {/* 2. Local Video Mode */}
            {mediaType === 'local' && (
              <div className="w-full h-full relative flex items-center justify-center bg-black/95">
                {localVideoUrl ? (
                  <div className="relative w-full h-full group">
                    <video
                      ref={localVideoRef}
                      src={localVideoUrl}
                      className="w-full h-full object-contain"
                      controls
                      playsInline
                    />
                    {/* Top overlay metadata bar */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10 text-xs">
                      <div className="flex items-center gap-2 text-white">
                        <FileVideo className="w-4 h-4 text-violet-400" />
                        <span className="font-semibold truncate max-w-xs">{localFile?.name || room?.mediaTitle || 'Local Video'}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-mono">
                          Zero Upload Sync
                        </span>
                      </div>
                      <label className="cursor-pointer">
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/ogg,video/quicktime,video/x-matroska,.mkv"
                          className="hidden"
                          onChange={handleLocalFileSelect}
                        />
                        <span className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors">
                          Switch File
                        </span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) {
                        const syntheticEvent = { target: { files: [file] } } as any;
                        handleLocalFileSelect(syntheticEvent);
                      }
                    }}
                    className="text-center p-8 space-y-4 max-w-md mx-auto"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-violet-500/10 border border-violet-500/30 flex items-center justify-center text-violet-400 mx-auto shadow-lg shadow-violet-500/20">
                      <FileVideo className="w-8 h-8" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-lg font-bold text-white">Select Your Local Video File</h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        To watch together with {isHost ? 'friends' : 'the host'}, select your local copy of this video on your device.
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-2 text-[10px] text-zinc-500">
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">MP4</span>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">MKV</span>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">WEBM</span>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">MOV</span>
                    </div>

                    <label className="inline-block cursor-pointer">
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/ogg,video/quicktime,video/x-matroska,.mkv"
                        className="hidden"
                        onChange={handleLocalFileSelect}
                      />
                      <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 text-white text-xs font-bold hover:opacity-95 shadow-lg shadow-violet-500/25 transition-all">
                        <FileVideo className="w-4 h-4" /> Choose Video File
                      </span>
                    </label>

                    <p className="text-[11px] text-emerald-400/90 font-medium">
                      🔒 100% Private: Video plays directly from your disk with zero server uploads.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 3. Party Clock Mode (Any OTT) */}
            {mediaType === 'partyclock' && (
              <div className="text-center p-8 space-y-4">
                <Clock className="w-16 h-16 text-[#3ea6ff] mx-auto" />
                <h3 className="text-xl font-bold text-white">Party Clock Active (Any OTT)</h3>
                <div className="text-5xl font-mono font-bold text-white tracking-widest bg-white/5 py-4 px-6 rounded-2xl inline-block border border-white/10">
                  {Math.floor(partyClockSeconds / 3600)}:
                  {Math.floor((partyClockSeconds % 3600) / 60).toString().padStart(2, '0')}:
                  {(partyClockSeconds % 60).toString().padStart(2, '0')}
                </div>
                <p className="text-xs text-[#a0a0b8] max-w-md mx-auto">
                  Align your Netflix, Prime Video, or TV to this exact party clock time. Hit Sync Play when everyone is ready.
                </p>
                <div className="flex justify-center gap-3">
                  <Button variant="primary" onClick={triggerCountdown}>
                    <Play className="w-4 h-4 mr-2" /> Start 3-2-1 Countdown
                  </Button>
                </div>
              </div>
            )}

            {/* 4. Screen Share Mode */}
            {mediaType === 'screen' && (
              <div className="text-center p-6 space-y-3">
                <Monitor className="w-12 h-12 text-emerald-400 mx-auto" />
                <h3 className="text-base font-semibold text-white">Screen Share Session</h3>
                <p className="text-xs text-[#a0a0b8] max-w-sm">
                  WebRTC tab & window stream with system audio. Note: Commercial streaming apps with DRM will show black.
                </p>
                <Button variant="primary" size="sm">
                  Share My Screen
                </Button>
              </div>
            )}
          </div>

          {/* Video Control Bar */}
          <GlassCard className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="primary" size="sm" onClick={togglePlayPause}>
                {playbackState.status === 'playing' ? (
                  <Pause className="w-4 h-4 mr-1.5" />
                ) : (
                  <Play className="w-4 h-4 mr-1.5 fill-white" />
                )}
                {playbackState.status === 'playing' ? 'Pause' : 'Play'}
              </Button>

              {/* Media Switcher Buttons */}
              <div className="hidden sm:flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                <button
                  onClick={() => setMediaType('youtube')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    mediaType === 'youtube' ? 'bg-[#7c5cff] text-white' : 'text-[#a0a0b8] hover:text-white'
                  }`}
                >
                  YouTube
                </button>
                <button
                  onClick={() => setMediaType('local')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    mediaType === 'local' ? 'bg-[#7c5cff] text-white' : 'text-[#a0a0b8] hover:text-white'
                  }`}
                >
                  Local
                </button>
                <button
                  onClick={() => setMediaType('partyclock')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    mediaType === 'partyclock' ? 'bg-[#7c5cff] text-white' : 'text-[#a0a0b8] hover:text-white'
                  }`}
                >
                  Party Clock
                </button>
              </div>
            </div>

            {/* Quick URL load for YouTube */}
            {mediaType === 'youtube' && (
              <form onSubmit={handleLoadYouTubeUrl} className="flex items-center gap-2 flex-1 max-w-sm">
                <input
                  type="text"
                  placeholder="Paste YouTube Link..."
                  value={youtubeUrlInput}
                  onChange={(e) => setYoutubeUrlInput(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#7c5cff]"
                />
                <Button variant="secondary" size="sm" type="submit">
                  Load
                </Button>
              </form>
            )}

            {/* Emoji Reactions Bar */}
            <div className="flex items-center gap-1.5">
              {['🔥', '🍿', '❤️', '😂', '🤯', '👏'].map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => sendReaction(emoji)}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-sm transition-transform active:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </GlassCard>

          {/* Voice/Video Strip (LiveKit Grid) */}
          <div className="glass-panel p-3 border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-white flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Call: {participants.length} Active
              </span>
              <span className="text-[11px] text-[#6b6b80]">
                {isMovieModeMic ? 'Movie Mode Mic: Hold Space to Talk' : 'Open Mic'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant={micEnabled ? 'primary' : 'glass'}
                size="sm"
                onClick={() => setMicEnabled(!micEnabled)}
              >
                {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </Button>
              <Button
                variant={camEnabled ? 'primary' : 'glass'}
                size="sm"
                onClick={() => setCamEnabled(!camEnabled)}
              >
                {camEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              </Button>
            </div>
          </div>
        </div>

        {/* Right Column: Chat, Polls & Participants (1 col) */}
        <div className="space-y-4 flex flex-col h-[650px] lg:h-auto">
          {/* Active Poll Card */}
          {activePoll && (
            <GlassCard glow="purple" className="p-4 border-[#7c5cff]/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-[#7c5cff] uppercase tracking-wider">Live Poll</span>
                <span className="text-[10px] text-[#a0a0b8]">{activePoll.totalVotes || 0} votes</span>
              </div>
              <h4 className="text-xs font-bold text-white">{activePoll.question}</h4>
              <div className="space-y-1.5 pt-1">
                {activePoll.options.map((opt: string, idx: number) => {
                  const votes = activePoll.tally?.[idx] || 0;
                  const total = activePoll.totalVotes || 1;
                  const pct = Math.round((votes / total) * 100);
                  return (
                    <button
                      key={idx}
                      onClick={() =>
                        socketRef.current?.emit(SOCKET_EVENTS.POLL_VOTE, {
                          pollId: activePoll.pollId || activePoll.id,
                          optionIndex: idx,
                        })
                      }
                      className="w-full text-left relative overflow-hidden rounded-lg bg-white/5 p-2 text-xs text-white border border-white/5 hover:border-[#7c5cff]/50 transition-colors"
                    >
                      <div
                        style={{ width: `${pct}%` }}
                        className="absolute inset-0 bg-[#7c5cff]/20 -z-10 transition-all duration-300"
                      />
                      <div className="flex justify-between">
                        <span>{opt}</span>
                        <span className="text-[10px] text-[#a0a0b8]">{pct}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </GlassCard>
          )}

          {/* Chat Container */}
          <GlassCard className="flex-1 flex flex-col p-4 border-white/10 overflow-hidden min-h-[380px]">
            <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#3ea6ff]" />
                Party Chat
              </span>
              <span className="text-[10px] text-[#6b6b80]">Use ||spoiler|| to blur</span>
            </div>

            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[11px] text-[#6b6b80] text-center">
                  Say hi to everyone in the party! 👋
                </div>
              ) : (
                messages.map((m, idx) => {
                  const isSpoiler = m.body.includes('||');
                  return (
                    <div key={idx} className="text-xs bg-white/5 p-2 rounded-xl border border-white/5 space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#7c5cff] text-[11px]">{m.displayName}</span>
                        <span className="text-[9px] text-[#6b6b80]">
                          {new Date(m.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[#f0f0f5] break-words">
                        {isSpoiler ? (
                          <span className="blur-sm hover:blur-none transition-all cursor-pointer bg-white/10 px-1 rounded select-none">
                            {m.body.replace(/\|\|/g, '')}
                          </span>
                        ) : (
                          m.body
                        )}
                      </p>
                    </div>
                  );
                })
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Chat Input */}
            <form onSubmit={handleSendMessage} className="mt-3 flex gap-2">
              <input
                type="text"
                placeholder="Type a message..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7c5cff]"
              />
              <Button variant="primary" size="sm" type="submit">
                <Send className="w-3.5 h-3.5" />
              </Button>
            </form>
          </GlassCard>

          {/* Participants Card */}
          <GlassCard className="p-3 border-white/10">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#7c5cff]" />
                Friends in Room ({participants.length})
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {participants.map((p, idx) => (
                <div
                  key={idx}
                  className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-white flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{p.displayName || 'Guest'}</span>
                  {p.role === 'HOST' && <span className="text-[9px] text-amber-400 font-bold">HOST</span>}
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>

      {/* ─── Share / QR Invite Modal ──────────────────────────── */}
      <Modal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title="Invite Friends to Watch Party"
      >
        <div className="space-y-4 text-center">
          <p className="text-xs text-[#a0a0b8]">Scan this QR code with your phone or copy the direct room link:</p>
          <div className="flex justify-center p-4 bg-white rounded-2xl w-fit mx-auto shadow-xl">
            <QRCodeSVG value={typeof window !== 'undefined' ? window.location.href : `https://vibetogether.com/room/${roomId}`} size={180} />
          </div>
          <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between text-xs text-white">
            <span className="truncate mr-2 font-mono">
              {typeof window !== 'undefined' ? window.location.href : `/room/${roomId}`}
            </span>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                alert('Room invite link copied to clipboard!');
              }}
            >
              Copy Link
            </Button>
          </div>
        </div>
      </Modal>

      {/* ─── Poll Create Modal ───────────────────────────────── */}
      <Modal
        isOpen={showPollModal}
        onClose={() => setShowPollModal(false)}
        title="Create Party Poll"
      >
        <div className="space-y-3">
          <Input
            label="Question"
            placeholder="e.g. Rate this plot twist 1-10?"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
          />
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#a0a0b8]">Options</label>
            {pollOptions.map((opt, idx) => (
              <Input
                key={idx}
                placeholder={`Option ${idx + 1}`}
                value={opt}
                onChange={(e) => {
                  const newOpts = [...pollOptions];
                  newOpts[idx] = e.target.value;
                  setPollOptions(newOpts);
                }}
              />
            ))}
          </div>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              if (!pollQuestion.trim()) return;
              socketRef.current?.emit(SOCKET_EVENTS.POLL_CREATE, {
                question: pollQuestion.trim(),
                options: pollOptions.filter((o) => o.trim()),
              });
              setShowPollModal(false);
              setPollQuestion('');
            }}
          >
            Launch Poll
          </Button>
        </div>
      </Modal>

      {/* ─── Break Timer Modal ───────────────────────────────── */}
      <Modal
        isOpen={showBreakModal}
        onClose={() => setShowBreakModal(false)}
        title="Start Synchronized Break"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#a0a0b8]">
            This will pause playback for all participants with a visible shared countdown clock.
          </p>
          <div className="grid grid-cols-3 gap-3">
            {[
              { type: 'snack', label: '🍿 Popcorn (3m)', duration: 180 },
              { type: 'bathroom', label: '🚻 Bathroom (5m)', duration: 300 },
              { type: 'custom', label: '☕ Stretch (10m)', duration: 600 },
            ].map((b) => (
              <button
                key={b.type}
                onClick={() => {
                  socketRef.current?.emit(SOCKET_EVENTS.BREAK_START, {
                    type: b.type,
                    durationSec: b.duration,
                  });
                  setShowBreakModal(false);
                }}
                className="p-3 rounded-xl bg-white/5 border border-white/10 hover:border-[#7c5cff] hover:bg-[#7c5cff]/10 text-xs text-white font-medium transition-colors text-center"
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
