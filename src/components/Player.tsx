"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import { fmtDuration } from "@/lib/format";
import { autoplayDue, excluded, fresh, hasNext, MIX_SIZE, previousIndex, withMix, type MixSong, type PlayTrack, type Queue } from "@/lib/player";
import type { Playback } from "@/lib/types";
import { IClose, IMusic, IMute, IPause, IPlay, IPlaylist, ISkipBack, ISkipNext, ISparkles, IVolume } from "./icons";
import { Button, IconButton } from "./ui";

export type { PlayTrack };

interface PlayerApi {
  current: PlayTrack | null;
  queue: Queue;
  playing: boolean;
  loading: boolean;
  /** a mix is being chosen */
  mixing: boolean;
  /** when the last song ends, carry on with songs chosen from it */
  autoplay: boolean;
  now: number;
  total: number;
  volume: number;
  muted: boolean;
  play: (t: PlayTrack) => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  jump: (index: number) => void;
  startMix: () => void;
  setAutoplay: (on: boolean) => void;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  close: () => void;
}

const EMPTY: Queue = { list: [], index: 0 };
const noop = () => {};
const Ctx = createContext<PlayerApi>({
  current: null, queue: EMPTY, playing: false, loading: false, mixing: false, autoplay: true, now: 0, total: 0, volume: 1, muted: false,
  play: noop, toggle: noop, next: noop, previous: noop, jump: noop, startMix: noop, setAutoplay: noop, seek: noop, setVolume: noop, toggleMute: noop, close: noop,
});
export const usePlayer = () => useContext(Ctx);

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

const AUTOPLAY_KEY = "blac.admin.autoplay";
const RETRY_MS = 30_000;
const storedAutoplay = () => {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(AUTOPLAY_KEY) !== "off";
  } catch {
    return true;
  }
};

/** Whether the song with this id is still the one playing: a slow answer for one that was left is dropped. */
const isPlaying = (q: Queue, id: string) => q.list[q.index]?.id === id;

const whyNot = (e: unknown) =>
  e instanceof ApiError ? (e.status === 404 || e.status === 403 ? "This track is not public, so it cannot be played here." : e.message) : "The track could not be played.";

/**
 * One shared audio element for the whole admin: pressing play on another track replaces the queue. Like the app, the
 * player follows the last song with songs chosen from it (autoplay), and can start a mix from the song that is playing.
 * Playing here is not reported as listening.
 */
export function PlayerProvider({ children, onError }: { children: ReactNode; onError: (message: string) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [queue, setQueue] = useState<Queue>(EMPTY);
  // handlers need the newest queue at once, before a render
  const queueRef = useRef<Queue>(EMPTY);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mixing, setMixing] = useState(false);
  const [autoplay, setAutoplayState] = useState(storedAutoplay);
  const autoplayRef = useRef(autoplay);
  const [time, setTime] = useState({ now: 0, total: 0 });
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const token = useRef(0);
  // autoplay asks once for each song it looks beyond, and waits 30 seconds after a failure
  const asked = useRef<{ id: string; done: Promise<void> } | null>(null);
  const retryAt = useRef(0);
  const current = queue.list[queue.index] ?? null;

  const commit = useCallback((q: Queue) => {
    queueRef.current = q;
    setQueue(q);
  }, []);

  const close = useCallback(() => {
    token.current++;
    const a = audio.current;
    if (a) {
      a.pause();
      a.removeAttribute("src");
    }
    asked.current = null;
    commit(EMPTY);
    setPlaying(false);
    setLoading(false);
  }, [commit]);

  /** Starts the song at `index` of the queue. One that cannot be played is passed over. */
  const go = useCallback(
    function run(index: number) {
      const a = audio.current;
      const q = queueRef.current;
      const t = q.list[index];
      if (!a || !t) return;
      commit({ ...q, index });
      const mine = ++token.current;
      setLoading(true);
      setPlaying(false);
      setTime({ now: 0, total: 0 });
      a.pause();
      api<Playback>(`/api/playback/${t.id}`)
        .then((p) => {
          if (mine !== token.current) return;
          const url = p.playback?.mode === "url" ? p.playback.url : undefined;
          if (!url) throw new ApiError(0, "no_url", "This track cannot be played here.");
          a.src = url;
          return a.play();
        })
        .catch((e: unknown) => {
          if (mine !== token.current) return;
          onError(whyNot(e));
          if (hasNext(queueRef.current)) run(index + 1);
          else close();
        })
        .finally(() => {
          if (mine === token.current) setLoading(false);
        });
    },
    [commit, onError, close],
  );

  const play = useCallback(
    (t: PlayTrack) => {
      asked.current = null;
      commit({ list: [t], index: 0 });
      go(0);
    },
    [commit, go],
  );

  /** Songs chosen from the one playing, new to the queue. */
  const choose = useCallback(async (reason: "mix" | "autoplay"): Promise<{ from: PlayTrack; songs: PlayTrack[] } | null> => {
    const q = queueRef.current;
    const from = q.list[q.index];
    if (!from) return null;
    const r = await api<{ tracks?: MixSong[] }>("/api/mixes", { method: "POST", body: { trackId: from.id, reason, excludeTrackIds: excluded(q.list), limit: MIX_SIZE } });
    return { from, songs: fresh(r.tracks ?? [], queueRef.current.list) };
  }, []);

  /** Autoplay: adds songs like the last one, once for that song. */
  const ask = useCallback(
    (from: PlayTrack): Promise<void> => {
      if (asked.current?.id === from.id) return asked.current.done;
      const done = choose("autoplay")
        .then((r) => {
          if (r && r.songs.length && isPlaying(queueRef.current, from.id) && !hasNext(queueRef.current)) commit({ ...queueRef.current, list: [...queueRef.current.list, ...r.songs] });
        })
        .catch(() => {
          retryAt.current = Date.now() + RETRY_MS;
          if (asked.current?.id === from.id) asked.current = null;
        });
      asked.current = { id: from.id, done };
      return done;
    },
    [choose, commit],
  );

  /** Next: the song after this one; on the last song, the ones autoplay finds. */
  const next = useCallback(async () => {
    const q = queueRef.current;
    const from = q.list[q.index];
    if (!from) return;
    if (!hasNext(q)) {
      if (!autoplayRef.current) return;
      setLoading(true);
      await ask(from);
      setLoading(false);
      if (!isPlaying(queueRef.current, from.id)) return;
    }
    const now = queueRef.current;
    if (hasNext(now)) go(now.index + 1);
  }, [ask, go]);

  const previous = useCallback(() => {
    const a = audio.current;
    const q = queueRef.current;
    const i = previousIndex(q, a?.currentTime ?? 0);
    if (i === q.index) {
      if (a) a.currentTime = 0;
    } else go(i);
  }, [go]);

  const startMix = useCallback(async () => {
    const q = queueRef.current;
    const from = q.list[q.index];
    if (!from) return;
    setMixing(true);
    try {
      const r = await choose("mix");
      if (!r || !isPlaying(queueRef.current, from.id)) return;
      if (r.songs.length === 0) return onError("No songs like this one were found.");
      commit(withMix(queueRef.current, r.songs));
      asked.current = { id: from.id, done: Promise.resolve() };
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "A mix could not be started.");
    } finally {
      setMixing(false);
    }
  }, [choose, commit, onError]);

  const setAutoplay = useCallback((on: boolean) => {
    autoplayRef.current = on;
    setAutoplayState(on);
    try {
      window.localStorage.setItem(AUTOPLAY_KEY, on ? "on" : "off");
    } catch {
      // not kept: it applies until the page is closed
    }
  }, []);

  const toggle = useCallback(() => {
    const a = audio.current;
    if (!a || !a.src) return;
    if (a.paused) void a.play();
    else a.pause();
  }, []);

  const seek = useCallback((s: number) => {
    if (audio.current) audio.current.currentTime = s;
  }, []);
  const setVolume = useCallback((v: number) => {
    if (audio.current) audio.current.volume = v;
    setVolumeState(v);
    if (v > 0) setMuted(false);
  }, []);
  const toggleMute = useCallback(() => {
    setMuted((m) => {
      if (audio.current) audio.current.muted = !m;
      return !m;
    });
  }, []);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onTime = () => {
      const total = Number.isFinite(a.duration) ? a.duration : 0;
      setTime({ now: a.currentTime, total });
      // far enough into the last song: look for what follows it
      const q = queueRef.current;
      const from = q.list[q.index];
      if (from && !hasNext(q) && autoplayRef.current && Date.now() >= retryAt.current && autoplayDue(a.currentTime, total, false)) void ask(from);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      void next();
    };
    const onErr = () => {
      if (a.getAttribute("src")) onError("The audio could not be loaded.");
      setPlaying(false);
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onTime);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onErr);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onTime);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onErr);
    };
  }, [onError, ask, next]);

  // Space plays or pauses (unless the person is typing or pressing a button).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (typing(e.target) || (e.target instanceof HTMLElement && ["BUTTON", "A", "SUMMARY"].includes(e.target.tagName))) return;
      if (!audio.current?.src) return;
      e.preventDefault();
      toggle();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggle]);

  const value = useMemo(
    () => ({
      current, queue, playing, loading, mixing, autoplay, now: time.now, total: time.total, volume, muted,
      play, toggle, next: () => void next(), previous, jump: go, startMix: () => void startMix(), setAutoplay, seek, setVolume, toggleMute, close,
    }),
    [current, queue, playing, loading, mixing, autoplay, time, volume, muted, play, toggle, next, previous, go, startMix, setAutoplay, seek, setVolume, toggleMute, close],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <audio ref={audio} preload="none" />
    </Ctx.Provider>
  );
}

/** What is coming, with the song that is playing marked. Choosing a song plays it. */
function UpNext() {
  const p = usePlayer();
  const { list, index } = p.queue;
  const last = !hasNext(p.queue);
  return (
    <div role="dialog" aria-label="Queue" className="absolute bottom-full right-3 z-20 mb-2 flex max-h-80 w-80 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-card border border-line bg-panel shadow-pop">
      <ul className="scroll-thin min-h-0 flex-1 divide-y divide-line overflow-y-auto">
        {list.map((t, i) => (
          <li key={t.id}>
            <button type="button" onClick={() => (i === index ? p.toggle() : p.jump(i))} aria-current={i === index ? "true" : undefined} className={`flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-sunken/60 ${i === index ? "bg-primary-soft/60" : ""}`}>
              <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-faint">{i === index ? (p.playing ? <IPlay size={12} /> : <IPause size={12} />) : i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${i === index ? "font-semibold" : ""}`}>{t.title}</span>
                <span className="block truncate text-[11px] text-muted">{t.artist || "Preview"}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {last && <p className="border-t border-line px-3 py-2 text-xs text-muted">{p.autoplay ? `Autoplay adds songs like “${list[index]?.title}” as this one plays.` : "Autoplay is off: the music stops after this song."}</p>}
    </div>
  );
}

/** The transport bar docked at the bottom of the workspace. Shows nothing until a track is chosen. */
export function PlayerBar() {
  const p = usePlayer();
  const [open, setOpen] = useState(false);
  if (!p.current) return null;
  const max = Math.max(1, Math.floor(p.total));
  const pos = Math.min(Math.floor(p.now), max);
  return (
    <div role="region" aria-label="Player" className="relative flex h-14 shrink-0 items-center gap-2 border-t border-line bg-panel px-4 sm:gap-3">
      {open && <UpNext />}
      <span className="hidden sm:block">
        <IconButton small label="Previous" onClick={p.previous}>
          <ISkipBack size={15} />
        </IconButton>
      </span>
      <IconButton label={p.playing ? "Pause (Space)" : "Play (Space)"} variant="primary" onClick={p.toggle} disabled={p.loading}>
        {p.loading ? <span className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : p.playing ? <IPause size={15} /> : <IPlay size={15} />}
      </IconButton>
      <IconButton small label={hasNext(p.queue) || p.autoplay ? "Next" : "Next (nothing is queued, and autoplay is off)"} onClick={p.next} disabled={!hasNext(p.queue) && !p.autoplay}>
        <ISkipNext size={15} />
      </IconButton>
      <div className="flex min-w-0 basis-56 items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-creative/10 text-creative-ink">
          <IMusic size={15} />
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium leading-tight">{p.current.title}</div>
          <div className="truncate text-[11px] text-muted">{p.current.artist || "Preview"}</div>
        </div>
      </div>
      <span className="hidden w-9 text-right text-[11px] tabular-nums text-muted sm:block">{fmtDuration(p.now * 1000)}</span>
      <input
        type="range"
        aria-label="Seek"
        className="hidden h-1 flex-1 cursor-pointer accent-primary sm:block"
        min={0}
        max={max}
        value={pos}
        onChange={(e) => p.seek(Number(e.target.value))}
      />
      <span className="hidden w-9 text-[11px] tabular-nums text-muted sm:block">{fmtDuration(p.total * 1000)}</span>
      <IconButton small label="Start a mix from this song" onClick={p.startMix} disabled={p.mixing}>
        {p.mixing ? <span className="size-3 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /> : <ISparkles size={15} />}
      </IconButton>
      <span className="hidden md:block">
        <Button small variant={p.autoplay ? "primary" : undefined} aria-pressed={p.autoplay} title="Carry on with songs like the last one" onClick={() => p.setAutoplay(!p.autoplay)}>
          Autoplay
        </Button>
      </span>
      <IconButton small label="Queue" aria-expanded={open} className={open ? "text-primary" : undefined} onClick={() => setOpen((o) => !o)}>
        <IPlaylist size={15} />
      </IconButton>
      <div className="hidden items-center gap-1 lg:flex">
        <IconButton small label={p.muted || p.volume === 0 ? "Unmute" : "Mute"} onClick={p.toggleMute}>
          {p.muted || p.volume === 0 ? <IMute size={15} /> : <IVolume size={15} />}
        </IconButton>
        <input type="range" aria-label="Volume" className="h-1 w-20 cursor-pointer accent-primary" min={0} max={1} step={0.05} value={p.muted ? 0 : p.volume} onChange={(e) => p.setVolume(Number(e.target.value))} />
      </div>
      <IconButton small label="Close player" onClick={p.close}>
        <IClose size={15} />
      </IconButton>
    </div>
  );
}

/** A small play/pause button for a track row. */
export function PlayButton({ track, disabled, title }: { track: PlayTrack; disabled?: boolean; title?: string }) {
  const p = usePlayer();
  const active = p.current?.id === track.id;
  const label = `${active && p.playing ? "Pause" : "Play"} ${track.title}`;
  return (
    <IconButton small label={disabled ? (title ?? "Not public: cannot be played here") : label} disabled={disabled} className={active ? "text-primary" : undefined} onClick={() => (active ? p.toggle() : p.play(track))}>
      {active && p.loading ? <span className="size-3 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /> : active && p.playing ? <IPause size={14} /> : <IPlay size={14} />}
    </IconButton>
  );
}
