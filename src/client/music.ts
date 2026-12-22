export type MusicContext = 'menu' | 'planning' | 'battle' | 'tower';

/**
 * Expected music files (MP3, 44.1 kHz stereo, 160 kbps):
 *   menu/     kostyanoy-napev.mp3, svechenie-v-ledyanoy-pustote.mp3, violonchelnyy-rekviem.mp3
 *   planning/ gul-v-bezdne.mp3, shyopot-tyomnogo-lesa.mp3, sklep-zabytykh-golosov.mp3
 *   battle/   putnik-v-sumrake.mp3, prizrachnyy-poedinok.mp3
 *   tower/    artefakt-iz-lda.mp3, izlom-v-kamne.mp3
 */
export const MUSIC_TRACKS: Record<MusicContext, readonly string[]> = {
  menu: [
    '/audio/music/menu/kostyanoy-napev.mp3',
    '/audio/music/menu/svechenie-v-ledyanoy-pustote.mp3',
    '/audio/music/menu/violonchelnyy-rekviem.mp3',
  ],
  planning: [
    '/audio/music/planning/gul-v-bezdne.mp3',
    '/audio/music/planning/shyopot-tyomnogo-lesa.mp3',
    '/audio/music/planning/sklep-zabytykh-golosov.mp3',
  ],
  battle: [
    '/audio/music/battle/putnik-v-sumrake.mp3',
    '/audio/music/battle/prizrachnyy-poedinok.mp3',
  ],
  tower: [
    '/audio/music/tower/artefakt-iz-lda.mp3',
    '/audio/music/tower/izlom-v-kamne.mp3',
  ],
};

const CONTEXT_FADE_OUT_MS = 900;
const CONTEXT_FADE_IN_MS = 1200;
const PLANNING_FADE_OUT_MS = 2000;
const PLANNING_FADE_IN_MS = 3200;
const BATTLE_FADE_OUT_MS = 1800;
const BATTLE_FADE_IN_MS = 2800;
const VOLUME_FADE_MS = 350;
const STOP_FADE_MS = 900;
const PLAYLIST_CROSSFADE_SECONDS = 3;

function clampVolume(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function isPlaylistContext(context: MusicContext): boolean {
  return context === 'menu' || context === 'tower';
}

/**
 * Background music manager.
 *
 * - Menu and tower run their tracks sequentially as playlists from the
 *   beginning and crossfade each track into the next one before it ends.
 * - Planning and battle pick a random track in their category (avoiding the
 *   previously played one), start at a random position and loop it.
 * - Two or more tracks can overlap during fades; only the active track is
 *   considered by sync()/context switches.
 */
export class MusicManager {
  private context: MusicContext | null = null;
  private current: HTMLAudioElement | null = null;
  private currentIndex = -1;
  private targetVolume = 0;
  private readonly live = new Set<HTMLAudioElement>();
  private readonly fades = new WeakMap<HTMLAudioElement, number>();
  private readonly lastIndex: Partial<Record<MusicContext, number>> = {};
  private readonly playlistOrder: Partial<Record<MusicContext, number[]>> = {};

  sync(context: MusicContext | null, volume: number): void {
    const nextVolume = clampVolume(volume);
    const volumeChanged = Math.abs(nextVolume - this.targetVolume) > 0.001;
    this.targetVolume = nextVolume;

    if (context !== this.context) {
      this.context = context;
      if (!context) {
        this.stopAll(STOP_FADE_MS);
      } else {
        this.startContext(context);
      }
      return;
    }

    if (!context || !this.current) return;

    if (this.current.paused && !this.current.ended) {
      const promise = this.current.play();
      if (promise && typeof promise.catch === 'function') promise.catch(() => {});
    }
    if (volumeChanged) this.fadeAudio(this.current, nextVolume, VOLUME_FADE_MS);
  }

  private startContext(context: MusicContext): void {
    const tracks = MUSIC_TRACKS[context];
    if (!tracks || tracks.length === 0) {
      this.stopAll(STOP_FADE_MS);
      return;
    }

    const playlist = isPlaylistContext(context);
    let index = 0;
    if (playlist) {
      const order = tracks.map((_, i) => i);
      if (context === 'menu') {
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
      this.playlistOrder[context] = order;
      index = order[0] ?? 0;
    } else {
      index = this.pickTrackIndex(context, tracks.length);
    }
    this.lastIndex[context] = index;
    const fadeInMs =
      context === 'planning'
        ? PLANNING_FADE_IN_MS
        : context === 'battle'
          ? BATTLE_FADE_IN_MS
          : CONTEXT_FADE_IN_MS;
    const fadeOutMs =
      context === 'planning'
        ? PLANNING_FADE_OUT_MS
        : context === 'battle'
          ? BATTLE_FADE_OUT_MS
          : CONTEXT_FADE_OUT_MS;
    this.startTrack(context, index, {
      fadeInMs,
      fadeOutMs,
      randomStart: !playlist,
    });
  }

  private pickTrackIndex(context: MusicContext, count: number): number {
    if (count <= 1) return 0;
    const previous = this.lastIndex[context];
    const candidates: number[] = [];
    for (let i = 0; i < count; i++) {
      if (i !== previous) candidates.push(i);
    }
    return candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
  }

  private startTrack(
    context: MusicContext,
    index: number,
    options: { fadeInMs: number; fadeOutMs: number; randomStart: boolean },
  ): void {
    const tracks = MUSIC_TRACKS[context];
    const url = tracks?.[index];
    if (!url) return;

    const playlist = isPlaylistContext(context);
    const previousAudios = Array.from(this.live);
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.loop = !playlist || tracks.length <= 1;
    audio.volume = 0;

    this.current = audio;
    this.currentIndex = index;
    this.live.add(audio);

    for (const old of previousAudios) this.fadeOutAndRemove(old, options.fadeOutMs);

    audio.addEventListener('error', () => {
      this.live.delete(audio);
      if (this.current === audio) {
        this.current = null;
        this.currentIndex = -1;
      }
    });

    if (playlist && tracks.length > 1) {
      audio.addEventListener('timeupdate', () => this.maybeAdvancePlaylist(audio));
      audio.addEventListener('ended', () => this.advancePlaylist(audio));
    }

    const begin = (): void => {
      if (this.current !== audio || this.context !== context) return;
      if (options.randomStart) {
        const duration = audio.duration;
        if (Number.isFinite(duration) && duration > 2) {
          audio.currentTime = Math.random() * Math.max(0, duration - 2);
        }
      }
      audio.volume = 0;
      const startFadeIn = (): void => {
        if (this.current !== audio || this.context !== context) return;
        this.fadeAudio(audio, this.targetVolume, options.fadeInMs);
      };
      const promise = audio.play();
      if (promise && typeof promise.then === 'function') {
        promise.then(startFadeIn).catch(() => {});
      } else {
        startFadeIn();
      }
    };

    if (playlist || !options.randomStart) {
      begin();
    } else if (audio.readyState >= 1 && Number.isFinite(audio.duration)) {
      begin();
    } else {
      audio.addEventListener('loadedmetadata', begin, { once: true });
      if (audio.readyState === 0) audio.load();
    }
  }

  private maybeAdvancePlaylist(audio: HTMLAudioElement): void {
    const context = this.context;
    if (!context || !isPlaylistContext(context) || this.current !== audio) return;
    const tracks = MUSIC_TRACKS[context];
    if (tracks.length <= 1) return;
    const duration = audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const remaining = duration - audio.currentTime;
    const crossfade = Math.min(PLAYLIST_CROSSFADE_SECONDS, Math.max(0.6, duration * 0.2));
    if (remaining <= crossfade && remaining > 0.05) {
      this.advancePlaylist(audio, crossfade * 1000);
    }
  }

  private advancePlaylist(audio: HTMLAudioElement, fadeMs = PLAYLIST_CROSSFADE_SECONDS * 1000): void {
    const context = this.context;
    if (!context || !isPlaylistContext(context) || this.current !== audio) return;
    const tracks = MUSIC_TRACKS[context];
    if (tracks.length === 0) return;
    const order = this.playlistOrder[context] ?? tracks.map((_, i) => i);
    const position = order.indexOf(this.currentIndex);
    const nextPosition = position < 0 ? 0 : (position + 1) % order.length;
    const nextIndex = order[nextPosition] ?? 0;
    this.startTrack(context, nextIndex, {
      fadeInMs: fadeMs,
      fadeOutMs: fadeMs,
      randomStart: false,
    });
  }

  private stopAll(fadeMs: number): void {
    this.current = null;
    this.currentIndex = -1;
    for (const audio of Array.from(this.live)) {
      this.fadeOutAndRemove(audio, fadeMs);
    }
  }

  private fadeOutAndRemove(audio: HTMLAudioElement, durationMs: number): void {
    this.fadeAudio(audio, 0, durationMs, () => {
      audio.pause();
      this.live.delete(audio);
    });
  }

  private stopFade(audio: HTMLAudioElement): void {
    const raf = this.fades.get(audio);
    if (raf !== undefined) {
      cancelAnimationFrame(raf);
      this.fades.delete(audio);
    }
  }

  private fadeAudio(
    audio: HTMLAudioElement,
    target: number,
    durationMs: number,
    onDone?: () => void,
  ): void {
    this.stopFade(audio);
    const safeTarget = Math.min(clampVolume(target), this.targetVolume);
    const from = audio.volume;
    if (durationMs <= 0 || Math.abs(from - safeTarget) < 0.001) {
      audio.volume = safeTarget;
      onDone?.();
      return;
    }
    const rising = safeTarget > from;
    const started = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - started) / durationMs);
      // Fade-ins ease in gently; fade-outs drop quickly so overlapping tracks
      // never sum above the configured music volume.
      const eased = rising ? t * t * (3 - 2 * t) : t * (2 - t);
      audio.volume = clampVolume(from + (safeTarget - from) * eased);
      if (t < 1) {
        this.fades.set(audio, requestAnimationFrame(step));
      } else {
        this.fades.delete(audio);
        audio.volume = safeTarget;
        onDone?.();
      }
    };
    this.fades.set(audio, requestAnimationFrame(step));
  }
}
