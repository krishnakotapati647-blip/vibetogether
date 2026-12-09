'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import {
  ParticipantEvent,
  Track,
  RemoteParticipant,
  ConnectionQuality,
} from 'livekit-client';

interface RemoteParticipantTileProps {
  participant: any;
  avState?: { micEnabled: boolean; camEnabled: boolean };
  lkPeer?: RemoteParticipant;
  isSpeaking: boolean;
  volume?: number; // 0..100
  renderAudio?: boolean;
  compact?: boolean;
}

export function RemoteParticipantTile({
  participant,
  avState,
  lkPeer,
  isSpeaking,
  volume = 100,
  renderAudio = true,
  compact = false,
}: RemoteParticipantTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [hasLkVideo, setHasLkVideo] = useState(false);
  const [isLkMuted, setIsLkMuted] = useState(true);
  const [peerSpeaking, setPeerSpeaking] = useState(false);
  const [connQuality, setConnQuality] = useState<ConnectionQuality | null>(null);

  useEffect(() => {
    if (!lkPeer) {
      setHasLkVideo(false);
      setIsLkMuted(true);
      setPeerSpeaking(false);
      setConnQuality(null);
      return;
    }

    let attachedVideoTrack: any = null;
    let attachedAudioTrack: any = null;

    const syncTracks = () => {
      const videoPub = lkPeer.getTrackPublication(Track.Source.Camera);
      const audioPub = lkPeer.getTrackPublication(Track.Source.Microphone);

      const vidActive = !!(
        videoPub &&
        videoPub.isSubscribed &&
        videoPub.videoTrack &&
        !videoPub.isMuted
      );
      setHasLkVideo(vidActive);

      const audMuted = !audioPub || !audioPub.isSubscribed || audioPub.isMuted;
      setIsLkMuted(audMuted);

      if (videoRef.current) {
        if (vidActive && videoPub?.videoTrack) {
          if (attachedVideoTrack !== videoPub.videoTrack) {
            if (attachedVideoTrack) attachedVideoTrack.detach(videoRef.current);
            videoPub.videoTrack.attach(videoRef.current);
            attachedVideoTrack = videoPub.videoTrack;
          }
          videoRef.current.play().catch(() => {});
        } else if (attachedVideoTrack) {
          attachedVideoTrack.detach(videoRef.current);
          attachedVideoTrack = null;
        }
      }

      if (renderAudio && audioRef.current) {
        if (audioPub?.isSubscribed && audioPub.audioTrack) {
          if (attachedAudioTrack !== audioPub.audioTrack) {
            if (attachedAudioTrack) attachedAudioTrack.detach(audioRef.current);
            audioPub.audioTrack.attach(audioRef.current);
            attachedAudioTrack = audioPub.audioTrack;
          }
          audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
          audioRef.current.play().catch(() => {});
        } else if (attachedAudioTrack) {
          attachedAudioTrack.detach(audioRef.current);
          attachedAudioTrack = null;
        }
      }
    };

    const onSpeakingChanged = (speaking: boolean) => setPeerSpeaking(speaking);
    const onQualityChanged = (q: ConnectionQuality) => setConnQuality(q);

    setPeerSpeaking(lkPeer.isSpeaking);
    setConnQuality(lkPeer.connectionQuality);
    syncTracks();

    lkPeer.on(ParticipantEvent.TrackSubscribed, syncTracks);
    lkPeer.on(ParticipantEvent.TrackUnsubscribed, syncTracks);
    lkPeer.on(ParticipantEvent.TrackMuted, syncTracks);
    lkPeer.on(ParticipantEvent.TrackUnmuted, syncTracks);
    lkPeer.on(ParticipantEvent.IsSpeakingChanged, onSpeakingChanged);
    lkPeer.on(ParticipantEvent.ConnectionQualityChanged, onQualityChanged);

    return () => {
      lkPeer.off(ParticipantEvent.TrackSubscribed, syncTracks);
      lkPeer.off(ParticipantEvent.TrackUnsubscribed, syncTracks);
      lkPeer.off(ParticipantEvent.TrackMuted, syncTracks);
      lkPeer.off(ParticipantEvent.TrackUnmuted, syncTracks);
      lkPeer.off(ParticipantEvent.IsSpeakingChanged, onSpeakingChanged);
      lkPeer.off(ParticipantEvent.ConnectionQualityChanged, onQualityChanged);

      if (attachedVideoTrack && videoRef.current) {
        attachedVideoTrack.detach(videoRef.current);
      }
      if (attachedAudioTrack && audioRef.current) {
        attachedAudioTrack.detach(audioRef.current);
      }
    };
  }, [lkPeer, renderAudio]);

  // Apply independent friend volume updates without re-attaching tracks
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
    }
  }, [volume]);

  const isVideoOn = hasLkVideo || (!!lkPeer && (avState?.camEnabled ?? false) && hasLkVideo);
  const isMuted = lkPeer ? isLkMuted : !(avState?.micEnabled ?? false);
  const activelySpeaking = isSpeaking || peerSpeaking;
  const displayName = participant.displayName || participant.name || lkPeer?.name || 'Friend';

  const qualityDotClass =
    connQuality === ConnectionQuality.Excellent
      ? 'bg-emerald-400'
      : connQuality === ConnectionQuality.Good
      ? 'bg-amber-400'
      : connQuality === ConnectionQuality.Poor || connQuality === ConnectionQuality.Lost
      ? 'bg-red-400'
      : null;

  return (
    <div
      data-remote-participant={participant.userId || lkPeer?.identity || ''}
      className={`relative rounded-xl overflow-hidden bg-black/80 border transition-all flex items-center justify-center shrink-0 ${
        compact ? 'w-24 h-16' : 'w-28 h-20 sm:w-36 sm:h-24'
      } ${
        activelySpeaking
          ? 'border-emerald-400 shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400/60'
          : 'border-white/10'
      }`}
    >
      {renderAudio && <audio ref={audioRef} autoPlay playsInline />}

      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`w-full h-full object-cover ${isVideoOn ? 'block' : 'hidden'}`}
      />

      {!isVideoOn && (
        <div className="flex flex-col items-center justify-center gap-1">
          <div
            className={`${
              compact ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs'
            } rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-black font-black uppercase shadow-inner`}
          >
            {displayName.slice(0, 2)}
          </div>
        </div>
      )}

      {qualityDotClass && (
        <span
          title={`Network: ${connQuality}`}
          className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${qualityDotClass} ring-1 ring-black/60`}
        />
      )}

      <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-md text-[10px] text-white">
        <span className="truncate max-w-[65px] font-medium">{displayName}</span>
        {isMuted ? (
          <MicOff className="w-3 h-3 text-red-400 shrink-0" />
        ) : (
          <Mic className={`w-3 h-3 shrink-0 ${activelySpeaking ? 'text-emerald-300 animate-pulse' : 'text-emerald-400'}`} />
        )}
      </div>
    </div>
  );
}
