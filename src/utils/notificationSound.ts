export type NotificationSoundVariant = 'default' | 'birthday';

export interface ChimeNoteEvent {
  burstIndex: number;
  startSec: number;
  durationSec: number;
  freqHz: number;
  gain: number;
  overtoneRatio: number;
}

export const NOTIFICATION_SOUND_STORAGE_KEY = 'stgeorge_omdurman_notif_sound_v1';
export const NOTIFICATION_SOUND_DURATION_MS = 5000;

/**
 * Pure deterministic builder for the signature ~5-second church carillon chime.
 * Repeats 3 strong, bright, unmistakable rhythmic bursts across 5.0 seconds
 * (at 0.00s, 1.65s, and 3.30s) so servants immediately recognize site notifications.
 */
export function buildNotificationChimeSequence(
  variant: NotificationSoundVariant = 'default'
): ChimeNoteEvent[] {
  // Bright, distinctive harmonic motifs inspired by festive church bells/carillon
  // 'default': G5 -> B5 -> D6 -> G6 (clear, commanding, immediately recognizable)
  // 'birthday': C6 -> E6 -> G6 -> C7 (bright, joyful, celebratory bell chime)
  const motif =
    variant === 'birthday'
      ? [
          { offset: 0.0, freqHz: 1046.5, durationSec: 0.34, gain: 0.42 }, // C6
          { offset: 0.16, freqHz: 1318.51, durationSec: 0.34, gain: 0.44 }, // E6
          { offset: 0.32, freqHz: 1567.98, durationSec: 0.42, gain: 0.48 }, // G6
          { offset: 0.5, freqHz: 2093.0, durationSec: 0.92, gain: 0.52 }, // C7 (ringing bell peak)
        ]
      : [
          { offset: 0.0, freqHz: 783.99, durationSec: 0.34, gain: 0.44 }, // G5
          { offset: 0.16, freqHz: 987.77, durationSec: 0.34, gain: 0.45 }, // B5
          { offset: 0.32, freqHz: 1174.66, durationSec: 0.42, gain: 0.48 }, // D6
          { offset: 0.5, freqHz: 1567.98, durationSec: 0.95, gain: 0.54 }, // G6 (ringing bell peak)
        ];

  // 3 clean bursts spaced evenly across 5.0 seconds:
  // Burst 0: 0.00s..1.45s | Burst 1: 1.65s..3.10s | Burst 2: 3.30s..5.00s
  const burstStarts = [0.0, 1.65, 3.3];
  const events: ChimeNoteEvent[] = [];

  burstStarts.forEach((burstStart, burstIndex) => {
    const isFinalBurst = burstIndex === burstStarts.length - 1;
    motif.forEach((step, stepIdx) => {
      const isLastNote = isFinalBurst && stepIdx === motif.length - 1;
      events.push({
        burstIndex,
        startSec: Number((burstStart + step.offset).toFixed(3)),
        // Extend the very last bell slightly so the resonance completes smoothly right at ~5.0s
        durationSec: isLastNote ? 1.2 : step.durationSec,
        freqHz: step.freqHz,
        gain: step.gain,
        overtoneRatio: 2.0,
      });
    });
  });

  return events;
}

export function getChimeSequenceDurationSec(events: ChimeNoteEvent[]): number {
  let maxEnd = 0;
  for (const ev of events) {
    const end = ev.startSec + ev.durationSec;
    if (end > maxEnd) maxEnd = end;
  }
  return Number(maxEnd.toFixed(3));
}

export function isNotificationSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(NOTIFICATION_SOUND_STORAGE_KEY);
    if (raw === null) return true; // Enabled by default
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NOTIFICATION_SOUND_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
  if (!enabled) {
    stopNotificationSound();
  }
}

// Singleton Web Audio state
let sharedAudioCtx: AudioContext | null = null;
let activeNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];
let activeStopTimer: number | null = null;
let isCurrentlyPlaying = false;
let pendingVariant: NotificationSoundVariant | null = null;
const playingListeners = new Set<(playing: boolean) => void>();

function notifyPlayingState(playing: boolean): void {
  if (isCurrentlyPlaying === playing) return;
  isCurrentlyPlaying = playing;
  for (const listener of playingListeners) {
    try {
      listener(playing);
    } catch {
      // ignore listener errors
    }
  }
}

export function isNotificationSoundPlaying(): boolean {
  return isCurrentlyPlaying;
}

export function subscribeNotificationSoundState(
  listener: (playing: boolean) => void
): () => void {
  playingListeners.add(listener);
  return () => {
    playingListeners.delete(listener);
  };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function stopNotificationSound(): void {
  pendingVariant = null;
  if (activeStopTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(activeStopTimer);
    activeStopTimer = null;
  }
  for (const node of activeNodes) {
    try {
      node.stop?.();
    } catch {
      // ignore already-stopped nodes
    }
    try {
      node.disconnect();
    } catch {
      // ignore disconnect errors
    }
  }
  activeNodes = [];
  notifyPlayingState(false);
}

/**
 * Unlocks Web Audio on the first user gesture and immediately plays any queued alert tone.
 */
export function primeNotificationAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Will retry on next user gesture
    });
  }
  if (pendingVariant && isNotificationSoundEnabled()) {
    const v = pendingVariant;
    pendingVariant = null;
    void playNotificationSound({ variant: v, force: true });
  }
}

function scheduleChimeOnContext(ctx: AudioContext, variant: NotificationSoundVariant): number {
  const sequence = buildNotificationChimeSequence(variant);
  const totalSec = getChimeSequenceDurationSec(sequence);
  const now = ctx.currentTime + 0.02;

  // DynamicsCompressor keeps the chime punchy, loud, and crisp without clipping phone speakers
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-16, now);
  compressor.knee.setValueAtTime(18, now);
  compressor.ratio.setValueAtTime(6, now);
  compressor.attack.setValueAtTime(0.003, now);
  compressor.release.setValueAtTime(0.18, now);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.92, now);

  compressor.connect(masterGain);
  masterGain.connect(ctx.destination);
  activeNodes.push(compressor, masterGain);

  for (const note of sequence) {
    const start = now + note.startSec;
    const end = start + note.durationSec;

    // Fundamental bright triangle/sine bell tone
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(note.freqHz, start);

    // Octave metallic shimmer overtone (gives unmistakable church-bell clarity)
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(note.freqHz * note.overtoneRatio, start);

    // 3rd harmonic subtle bell attack ping
    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(note.freqHz * 3.0, start);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, start);
    g1.gain.linearRampToValueAtTime(note.gain, start + 0.012);
    g1.gain.exponentialRampToValueAtTime(note.gain * 0.28, start + note.durationSec * 0.45);
    g1.gain.exponentialRampToValueAtTime(0.0001, end);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, start);
    g2.gain.linearRampToValueAtTime(note.gain * 0.42, start + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(note.durationSec * 0.72, 0.55));

    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, start);
    g3.gain.linearRampToValueAtTime(note.gain * 0.16, start + 0.006);
    g3.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(note.durationSec * 0.35, 0.2));

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);
    g1.connect(compressor);
    g2.connect(compressor);
    g3.connect(compressor);

    osc1.start(start);
    osc2.start(start);
    osc3.start(start);

    osc1.stop(end + 0.03);
    osc2.stop(end + 0.03);
    osc3.stop(end + 0.03);

    activeNodes.push(osc1, osc2, osc3, g1, g2, g3);
  }

  return Math.ceil(totalSec * 1000);
}

/**
 * Plays the prominent ~5-second repeating signature chime for church notifications.
 * Resumes and schedules synchronously inside user gestures (required for iOS Safari / Chrome)
 * and safely queues playback until the next tap/click if called automatically before interaction.
 */
export async function playNotificationSound(options?: {
  variant?: NotificationSoundVariant;
  force?: boolean;
}): Promise<{ played: boolean; queued: boolean; durationMs: number }> {
  const variant = options?.variant ?? 'default';
  if (!options?.force && !isNotificationSoundEnabled()) {
    return { played: false, queued: false, durationMs: 0 };
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return { played: false, queued: false, durationMs: 0 };
  }

  // Stop any currently playing tone cleanly before starting a fresh 5-second cycle
  stopNotificationSound();

  if (ctx.state === 'suspended') {
    // Trigger resume synchronously without awaiting (prevents Safari gesture loss & headless hangs)
    void ctx.resume().catch(() => {
      // Blocked until user gesture
    });
  }

  // If this was an automatic background alert and audio is still suspended, queue for first tap
  if (!options?.force && ctx.state === 'suspended') {
    pendingVariant = variant;
    return { played: false, queued: true, durationMs: NOTIFICATION_SOUND_DURATION_MS };
  }

  // Subtle rhythmic vibration on supported mobile devices (3 bursts matching the 3 chime repeats)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 140, 220, 140, 320]);
    }
  } catch {
    // ignore unsupported vibration errors
  }

  const durationMs = scheduleChimeOnContext(ctx, variant);
  notifyPlayingState(true);

  if (typeof window !== 'undefined') {
    activeStopTimer = window.setTimeout(() => {
      activeStopTimer = null;
      activeNodes = [];
      notifyPlayingState(false);
    }, durationMs + 80);
  }

  return { played: true, queued: false, durationMs };
}
