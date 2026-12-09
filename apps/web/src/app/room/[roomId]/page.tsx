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
  LogOut,
  PictureInPicture2,
  PanelRightClose,
  PanelRightOpen,
  Wifi,
  WifiOff,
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
import { getPendingLocalFile, formatFileSize, parseYouTubeVideoId } from '@/lib/utils';
import {
  saveLocalFileToStorage,
  getLocalFileFromStorage,
  updateLocalFilePosition,
} from '@/lib/localFileStorage';
import {
  Room as LiveKitRoom,
  RoomEvent,
  Track,
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  LocalVideoTrack,
  ConnectionQuality,
} from 'livekit-client';
import { ChatPanelContent } from '@/components/room/ChatPanelContent';
import { FloatingChatPanel } from '@/components/room/FloatingChatPanel';
import { ChatNotificationToast } from '@/components/room/ChatNotificationToast';
import { AudioMixerPopover } from '@/components/room/AudioMixerPopover';
import { MiniCameraOverlay } from '@/components/room/MiniCameraOverlay';
import { RemoteParticipantTile } from '@/components/room/RemoteParticipantTile';
import type { ChatMessage, ChatNotificationItem, NetworkStatus } from '@/components/room/types';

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
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [isFloatingChatOpen, setIsFloatingChatOpen] = useState(false);
  const [isFloatingChatMinimized, setIsFloatingChatMinimized] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isSidebarInViewport, setIsSidebarInViewport] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [chatNotifications, setChatNotifications] = useState<ChatNotificationItem[]>([]);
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

  // ─── A/V Controls (LiveKit Single Source of Truth) ────────
  const [micEnabled, setMicEnabled] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [lkConnected, setLkConnected] = useState(false);
  const [lkConnecting, setLkConnecting] = useState(false);
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>('unknown');
  const [remoteParticipants, setRemoteParticipants] = useState<RemoteParticipant[]>([]);
  const [activeSpeakers, setActiveSpeakers] = useState<string[]>([]);
  const [peerAvStates, setPeerAvStates] = useState<Record<string, { micEnabled: boolean; camEnabled: boolean }>>({});
  const [localVideoTrack, setLocalVideoTrack] = useState<LocalVideoTrack | null>(null);
  const [isMiniCameraOpen, setIsMiniCameraOpen] = useState(false);

  // ─── Independent Movie & Voice Audio + Auto-Ducking ──────
  const [movieVolume, setMovieVolume] = useState(100);
  const [autoDuckEnabled, setAutoDuckEnabled] = useState(false);
  const [friendVolumes, setFriendVolumes] = useState<Record<string, number>>({});
  const [isDuckingActive, setIsDuckingActive] = useState(false);

  const lkRoomRef = useRef<LiveKitRoom | null>(null);
  const localVideoRefPreview = useRef<HTMLVideoElement | null>(null);
  const miniLocalVideoRef = useRef<HTMLVideoElement | null>(null);
  const camEnabledRef = useRef(false);
  const micEnabledRef = useRef(false);
  const userRef = useRef<any>(null);
  const sidebarChatRef = useRef<HTMLDivElement | null>(null);
  const isChatVisibleRef = useRef(true);
  const seenNotificationMsgIdsRef = useRef<Set<string>>(new Set());
  const typingTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const currentAppliedMovieVolRef = useRef(100);

  // ─── Toast Alerts (Participant Offline/Online) ────────────
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'warn' | 'success' } | null>(null);
  const showToast = (message: string, type: 'info' | 'warn' | 'success' = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 4500);
  };

  // ─── Refs & Loop Prevention ───────────────────────────────
  const socketRef = useRef<any>(null);
  const clockRef = useRef<ClockSync | null>(null);
  const syncControllerRef = useRef<SyncController | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const playbackStateRef = useRef<PlaybackState>(playbackState);
  playbackStateRef.current = playbackState;
  const isInternalSyncRef = useRef(false);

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
        userRef.current = currentUser;

        // Fetch room info
        const roomData = await api.getRoom(roomId);
        if (!active) return;
        setRoom(roomData);
        setIsHost(roomData.hostId === currentUser.id);
        if (roomData.mediaType) setMediaType(roomData.mediaType);

        // Ensure room membership before requesting LiveKit token (supports direct invite links)
        const alreadyMember =
          roomData.hostId === currentUser.id ||
          (Array.isArray(roomData.participants) &&
            roomData.participants.some(
              (p: any) => p.userId === currentUser.id || p.guestId === currentUser.id
            ));
        if (!alreadyMember && !roomData.hasPassword) {
          await api.joinRoom(roomId, { displayName: currentUser.name }).catch(() => {});
        }

        // Connect LiveKit audio/video call using verified token
        connectLiveKit(token);

        // Check if a saved YouTube URL exists for this room
        const savedYt = sessionStorage.getItem(`room_${roomId}_yt`);
        let initialYtId = '';
        if (savedYt) {
          const match = parseYouTubeVideoId(savedYt) || (savedYt.length === 11 ? savedYt : null);
          if (match) {
            initialYtId = match;
            setYoutubeId(match);
          }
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

        // If host has a saved YouTube video, load it on the server immediately
        if (roomData.hostId === currentUser.id && initialYtId) {
          socket.emit(SOCKET_EVENTS.VIDEO_LOAD, {
            mediaType: 'youtube',
            mediaId: initialYtId,
            title: 'YouTube Watch Party',
          });
        }

        // Auto-load local video file (from pending memory or IndexedDB persistence across refreshes)
        let resolvedLocalFile = getPendingLocalFile(roomId);
        let savedPositionSec = 0;
        if (!resolvedLocalFile) {
          const cached = await getLocalFileFromStorage(roomId);
          if (cached) {
            resolvedLocalFile = cached.file;
            savedPositionSec = cached.lastPositionSec || 0;
          }
        }
        if (resolvedLocalFile) {
          setLocalFile(resolvedLocalFile);
          const objUrl = URL.createObjectURL(resolvedLocalFile);
          setLocalVideoUrl(objUrl);
          setMediaType('local');
          saveLocalFileToStorage(roomId, resolvedLocalFile, savedPositionSec);

          computeFileFingerprint(resolvedLocalFile, 7200).then((fp) => {
            setFingerprintStatus(`Verified: ${fp.name} (${formatFileSize(fp.sizeBytes)})`);
            if (roomData.hostId === currentUser.id) {
              socket.emit(SOCKET_EVENTS.VIDEO_LOAD, {
                roomId,
                publicId: roomId,
                mediaType: 'local',
                mediaId: fp.partialHash,
                title: fp.name,
              });
            }
          }).catch(() => {
            setFingerprintStatus(`Loaded: ${resolvedLocalFile!.name}`);
          });

          if (savedPositionSec > 0) {
            setTimeout(() => {
              if (localVideoRef.current) {
                localVideoRef.current.currentTime = savedPositionSec;
              }
            }, 300);
          }
        }

        const onRoomSnapshot = (snapshot: any) => {
          if (!active) return;
          const pList = snapshot.participants || [];
          setParticipants(pList);
          if (Array.isArray(snapshot.chat)) {
            setMessages(snapshot.chat);
          }
          if (snapshot.avStates) {
            setPeerAvStates((prev) => ({
              ...prev,
              ...snapshot.avStates,
            }));
          }
          if (snapshot.playback) {
            setPlaybackState(snapshot.playback);
            playbackStateRef.current = snapshot.playback;
            if (snapshot.playback.mediaType) setMediaType(snapshot.playback.mediaType);
            if (snapshot.playback.mediaId && snapshot.playback.mediaType === 'youtube') {
              setYoutubeId(snapshot.playback.mediaId);
              if (ytPlayerRef.current?.loadVideoById) {
                ytPlayerRef.current.loadVideoById({
                  videoId: snapshot.playback.mediaId,
                  startSeconds: Math.max(0, Math.floor((snapshot.playback.anchorPositionMs || 0) / 1000)),
                });
              }
            } else if (snapshot.playback.mediaType === 'local') {
              const targetSec = (snapshot.playback.anchorPositionMs || 0) / 1000;
              if (localVideoRef.current && targetSec > 0) {
                localVideoRef.current.currentTime = targetSec;
                if (snapshot.playback.status === 'playing') {
                  localVideoRef.current.play().catch(() => {});
                } else {
                  localVideoRef.current.pause();
                }
              }
            }
          }
        };

        const onParticipantJoined = (data: any) => {
          setParticipants((prev) => {
            if (prev.some((p) => (p.socketId && p.socketId === data.socketId) || (p.userId && p.userId === data.userId))) {
              return prev;
            }
            return [...prev, data];
          });
          showToast(`👋 ${data.displayName || 'A friend'} joined the party!`, 'success');
        };

        const onParticipantLeft = (data: any) => {
          setParticipants((prev) => {
            const leftPerson = prev.find((p) => p.socketId === data.socketId || p.userId === data.userId);
            const name = leftPerson?.displayName || data.displayName || 'A participant';
            showToast(`⚠️ ${name} went offline / left the room`, 'warn');
            return prev.filter((p) => p.socketId !== data.socketId && p.userId !== data.userId);
          });
        };

        const onAvStateBroadcast = (data: {
          socketId?: string;
          userId: string;
          micEnabled?: boolean;
          camEnabled?: boolean;
          mic?: boolean;
          camera?: boolean;
        }) => {
          const micVal = data.micEnabled ?? data.mic ?? false;
          const camVal = data.camEnabled ?? data.camera ?? false;
          setPeerAvStates((prev) => ({
            ...prev,
            ...(data.socketId ? { [data.socketId]: { micEnabled: micVal, camEnabled: camVal } } : {}),
            [data.userId]: { micEnabled: micVal, camEnabled: camVal },
          }));
        };

        const onVideoSync = (state: PlaybackState) => {
          setPlaybackState(state);
          playbackStateRef.current = state;
          if (state.mediaType) {
            setMediaType(state.mediaType);
          }
          if (state.mediaType === 'youtube' && state.mediaId) {
            setYoutubeId((prev) => {
              if (prev !== state.mediaId && ytPlayerRef.current?.loadVideoById) {
                ytPlayerRef.current.loadVideoById({
                  videoId: state.mediaId!,
                  startSeconds: Math.max(0, Math.floor((state.anchorPositionMs || 0) / 1000)),
                });
              }
              return state.mediaId!;
            });
          }
          applyVideoSync(state);
        };

        const onChatMessage = (msg: ChatMessage) => {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));

          const myId = userRef.current?.id;
          const isOwn = !!myId && (msg.userId === myId || msg.guestId === myId);
          if (!isOwn && !isChatVisibleRef.current && !seenNotificationMsgIdsRef.current.has(msg.id)) {
            seenNotificationMsgIdsRef.current.add(msg.id);
            setUnreadCount((c) => c + 1);
            const notifId = `notif_${msg.id}`;
            setChatNotifications((prev) => [
              ...prev.slice(-2),
              {
                id: notifId,
                messageId: msg.id,
                senderName: msg.displayName || 'Friend',
                preview: msg.body,
                createdAt: msg.createdAt,
              },
            ]);
            setTimeout(() => {
              setChatNotifications((prev) => prev.filter((n) => n.id !== notifId));
            }, 5000);
          }
        };

        const onChatEdited = (data: { id: string; body: string; editedAt: string }) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === data.id ? { ...m, body: data.body, editedAt: data.editedAt } : m))
          );
        };

        const onChatReactionUpdated = (data: { messageId: string; reactions: ChatMessage['reactions'] }) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === data.messageId ? { ...m, reactions: data.reactions ?? [] } : m))
          );
        };

        const onChatHistory = (data: { messages: ChatMessage[] }) => {
          if (Array.isArray(data?.messages)) {
            setMessages(data.messages);
          }
        };

        const onChatTypingUpdate = (data: { userId: string; displayName: string; isTyping: boolean }) => {
          if (!data?.userId || data.userId === userRef.current?.id) return;
          const existingTimer = typingTimeoutsRef.current.get(data.userId);
          if (existingTimer) clearTimeout(existingTimer);

          if (data.isTyping) {
            setTypingUsers((prev) => ({ ...prev, [data.userId]: data.displayName || 'Friend' }));
            const timer = setTimeout(() => {
              setTypingUsers((prev) => {
                const next = { ...prev };
                delete next[data.userId];
                return next;
              });
              typingTimeoutsRef.current.delete(data.userId);
            }, 3000);
            typingTimeoutsRef.current.set(data.userId, timer);
          } else {
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[data.userId];
              return next;
            });
          }
        };

        const onSocketReconnect = () => {
          socket.emit(SOCKET_EVENTS.ROOM_JOIN, { publicId: roomId });
        };

        const onReactionBroadcast = (data: any) => triggerReaction(data.emoji);
        const onPollStarted = (poll: any) => setActivePoll(poll);
        const onPollUpdate = (update: any) => setActivePoll((prev: any) => (prev ? { ...prev, ...update } : prev));
        const onBreakStarted = (brk: any) => setActiveBreak(brk);
        const onBreakEnd = () => setActiveBreak(null);
        const onReadyStart = () => setReadyCount(0);
        const onReadyStatus = (data: any) => setReadyCount(data.readyCount);

        socket.on(SOCKET_EVENTS.ROOM_SNAPSHOT, onRoomSnapshot);
        socket.on(SOCKET_EVENTS.ROOM_PARTICIPANT_JOINED, onParticipantJoined);
        socket.on(SOCKET_EVENTS.ROOM_PARTICIPANT_LEFT, onParticipantLeft);
        socket.on(SOCKET_EVENTS.AV_STATE_BROADCAST, onAvStateBroadcast);
        socket.on(SOCKET_EVENTS.VIDEO_SYNC, onVideoSync);
        socket.on(SOCKET_EVENTS.CHAT_MESSAGE, onChatMessage);
        socket.on(SOCKET_EVENTS.CHAT_EDITED, onChatEdited);
        socket.on(SOCKET_EVENTS.CHAT_REACTION_UPDATED, onChatReactionUpdated);
        socket.on(SOCKET_EVENTS.CHAT_HISTORY, onChatHistory);
        socket.on(SOCKET_EVENTS.CHAT_TYPING_UPDATE, onChatTypingUpdate);
        socket.on(SOCKET_EVENTS.REACTION_BROADCAST, onReactionBroadcast);
        socket.on(SOCKET_EVENTS.POLL_STARTED, onPollStarted);
        socket.on(SOCKET_EVENTS.POLL_UPDATE, onPollUpdate);
        socket.on(SOCKET_EVENTS.BREAK_STARTED, onBreakStarted);
        socket.on(SOCKET_EVENTS.BREAK_END, onBreakEnd);
        socket.on(SOCKET_EVENTS.READY_START, onReadyStart);
        socket.on(SOCKET_EVENTS.READY_STATUS, onReadyStatus);
        socket.io.on('reconnect', onSocketReconnect);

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
        socketRef.current.off(SOCKET_EVENTS.ROOM_SNAPSHOT);
        socketRef.current.off(SOCKET_EVENTS.ROOM_PARTICIPANT_JOINED);
        socketRef.current.off(SOCKET_EVENTS.ROOM_PARTICIPANT_LEFT);
        socketRef.current.off(SOCKET_EVENTS.AV_STATE_BROADCAST);
        socketRef.current.off(SOCKET_EVENTS.VIDEO_SYNC);
        socketRef.current.off(SOCKET_EVENTS.CHAT_MESSAGE);
        socketRef.current.off(SOCKET_EVENTS.CHAT_EDITED);
        socketRef.current.off(SOCKET_EVENTS.CHAT_REACTION_UPDATED);
        socketRef.current.off(SOCKET_EVENTS.CHAT_HISTORY);
        socketRef.current.off(SOCKET_EVENTS.CHAT_TYPING_UPDATE);
        socketRef.current.off(SOCKET_EVENTS.REACTION_BROADCAST);
        socketRef.current.off(SOCKET_EVENTS.POLL_STARTED);
        socketRef.current.off(SOCKET_EVENTS.POLL_UPDATE);
        socketRef.current.off(SOCKET_EVENTS.BREAK_STARTED);
        socketRef.current.off(SOCKET_EVENTS.BREAK_END);
        socketRef.current.off(SOCKET_EVENTS.READY_START);
        socketRef.current.off(SOCKET_EVENTS.READY_STATUS);
        socketRef.current.emit(SOCKET_EVENTS.ROOM_LEAVE, { publicId: roomId });
      }
      if (lkRoomRef.current) {
        lkRoomRef.current.disconnect();
        lkRoomRef.current = null;
      }
    };
  }, [roomId]);

  // ─── Track Chat Visibility for In-App Notifications ─────────
  useEffect(() => {
    const el = sidebarChatRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsSidebarInViewport(entry.isIntersecting);
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isSidebarCollapsed]);

  useEffect(() => {
    const floatingOpen = isFloatingChatOpen && !isFloatingChatMinimized;
    const sidebarOpen = !isSidebarCollapsed && isSidebarInViewport;
    const visible = floatingOpen || sidebarOpen;
    isChatVisibleRef.current = visible;
    if (visible) {
      setUnreadCount(0);
    }
  }, [isFloatingChatOpen, isFloatingChatMinimized, isSidebarCollapsed, isSidebarInViewport]);

  // ─── Movie Audio Volume & Auto-Ducking ────────────────────
  useEffect(() => {
    const myId = user?.id;
    const remoteSpeaking =
      activeSpeakers.some((id) => id !== myId) ||
      remoteParticipants.some((rp) => rp.isSpeaking);

    let releaseTimer: ReturnType<typeof setTimeout> | null = null;
    let rampInterval: ReturnType<typeof setInterval> | null = null;

    const applyTargetVolume = (targetVol: number, ducking: boolean) => {
      setIsDuckingActive(ducking);
      if (rampInterval) clearInterval(rampInterval);
      rampInterval = setInterval(() => {
        const current = currentAppliedMovieVolRef.current;
        const diff = targetVol - current;
        if (Math.abs(diff) <= 2) {
          currentAppliedMovieVolRef.current = targetVol;
          ytPlayerRef.current?.setVolume?.(targetVol);
          if (localVideoRef.current) {
            localVideoRef.current.volume = Math.max(0, Math.min(1, targetVol / 100));
          }
          if (rampInterval) clearInterval(rampInterval);
          rampInterval = null;
          return;
        }
        const next = Math.round(current + diff * 0.35);
        currentAppliedMovieVolRef.current = next;
        ytPlayerRef.current?.setVolume?.(next);
        if (localVideoRef.current) {
          localVideoRef.current.volume = Math.max(0, Math.min(1, next / 100));
        }
      }, 50);
    };

    if (autoDuckEnabled && remoteSpeaking) {
      const ducked = Math.round(movieVolume * 0.65);
      applyTargetVolume(ducked, true);
    } else if (autoDuckEnabled && !remoteSpeaking && isDuckingActive) {
      releaseTimer = setTimeout(() => {
        applyTargetVolume(movieVolume, false);
      }, 700);
    } else {
      applyTargetVolume(movieVolume, false);
    }

    return () => {
      if (releaseTimer) clearTimeout(releaseTimer);
      if (rampInterval) clearInterval(rampInterval);
    };
  }, [movieVolume, autoDuckEnabled, activeSpeakers, remoteParticipants, user?.id]);

  // ─── LiveKit Voice & Video Integration (Single Source of Truth) ─
  function mapConnectionQuality(q: ConnectionQuality): NetworkStatus {
    switch (q) {
      case ConnectionQuality.Excellent:
        return 'excellent';
      case ConnectionQuality.Good:
        return 'good';
      case ConnectionQuality.Poor:
        return 'poor';
      case ConnectionQuality.Lost:
        return 'disconnected';
      default:
        return 'unknown';
    }
  }

  async function connectLiveKit(authToken: string) {
    if (!roomId) return;
    if (lkRoomRef.current && (lkRoomRef.current.state === 'connected' || lkRoomRef.current.state === 'connecting')) {
      return;
    }

    try {
      setLkConnecting(true);
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const res = await fetch(`${apiBase}/api/rooms/${roomId}/livekit-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      });
      const lkData = await res.json().catch(() => ({}));
      if (!res.ok || !lkData?.token || !lkData?.url) {
        setLkConnecting(false);
        setNetworkStatus('disconnected');
        return;
      }

      const room = new LiveKitRoom({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        videoCaptureDefaults: {
          facingMode: 'user',
          resolution: { width: 640, height: 360, frameRate: 24 },
        },
      });
      lkRoomRef.current = room;

      const syncRemoteList = () => {
        setRemoteParticipants(Array.from(room.remoteParticipants.values()));
      };

      const syncLocalVideoTrack = () => {
        const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
        const track = (camPub?.videoTrack as LocalVideoTrack | undefined) ?? null;
        setLocalVideoTrack(track);
      };

      room.on(RoomEvent.Connected, () => {
        setLkConnected(true);
        setLkConnecting(false);
        setNetworkStatus(mapConnectionQuality(room.localParticipant.connectionQuality));
        syncRemoteList();
        syncLocalVideoTrack();
        room.startAudio().catch(() => {});
      });

      room.on(RoomEvent.Reconnecting, () => {
        setNetworkStatus('reconnecting');
      });

      room.on(RoomEvent.Reconnected, async () => {
        setLkConnected(true);
        setNetworkStatus(mapConnectionQuality(room.localParticipant.connectionQuality));
        syncRemoteList();

        // Restore media only according to previously granted user intent
        if (camEnabledRef.current && !room.localParticipant.isCameraEnabled) {
          await room.localParticipant
            .setCameraEnabled(true, { facingMode: 'user', resolution: { width: 640, height: 360, frameRate: 24 } })
            .catch(() => {
              camEnabledRef.current = false;
              setCamEnabled(false);
            });
        }
        if (micEnabledRef.current && !room.localParticipant.isMicrophoneEnabled) {
          await room.localParticipant
            .setMicrophoneEnabled(true, { echoCancellation: true, noiseSuppression: true, autoGainControl: true })
            .catch(() => {
              micEnabledRef.current = false;
              setMicEnabled(false);
            });
        }
        syncLocalVideoTrack();
      });

      room.on(RoomEvent.Disconnected, () => {
        setLkConnected(false);
        setLkConnecting(false);
        setNetworkStatus('disconnected');
        setRemoteParticipants([]);
        setLocalVideoTrack(null);
      });

      room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
        if (participant.isLocal) {
          setNetworkStatus(mapConnectionQuality(quality));
        }
      });

      room.on(RoomEvent.ParticipantConnected, syncRemoteList);
      room.on(RoomEvent.ParticipantDisconnected, syncRemoteList);
      room.on(RoomEvent.TrackSubscribed, (_track: RemoteTrack, _pub: RemoteTrackPublication, _participant: RemoteParticipant) => {
        room.startAudio().catch(() => {});
        syncRemoteList();
      });
      room.on(RoomEvent.TrackUnsubscribed, syncRemoteList);
      room.on(RoomEvent.TrackMuted, syncRemoteList);
      room.on(RoomEvent.TrackUnmuted, syncRemoteList);
      room.on(RoomEvent.LocalTrackPublished, syncLocalVideoTrack);
      room.on(RoomEvent.LocalTrackUnpublished, syncLocalVideoTrack);

      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        setActiveSpeakers(speakers.map((s) => s.identity));
      });

      await room.connect(lkData.url, lkData.token);
    } catch (err: any) {
      console.warn('LiveKit connect error:', err?.message || err);
      setNetworkStatus('disconnected');
    } finally {
      setLkConnecting(false);
    }
  }

  // Attach LocalVideoTrack to preview & mini camera elements
  useEffect(() => {
    const previewEl = localVideoRefPreview.current;
    const miniEl = miniLocalVideoRef.current;
    if (camEnabled && localVideoTrack) {
      if (previewEl) localVideoTrack.attach(previewEl);
      if (miniEl) localVideoTrack.attach(miniEl);
    }
    return () => {
      if (localVideoTrack) {
        if (previewEl) localVideoTrack.detach(previewEl);
        if (miniEl) localVideoTrack.detach(miniEl);
      }
    };
  }, [camEnabled, localVideoTrack, isMiniCameraOpen]);

  // Toggle Camera via LiveKit
  const toggleCam = async () => {
    const nextState = !camEnabled;
    try {
      let room = lkRoomRef.current;
      if (!room || room.state !== 'connected') {
        const token = localStorage.getItem('vt_token');
        if (token) await connectLiveKit(token);
        room = lkRoomRef.current;
      }
      if (!room || room.state !== 'connected') {
        showToast('Video call is still connecting. Please try again in a moment.', 'warn');
        return;
      }

      const pub = await room.localParticipant.setCameraEnabled(nextState, {
        facingMode: 'user',
        resolution: { width: 640, height: 360, frameRate: 24 },
      });

      camEnabledRef.current = nextState;
      setCamEnabled(nextState);
      setLocalVideoTrack(nextState ? ((pub?.videoTrack as LocalVideoTrack | undefined) ?? null) : null);

      socketRef.current?.emit(SOCKET_EVENTS.AV_STATE_CHANGE, {
        roomId,
        publicId: roomId,
        micEnabled: micEnabledRef.current,
        camEnabled: nextState,
      });
    } catch (err: any) {
      console.warn('Camera toggle error:', err);
      camEnabledRef.current = false;
      setCamEnabled(false);
      setLocalVideoTrack(null);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        showToast('Camera permission denied. Please allow camera access in browser settings.', 'warn');
      } else {
        showToast('Unable to access camera. Please check your device.', 'warn');
      }
    }
  };

  // Toggle Microphone via LiveKit (with Echo Cancellation, Noise Suppression, AGC)
  const toggleMic = async () => {
    const nextState = !micEnabled;
    try {
      let room = lkRoomRef.current;
      if (!room || room.state !== 'connected') {
        const token = localStorage.getItem('vt_token');
        if (token) await connectLiveKit(token);
        room = lkRoomRef.current;
      }
      if (!room || room.state !== 'connected') {
        showToast('Voice call is still connecting. Please try again in a moment.', 'warn');
        return;
      }

      await room.localParticipant.setMicrophoneEnabled(nextState, {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      });

      micEnabledRef.current = nextState;
      setMicEnabled(nextState);

      socketRef.current?.emit(SOCKET_EVENTS.AV_STATE_CHANGE, {
        roomId,
        publicId: roomId,
        micEnabled: nextState,
        camEnabled: camEnabledRef.current,
      });
    } catch (err: any) {
      console.warn('Mic toggle error:', err);
      micEnabledRef.current = false;
      setMicEnabled(false);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        showToast('Microphone permission denied. Please allow microphone access in browser settings.', 'warn');
      } else {
        showToast('Unable to access microphone. Please check your device.', 'warn');
      }
    }
  };

  // Leave Party Room (cleanly release all tracks)
  const handleLeaveRoom = async () => {
    if (window.confirm('Are you sure you want to leave this watch party?')) {
      try {
        if (lkRoomRef.current) {
          await lkRoomRef.current.localParticipant.setCameraEnabled(false).catch(() => {});
          await lkRoomRef.current.localParticipant.setMicrophoneEnabled(false).catch(() => {});
          lkRoomRef.current.disconnect();
          lkRoomRef.current = null;
        }
        if (socketRef.current) {
          socketRef.current.emit(SOCKET_EVENTS.ROOM_LEAVE, { publicId: roomId });
        }
        await api.leaveRoom(roomId).catch(() => {});
      } finally {
        router.push('/');
      }
    }
  };

  // Handle Local Video Player Direct Actions (Play, Pause, Seek)
  const handleLocalMediaAction = (action: 'play' | 'pause' | 'seek') => {
    if (!socketRef.current || isInternalSyncRef.current) return;
    const video = localVideoRef.current;
    if (!video) return;
    const posMs = Math.round(video.currentTime * 1000);
    const currentState = playbackStateRef.current;

    setPlaybackState((prev) => ({
      ...prev,
      status: action === 'play' ? 'playing' : action === 'pause' ? 'paused' : prev.status,
      anchorPositionMs: posMs,
    }));

    if (action === 'play') {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PLAY, {
        roomId,
        publicId: roomId,
        baseVersion: currentState.version,
        positionMs: posMs,
      });
    } else if (action === 'pause') {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PAUSE, {
        roomId,
        publicId: roomId,
        baseVersion: currentState.version,
        positionMs: posMs,
      });
    } else if (action === 'seek') {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_SEEK, {
        roomId,
        publicId: roomId,
        baseVersion: currentState.version,
        positionMs: posMs,
      });
    }
  };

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
    if (!socketRef.current || isInternalSyncRef.current) return;
    const playerState = event.data;
    const currentTimeMs = Math.round((ytPlayerRef.current?.getCurrentTime?.() || 0) * 1000);
    const currentState = playbackStateRef.current;

    // 1 = PLAYING, 2 = PAUSED
    if (playerState === 1 && currentState.status !== 'playing') {
      setPlaybackState((prev) => ({ ...prev, status: 'playing', anchorPositionMs: currentTimeMs }));
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PLAY, {
        roomId,
        publicId: roomId,
        baseVersion: currentState.version,
        positionMs: currentTimeMs,
      });
    } else if (playerState === 2 && currentState.status !== 'paused') {
      setPlaybackState((prev) => ({ ...prev, status: 'paused', anchorPositionMs: currentTimeMs }));
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PAUSE, {
        roomId,
        publicId: roomId,
        baseVersion: currentState.version,
        positionMs: currentTimeMs,
      });
    }
  }

  function applyVideoSync(state: PlaybackState) {
    isInternalSyncRef.current = true;
    if (state.mediaType === 'youtube' && ytPlayerRef.current) {
      const currentPosSec = ytPlayerRef.current.getCurrentTime?.() || 0;
      const targetPosSec = (state.anchorPositionMs || 0) / 1000;

      if (Math.abs(currentPosSec - targetPosSec) > 1.2) {
        ytPlayerRef.current.seekTo?.(targetPosSec, true);
      }

      if (state.status === 'playing') {
        ytPlayerRef.current.playVideo?.();
      } else {
        ytPlayerRef.current.pauseVideo?.();
      }
    } else if (state.mediaType === 'local' && localVideoRef.current) {
      const video = localVideoRef.current;
      const targetPosSec = (state.anchorPositionMs || 0) / 1000;

      if (Math.abs(video.currentTime - targetPosSec) > 1.2) {
        video.currentTime = targetPosSec;
      }

      if (state.status === 'playing') {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    } else if (state.mediaType === 'partyclock') {
      setPartyClockSeconds(Math.floor((state.anchorPositionMs || 0) / 1000));
    }

    setTimeout(() => {
      isInternalSyncRef.current = false;
    }, 600);
  }

  // Handle Play/Pause clicks
  const togglePlayPause = () => {
    if (!socketRef.current) return;
    const currentState = playbackStateRef.current;
    let isCurrentlyPlaying = false;

    if (mediaType === 'youtube' && ytPlayerRef.current?.getPlayerState) {
      const ytState = ytPlayerRef.current.getPlayerState();
      isCurrentlyPlaying = ytState === 1;
    } else if (mediaType === 'local' && localVideoRef.current) {
      isCurrentlyPlaying = !localVideoRef.current.paused;
    } else {
      isCurrentlyPlaying = currentState.status === 'playing';
    }

    let currentPosMs = 0;
    if (mediaType === 'youtube' && ytPlayerRef.current?.getCurrentTime) {
      currentPosMs = Math.round((ytPlayerRef.current.getCurrentTime() || 0) * 1000);
    } else if (mediaType === 'local' && localVideoRef.current) {
      currentPosMs = Math.round((localVideoRef.current.currentTime || 0) * 1000);
    } else if (mediaType === 'partyclock') {
      currentPosMs = partyClockSeconds * 1000;
    } else {
      currentPosMs = currentState.anchorPositionMs || 0;
    }

    if (isCurrentlyPlaying) {
      if (localVideoRef.current) localVideoRef.current.pause();
      if (ytPlayerRef.current?.pauseVideo) ytPlayerRef.current.pauseVideo();
      setPlaybackState((prev) => ({ ...prev, status: 'paused', anchorPositionMs: currentPosMs }));
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PAUSE, {
        roomId,
        publicId: roomId,
        baseVersion: currentState.version,
        positionMs: currentPosMs,
      });
    } else {
      if (localVideoRef.current) localVideoRef.current.play().catch(() => {});
      if (ytPlayerRef.current?.playVideo) ytPlayerRef.current.playVideo();
      setPlaybackState((prev) => ({ ...prev, status: 'playing', anchorPositionMs: currentPosMs }));
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_PLAY, {
        roomId,
        publicId: roomId,
        baseVersion: currentState.version,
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

    // Save to IndexedDB persistence immediately
    await saveLocalFileToStorage(roomId, file, localVideoRef.current?.currentTime || 0);

    // Compute fingerprint
    setFingerprintStatus('Verifying file integrity...');
    const fp = await computeFileFingerprint(file, 7200);
    setFingerprintStatus(`Verified: ${fp.name} (${(fp.sizeBytes / 1024 / 1024).toFixed(1)} MB)`);

    if (isHost && socketRef.current) {
      socketRef.current.emit(SOCKET_EVENTS.VIDEO_LOAD, {
        roomId,
        publicId: roomId,
        mediaType: 'local',
        mediaId: fp.partialHash,
        title: fp.name,
      });
    } else {
      // Guest: sync to room playback state immediately
      if (localVideoRef.current && playbackStateRef.current) {
        const targetSec = (playbackStateRef.current.anchorPositionMs || 0) / 1000;
        if (targetSec > 0) {
          localVideoRef.current.currentTime = targetSec;
        }
        if (playbackStateRef.current.status === 'playing') {
          localVideoRef.current.play().catch(() => {});
        } else {
          localVideoRef.current.pause();
        }
      }
    }
  };

  // Handle YouTube Load
  const handleLoadYouTubeUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = youtubeUrlInput.trim();
    if (!clean) return;

    const vId = parseYouTubeVideoId(clean) || (clean.length === 11 ? clean : null);
    if (vId) {
      setYoutubeId(vId);
      setMediaType('youtube');
      if (ytPlayerRef.current?.loadVideoById) {
        ytPlayerRef.current.loadVideoById(vId);
      }
      if (socketRef.current) {
        socketRef.current.emit(SOCKET_EVENTS.VIDEO_LOAD, {
          mediaType: 'youtube',
          mediaId: vId,
          title: 'YouTube Watch Party',
        });
      }
      setYoutubeUrlInput('');
    } else {
      alert('Invalid YouTube URL. Please paste a link like https://www.youtube.com/watch?v=... or https://youtu.be/...');
    }
  };

  // Chat message sending, editing, reactions, reply jump & typing
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !socketRef.current) return;

    socketRef.current.emit(SOCKET_EVENTS.CHAT_SEND, {
      body: trimmed,
      ...(replyTo ? { replyToId: replyTo.id } : {}),
    });
    socketRef.current.emit(SOCKET_EVENTS.CHAT_TYPING, { isTyping: false });
    setChatInput('');
    setReplyTo(null);
  };

  const handleChatInputChange = (val: string) => {
    setChatInput(val);
    socketRef.current?.emit(SOCKET_EVENTS.CHAT_TYPING, { isTyping: val.trim().length > 0 });
  };

  const handleEditMessage = (messageId: string, newBody: string) => {
    socketRef.current?.emit(SOCKET_EVENTS.CHAT_EDIT, { messageId, body: newBody });
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    socketRef.current?.emit(SOCKET_EVENTS.CHAT_REACTION, { messageId, emoji });
  };

  const handleJumpToMessage = (messageId: string) => {
    setHighlightedMessageId(messageId);
    setTimeout(() => {
      setHighlightedMessageId((curr) => (curr === messageId ? null : curr));
    }, 2200);
  };

  const handleOpenFloatingChat = () => {
    if (isFloatingChatOpen && !isFloatingChatMinimized) {
      setIsFloatingChatOpen(false);
      setIsSidebarCollapsed(false);
    } else {
      setIsFloatingChatOpen(true);
      setIsFloatingChatMinimized(false);
      setIsSidebarCollapsed(true);
      setUnreadCount(0);
    }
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
        <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 animate-spin flex items-center justify-center shadow-lg shadow-amber-500/20">
          <Film className="w-6 h-6 text-black" />
        </div>
        <p className="text-sm text-zinc-400">Entering Watch Party Room...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center space-y-4 px-4 text-center">
        <AlertCircle className="w-12 h-12 text-red-400" />
        <h2 className="text-xl font-bold text-white">Unable to Enter Party</h2>
        <p className="text-xs text-zinc-400 max-w-sm">{error}</p>
        <Button variant="secondary" onClick={() => router.push('/join')}>
          Try Another Room Code
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-[1700px] mx-auto px-2 sm:px-4 lg:px-6 py-4 space-y-4 relative">
      {/* ─── Live Toast Notification (Online/Offline Alert) ─────── */}
      {toast && (
        <div
          className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl shadow-2xl backdrop-blur-2xl border text-xs font-semibold flex items-center gap-2.5 transition-all animate-bounce ${
            toast.type === 'warn'
              ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 shadow-amber-500/20'
              : toast.type === 'success'
              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200 shadow-emerald-500/20'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300 shadow-amber-500/10'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}

      {/* ─── Top Bar ────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 glass-panel px-4 py-3 border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-white tracking-tight">{room?.name || 'Watch Party'}</h1>
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-zinc-400 uppercase font-mono tracking-wider">
                {roomId}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              Mode: <span className="text-amber-400 capitalize font-medium">{mediaType}</span> •{' '}
              {isHost ? 'You are the Host' : 'Viewer'}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isFloatingChatOpen && !isFloatingChatMinimized ? 'primary' : 'glass'}
            size="sm"
            onClick={handleOpenFloatingChat}
            aria-label="Toggle Floating Chat"
          >
            <MessageSquare className="w-4 h-4 mr-1.5 text-amber-400" />
            Chat
            {unreadCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-extrabold">
                {unreadCount}
              </span>
            )}
          </Button>
          <Button
            variant={isMiniCameraOpen ? 'primary' : 'glass'}
            size="sm"
            onClick={() => setIsMiniCameraOpen((prev) => !prev)}
            aria-label="Toggle Mini Camera"
          >
            <PictureInPicture2 className="w-4 h-4 mr-1.5 text-amber-400" />
            Mini Cam
          </Button>
          <Button variant="glass" size="sm" onClick={() => setShowBreakModal(true)}>
            <Coffee className="w-4 h-4 mr-1.5 text-amber-400" />
            Break Timer
          </Button>
          <Button variant="glass" size="sm" onClick={() => setShowPollModal(true)}>
            <Sparkles className="w-4 h-4 mr-1.5 text-amber-400" />
            Poll
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setShowShareModal(true)}>
            <Share2 className="w-4 h-4 mr-1.5 text-amber-400" />
            Invite
          </Button>
          <Button
            variant="glass"
            size="sm"
            onClick={handleLeaveRoom}
            className="border-red-500/30 text-red-400 hover:bg-red-500/20 hover:text-white transition-all shadow-sm"
          >
            <LogOut className="w-4 h-4 mr-1.5" />
            Leave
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
                <span className="text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 animate-pulse">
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
                      onPlay={() => handleLocalMediaAction('play')}
                      onPause={() => handleLocalMediaAction('pause')}
                      onSeeked={() => handleLocalMediaAction('seek')}
                      onTimeUpdate={() => {
                        if (localVideoRef.current && localVideoRef.current.currentTime > 0) {
                          updateLocalFilePosition(roomId, localVideoRef.current.currentTime);
                        }
                      }}
                    />
                    {/* Top overlay metadata bar */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity bg-black/80 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10 text-xs">
                      <div className="flex items-center gap-2 text-white">
                        <FileVideo className="w-4 h-4 text-amber-400" />
                        <span className="font-semibold truncate max-w-xs">{localFile?.name || room?.mediaTitle || 'Local Video'}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 font-mono">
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
                    <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto shadow-lg shadow-amber-500/20">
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
                      <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600 text-black text-xs font-extrabold hover:opacity-95 shadow-lg shadow-amber-500/25 border border-amber-300/40 transition-all">
                        <FileVideo className="w-4 h-4" /> Choose Video File
                      </span>
                    </label>

                    <p className="text-[11px] text-amber-400/90 font-medium">
                      🔒 100% Private: Video plays directly from your disk with zero server uploads.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 3. Party Clock Mode (Any OTT) */}
            {mediaType === 'partyclock' && (
              <div className="text-center p-8 space-y-4">
                <Clock className="w-16 h-16 text-amber-400 mx-auto" />
                <h3 className="text-xl font-bold text-white">Party Clock Active (Any OTT)</h3>
                <div className="text-5xl font-mono font-bold text-white tracking-widest bg-white/5 py-4 px-6 rounded-2xl inline-block border border-white/10">
                  {Math.floor(partyClockSeconds / 3600)}:
                  {Math.floor((partyClockSeconds % 3600) / 60).toString().padStart(2, '0')}:
                  {(partyClockSeconds % 60).toString().padStart(2, '0')}
                </div>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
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
                <p className="text-xs text-zinc-400 max-w-sm">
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
                  <Play className="w-4 h-4 mr-1.5 fill-black text-black" />
                )}
                {playbackState.status === 'playing' ? 'Pause' : 'Play'}
              </Button>

              {/* Media Switcher Buttons */}
              <div className="hidden sm:flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                <button
                  onClick={() => setMediaType('youtube')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                    mediaType === 'youtube'
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-md shadow-amber-500/20'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  YouTube
                </button>
                <button
                  onClick={() => setMediaType('local')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                    mediaType === 'local'
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-md shadow-amber-500/20'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Local
                </button>
                <button
                  onClick={() => setMediaType('partyclock')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                    mediaType === 'partyclock'
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-md shadow-amber-500/20'
                      : 'text-zinc-400 hover:text-white'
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
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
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
          <div className="glass-panel p-3.5 border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {lkConnected ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                ) : lkConnecting ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-500" />
                )}
                <span className="text-xs font-bold text-white tracking-wide">
                  {lkConnected
                    ? `Live Party Call (${remoteParticipants.length + 1} Connected)`
                    : lkConnecting
                    ? 'Connecting Voice & Video...'
                    : 'Call Standby'}
                </span>
                {networkStatus !== 'unknown' && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full border flex items-center gap-1 capitalize ${
                      networkStatus === 'excellent'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : networkStatus === 'good'
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        : 'bg-red-500/10 border-red-500/30 text-red-300'
                    }`}
                  >
                    {networkStatus === 'disconnected' ? (
                      <WifiOff className="w-3 h-3" />
                    ) : (
                      <Wifi className="w-3 h-3" />
                    )}
                    {networkStatus}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <AudioMixerPopover
                  movieVolume={movieVolume}
                  onMovieVolumeChange={setMovieVolume}
                  autoDuckEnabled={autoDuckEnabled}
                  onAutoDuckChange={setAutoDuckEnabled}
                  friends={remoteParticipants.map((rp) => ({
                    identity: rp.identity,
                    displayName: rp.name || rp.identity,
                  }))}
                  friendVolumes={friendVolumes}
                  onFriendVolumeChange={(identity, vol) =>
                    setFriendVolumes((prev) => ({ ...prev, [identity]: vol }))
                  }
                  isDuckingActive={isDuckingActive}
                />
                <Button
                  variant={micEnabled ? 'primary' : 'glass'}
                  size="sm"
                  onClick={toggleMic}
                  className={micEnabled ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/40 shadow-lg shadow-emerald-500/20' : ''}
                >
                  {micEnabled ? <Mic className="w-4 h-4 mr-1.5" /> : <MicOff className="w-4 h-4 mr-1.5 text-zinc-400" />}
                  {micEnabled ? 'Unmuted' : 'Mute'}
                </Button>
                <Button
                  variant={camEnabled ? 'primary' : 'glass'}
                  size="sm"
                  onClick={toggleCam}
                  className={camEnabled ? 'bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-amber-500 text-black font-extrabold border-amber-300/40 shadow-lg shadow-amber-500/25' : ''}
                >
                  {camEnabled ? <Video className="w-4 h-4 mr-1.5" /> : <VideoOff className="w-4 h-4 mr-1.5 text-zinc-400" />}
                  {camEnabled ? 'Cam On' : 'Cam Off'}
                </Button>
              </div>
            </div>

            {/* Live Participant Video Tiles Strip */}
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1 pt-1 scrollbar-thin scrollbar-thumb-white/10">
              {/* Local Participant Tile */}
              <div
                className={`relative w-28 h-20 sm:w-36 sm:h-24 rounded-xl overflow-hidden bg-white/5 border transition-all flex items-center justify-center shrink-0 ${
                  activeSpeakers.includes(user?.id || '')
                    ? 'border-emerald-400 shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400/60'
                    : micEnabled
                    ? 'border-emerald-500/60 shadow-md shadow-emerald-500/10'
                    : 'border-white/10'
                }`}
              >
                <video
                  ref={localVideoRefPreview}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover -scale-x-100 ${camEnabled ? 'block' : 'hidden'}`}
                />
                {!camEnabled && (
                  <div className="flex flex-col items-center justify-center gap-1">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-black text-xs font-black uppercase shadow-inner">
                      {(user?.name || 'You').slice(0, 2)}
                    </div>
                  </div>
                )}

                <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] text-white">
                  <span className="truncate max-w-[70px] font-medium">You {isHost ? '(Host)' : ''}</span>
                  {micEnabled ? (
                    <Mic className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <MicOff className="w-3 h-3 text-red-400 shrink-0" />
                  )}
                </div>
              </div>

              {/* Remote Participants Tiles (LiveKit Single Source of Truth) */}
              {participants
                .filter((p) => p.userId !== user?.id && (p.socketId || p.id) !== socketRef.current?.id)
                .map((p) => {
                  const sid = p.socketId || p.id;
                  const avState = (sid ? peerAvStates[sid] : undefined) || (p.userId ? peerAvStates[p.userId] : undefined);
                  const lkPeer = remoteParticipants.find((rp) => rp.identity === p.userId || (sid && rp.identity === sid));
                  const peerVol = lkPeer ? (friendVolumes[lkPeer.identity] ?? 100) : 100;

                  return (
                    <RemoteParticipantTile
                      key={sid || p.userId}
                      participant={p}
                      avState={avState}
                      lkPeer={lkPeer}
                      volume={peerVol}
                      isSpeaking={activeSpeakers.includes(p.userId || '') || (sid ? activeSpeakers.includes(sid) : false)}
                    />
                  );
                })}

              {participants.filter((p) => p.userId !== user?.id && (p.socketId || p.id) !== socketRef.current?.id).length === 0 && (
                <div className="flex items-center justify-center h-20 sm:h-24 px-4 rounded-xl border border-dashed border-white/10 bg-white/[0.02] text-[11px] text-zinc-400">
                  Invite friends to join video call with the Invite button above 🚀
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Chat, Polls & Participants (1 col) */}
        <div className="space-y-4 flex flex-col h-[650px] lg:h-auto">
          {/* Active Poll Card */}
          {activePoll && (
            <GlassCard glow="gold" className="p-4 border-amber-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider">Live Poll</span>
                <span className="text-[10px] text-zinc-400">{activePoll.totalVotes || 0} votes</span>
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
                      className="w-full text-left relative overflow-hidden rounded-lg bg-white/5 p-2 text-xs text-white border border-white/5 hover:border-amber-400/50 transition-colors"
                    >
                      <div
                        style={{ width: `${pct}%` }}
                        className="absolute inset-0 bg-amber-500/20 -z-10 transition-all duration-300"
                      />
                      <div className="flex justify-between">
                        <span>{opt}</span>
                        <span className="text-[10px] text-zinc-400">{pct}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </GlassCard>
          )}

          {/* Chat Container */}
          <div ref={sidebarChatRef} className="flex-1 flex flex-col min-h-0">
            <GlassCard className={`flex-1 flex flex-col p-4 border-white/10 overflow-hidden ${isSidebarCollapsed ? 'min-h-0' : 'min-h-[380px]'}`}>
              <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3 shrink-0">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                  Party Chat
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-zinc-500 hidden sm:inline">Use ||spoiler|| to blur</span>
                  <button
                    type="button"
                    onClick={() => setIsSidebarCollapsed((prev) => !prev)}
                    aria-label={isSidebarCollapsed ? 'Expand sidebar chat' : 'Collapse sidebar chat'}
                    className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
                    title={isSidebarCollapsed ? 'Expand chat' : 'Collapse chat'}
                  >
                    {isSidebarCollapsed ? <PanelRightOpen className="w-3.5 h-3.5" /> : <PanelRightClose className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {!isSidebarCollapsed ? (
                <ChatPanelContent
                  messages={messages}
                  chatInput={chatInput}
                  onChatInputChange={handleChatInputChange}
                  onSendMessage={handleSendMessage}
                  replyTo={replyTo}
                  onCancelReply={() => setReplyTo(null)}
                  onSelectReply={(msg) => setReplyTo(msg)}
                  onEditMessage={handleEditMessage}
                  onToggleReaction={handleToggleReaction}
                  currentUserId={user?.id}
                  highlightedMessageId={highlightedMessageId}
                  onJumpToMessage={handleJumpToMessage}
                  typingNames={Object.values(typingUsers)}
                />
              ) : (
                <div className="py-3 text-center space-y-2">
                  <p className="text-[11px] text-zinc-400">Sidebar chat collapsed</p>
                  <Button variant="secondary" size="sm" onClick={handleOpenFloatingChat}>
                    Open Floating Chat
                  </Button>
                </div>
              )}
            </GlassCard>
          </div>

          {/* Participants Card */}
          <GlassCard className="p-3 border-white/10">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-400" />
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
                className="p-3 rounded-xl bg-white/5 border border-white/10 hover:border-amber-500 hover:bg-amber-500/10 text-xs text-white font-medium transition-colors text-center"
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* ─── Floating Chat Panel ─────────────────────────────── */}
      <FloatingChatPanel
        isOpen={isFloatingChatOpen}
        isMinimized={isFloatingChatMinimized}
        unreadCount={unreadCount}
        onMinimize={() => setIsFloatingChatMinimized(true)}
        onRestore={() => {
          setIsFloatingChatMinimized(false);
          setUnreadCount(0);
        }}
        onClose={() => {
          setIsFloatingChatOpen(false);
          setIsFloatingChatMinimized(false);
        }}
        messages={messages}
        chatInput={chatInput}
        onChatInputChange={handleChatInputChange}
        onSendMessage={handleSendMessage}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onSelectReply={(msg) => setReplyTo(msg)}
        onEditMessage={handleEditMessage}
        onToggleReaction={handleToggleReaction}
        currentUserId={user?.id}
        highlightedMessageId={highlightedMessageId}
        onJumpToMessage={handleJumpToMessage}
        typingNames={Object.values(typingUsers)}
      />

      {/* ─── Mini Camera Mode Overlay ────────────────────────── */}
      <MiniCameraOverlay isOpen={isMiniCameraOpen} onClose={() => setIsMiniCameraOpen(false)}>
        <div
          className={`relative w-24 h-16 rounded-xl overflow-hidden bg-white/5 border flex items-center justify-center shrink-0 ${
            activeSpeakers.includes(user?.id || '')
              ? 'border-emerald-400 ring-2 ring-emerald-400/60'
              : 'border-white/10'
          }`}
        >
          <video
            ref={miniLocalVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover -scale-x-100 ${camEnabled ? 'block' : 'hidden'}`}
          />
          {!camEnabled && (
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-black text-[10px] font-black uppercase">
              {(user?.name || 'You').slice(0, 2)}
            </div>
          )}
          <span className="absolute bottom-1 left-1 px-1 rounded bg-black/75 text-[9px] text-white">You</span>
        </div>
        {participants
          .filter((p) => p.userId !== user?.id && (p.socketId || p.id) !== socketRef.current?.id)
          .map((p) => {
            const sid = p.socketId || p.id;
            const avState = (sid ? peerAvStates[sid] : undefined) || (p.userId ? peerAvStates[p.userId] : undefined);
            const lkPeer = remoteParticipants.find((rp) => rp.identity === p.userId || (sid && rp.identity === sid));
            return (
              <RemoteParticipantTile
                key={`mini-${sid || p.userId}`}
                participant={p}
                avState={avState}
                lkPeer={lkPeer}
                isSpeaking={activeSpeakers.includes(p.userId || '') || (sid ? activeSpeakers.includes(sid) : false)}
                renderAudio={false}
                compact
              />
            );
          })}
      </MiniCameraOverlay>

      {/* ─── Glassmorphism In-App Chat Notifications ─────────── */}
      <ChatNotificationToast
        notifications={chatNotifications}
        onDismiss={(id) => setChatNotifications((prev) => prev.filter((n) => n.id !== id))}
        onOpenMessage={(notif) => {
          setChatNotifications((prev) => prev.filter((n) => n.id !== notif.id));
          setIsFloatingChatOpen(true);
          setIsFloatingChatMinimized(false);
          setIsSidebarCollapsed(true);
          setUnreadCount(0);
          setTimeout(() => handleJumpToMessage(notif.messageId), 120);
        }}
      />
    </div>
  );
}
