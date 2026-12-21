"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PHASE_AUDIO_MAP: Record<string, string> = {
  add_customer: "/audio/try/try_step_1_add_customer.mp3",
  modal_step_1: "/audio/try/try_step_2_modal_1.mp3",
  modal_step_2: "/audio/try/try_step_2_modal_2.mp3",
  modal_step_3: "/audio/try/try_step_2_modal_3.mp3",
  buyer_uploading: "/audio/try/try_step_3_uploading.mp3",
  buyer_notified: "/audio/try/try_step_3_notified.mp3",
  customer_list_sign: "/audio/try/try_step_3_notified.mp3",
  cert_auto_checking: "/audio/try/try_step_4_checking.mp3",
  review_checks: "/audio/try/try_step_4_checking.mp3",
  cert_ready_approve: "/audio/try/try_step_5_ready_approve.mp3",
  review_approve: "/audio/try/try_step_5_ready_approve.mp3",
  celebrating: "/audio/try/try_step_5_approved.mp3",
};

const UNIQUE_AUDIO_URLS = Array.from(new Set(Object.values(PHASE_AUDIO_MAP)));

export function useTryVoiceover(active: boolean, phase: string | null) {
  const [muted, setMuted] = useState(false);
  const audioPoolRef = useRef<Record<string, HTMLAudioElement>>({});
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastPlayedPhaseRef = useRef<string | null>(null);
  const pendingUrlRef = useRef<string | null>(null);
  const queuedNextUrlRef = useRef<string | null>(null);
  const unlockTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const stopCurrent = useCallback(() => {
    queuedNextUrlRef.current = null;
    const cur = currentAudioRef.current;
    if (cur) {
      cur.onended = null;
      cur.pause();
      try {
        cur.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
      currentAudioRef.current = null;
    }
  }, []);

  const playUrl = useCallback(
    (url: string, options?: { interrupt?: boolean }) => {
      if (mutedRef.current || typeof window === "undefined") return;
      const cur = currentAudioRef.current;
      const isCurPlaying = Boolean(cur && !cur.paused && !cur.ended);

      // Avoid cutting off the current narrator sentence mid-word unless explicitly interrupted.
      if (!options?.interrupt && isCurPlaying && cur) {
        if (cur.src && cur.src.endsWith(url)) return;
        queuedNextUrlRef.current = url;
        return;
      }

      let audio = audioPoolRef.current[url];
      if (!audio) {
        audio = new Audio(url);
        audio.preload = "auto";
        audioPoolRef.current[url] = audio;
      }
      if (cur && cur !== audio) {
        cur.onended = null;
        cur.pause();
        try {
          cur.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      queuedNextUrlRef.current = null;
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
      audio.onended = () => {
        if (currentAudioRef.current === audio) {
          currentAudioRef.current = null;
        }
        const nextUrl = queuedNextUrlRef.current;
        queuedNextUrlRef.current = null;
        if (nextUrl && !mutedRef.current) {
          playUrl(nextUrl, { interrupt: true });
        }
      };
      currentAudioRef.current = audio;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Browser blocked autoplay before first gesture — queue for first interaction
          pendingUrlRef.current = url;
          if (currentAudioRef.current === audio) {
            currentAudioRef.current = null;
          }
        });
      }
    },
    []
  );

  // Preload all 9 voice-over clips immediately when /try opens for zero-lag transitions
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    for (const url of UNIQUE_AUDIO_URLS) {
      if (!audioPoolRef.current[url]) {
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.load();
        audioPoolRef.current[url] = audio;
      }
    }
    return () => {
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
        unlockTimerRef.current = null;
      }
      stopCurrent();
      pendingUrlRef.current = null;
      lastPlayedPhaseRef.current = null;
    };
  }, [active, stopCurrent]);

  // Unlock pending audio on first user gesture if browser blocked initial autoplay
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const handleUnlock = () => {
      if (unlockTimerRef.current !== null) return;
      // Wait 80ms so if the click immediately advances phase (e.g. Add Customer -> Modal 1),
      // we play the new phase's clip instead of 10ms of the old one.
      unlockTimerRef.current = window.setTimeout(() => {
        unlockTimerRef.current = null;
        const pending = pendingUrlRef.current;
        if (pending && !mutedRef.current) {
          pendingUrlRef.current = null;
          playUrl(pending, { interrupt: true });
        }
      }, 80);
    };
    window.addEventListener("pointerdown", handleUnlock, { passive: true });
    window.addEventListener("keydown", handleUnlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleUnlock);
      window.removeEventListener("keydown", handleUnlock);
    };
  }, [active, playUrl]);

  // Synchronize voice-over playback with phase transitions
  useEffect(() => {
    if (!active || !phase) return;
    if (phase === "idle") {
      stopCurrent();
      pendingUrlRef.current = null;
      lastPlayedPhaseRef.current = phase;
      return;
    }
    // Let the approval clip finish naturally when transitioning into the trial signup modal
    if (phase === "funnel_open") {
      lastPlayedPhaseRef.current = phase;
      return;
    }
    if (lastPlayedPhaseRef.current === phase) return;
    lastPlayedPhaseRef.current = phase;

    const url = PHASE_AUDIO_MAP[phase];
    if (!url) return;

    if (mutedRef.current) {
      pendingUrlRef.current = url;
      return;
    }
    pendingUrlRef.current = null;
    playUrl(url);
  }, [active, phase, playUrl, stopCurrent]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (next) {
        stopCurrent();
      } else if (phase && PHASE_AUDIO_MAP[phase]) {
        playUrl(PHASE_AUDIO_MAP[phase], { interrupt: true });
      }
      return next;
    });
  }, [phase, playUrl, stopCurrent]);

  const replayCurrent = useCallback(() => {
    if (!phase) return;
    const url = PHASE_AUDIO_MAP[phase];
    if (!url) return;
    if (mutedRef.current) {
      setMuted(false);
      mutedRef.current = false;
    }
    playUrl(url, { interrupt: true });
  }, [phase, playUrl]);

  return {
    voiceMuted: muted,
    toggleVoiceMute: toggleMute,
    replayVoiceover: replayCurrent,
  };
}
