import { type SoundData, sounds } from "./assets";

interface Voice { sound: number; source: AudioBufferSourceNode; gain: GainNode }

let ctx: AudioContext | null = null;
let master: GainNode;
const buffers = new Map<number, AudioBuffer>();
let voices: Voice[] = [];
const gains = new Map<number, number>(), pitches = new Map<number, number>();
const paused = new Map<number, number>();       // sound -> position in seconds
const waiting = new Set<number>();              // loops asked for before they could play
const startedAt = new Map<number, number>();

const VOLUME = 0.7;

/**
 * Songs are streamed, as in the original: a browser would need many seconds to decode one whole.
 * They are the .ogg files; every sound effect is a .wav.
 */
const songs = new Map<number, HTMLAudioElement>();
const playing = new Set<number>();
let hidden = false;
const isOgg = (base64: string) => base64.startsWith("T2dn");

function bytesOf(s: SoundData): Uint8Array<ArrayBuffer> {
  const raw = atob(s.data), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  s.data = "";
  return bytes;
}
function playSong(s: number, song: HTMLAudioElement, loop: boolean, offset: number): void {
  song.loop = loop;
  song.preservesPitch = false;
  song.playbackRate = pitches.get(s) ?? 1;
  song.volume = Math.min(1, gainOf(s) * VOLUME);
  song.currentTime = offset;
  playing.add(s);
  continueSongs();
}
/** Starts every song that should be heard but is not, which includes any the browser refused to start earlier. */
function continueSongs(): void {
  if (hidden) return;
  for (const s of playing) { const song = songs.get(s)!; if (song.paused) song.play().catch(() => { /* tried again on the next key press */ }); }
}

export async function loadAudio(): Promise<void> {
  if (typeof AudioContext === "undefined") return;
  for (const s of sounds.values()) {
    if (!isOgg(s.data)) continue;
    const song = new Audio(URL.createObjectURL(new Blob([bytesOf(s)], { type: "audio/ogg" })));
    song.preload = "auto";
    song.onended = () => playing.delete(s.index);
    songs.set(s.index, song);
  }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);
  const c = ctx;
  // However the browser comes to allow sound, start the loops that were waiting for it.
  c.onstatechange = startWaiting;
  // One at a time, small effects first, so decoding never holds up the game for long.
  for (const s of [...sounds.values()].filter((s) => !songs.has(s.index)).sort((a, b) => a.data.length - b.data.length)) {
    try { buffers.set(s.index, await c.decodeAudioData(bytesOf(s).buffer)); }
    catch (e) { console.warn(`Could not decode ${s.name}`, e); }
    startWaiting();
  }
}
function startWaiting(): void {
  if (ctx?.state !== "running") return;
  for (const s of [...waiting]) if (buffers.has(s)) { waiting.delete(s); start(s, true, 0); }
}

/** Browsers keep audio off until the player presses something. */
export function unlockAudio(): void {
  continueSongs();
  if (!ctx || ctx.state === "running") return;
  void ctx.resume().then(startWaiting);
}
export function setAudioSuspended(off: boolean): void {
  hidden = off;
  if (off) for (const s of playing) songs.get(s)!.pause();
  else continueSongs();
  if (!ctx) return;
  if (off && ctx.state === "running") void ctx.suspend();
  else if (!off && ctx.state === "suspended") void ctx.resume();
}

const gainOf = (s: number) => gains.get(s) ?? sounds.get(s)?.volume ?? 1;

function start(sound: number, loop: boolean, offset: number): void {
  const song = songs.get(sound), buffer = buffers.get(sound);
  if (song) { playSong(sound, song, loop, offset); return; }
  if (!ctx) return;
  if (!buffer || ctx.state !== "running") { if (loop) waiting.add(sound); return; }
  const source = ctx.createBufferSource(), gain = ctx.createGain();
  source.buffer = buffer;
  source.loop = loop;
  source.playbackRate.value = pitches.get(sound) ?? 1;
  gain.gain.value = gainOf(sound);
  source.connect(gain).connect(master);
  const v: Voice = { sound, source, gain };
  source.onended = () => { voices = voices.filter((o) => o !== v); };
  source.start(0, offset);
  if (loop) startedAt.set(sound, ctx.currentTime - offset / source.playbackRate.value);
  voices.push(v);
}

export const snd_play = (s: number): void => start(s, false, 0);
export function snd_stop(s: number): void {
  waiting.delete(s); paused.delete(s);
  if (playing.delete(s)) songs.get(s)!.pause();
  for (const v of voices) if (v.sound === s) v.source.stop();
  voices = voices.filter((v) => v.sound !== s);
}
export const audio_stop_sound = snd_stop;
export function stopAllSounds(except = -1): void {
  for (const s of new Set([...voices.map((v) => v.sound), ...waiting, ...playing, ...paused.keys()])) if (s !== except) snd_stop(s);
}
export const snd_isplaying = (s: number): number => (voices.some((v) => v.sound === s) || waiting.has(s) || playing.has(s) ? 1 : 0);

export function caster_set_volume(s: number, volume: number): void {
  gains.set(s, volume);
  const song = songs.get(s);
  if (song) song.volume = Math.min(1, volume * VOLUME);
  for (const v of voices) if (v.sound === s) v.gain.gain.value = volume;
}
export function caster_play(s: number, volume: number, pitch: number): void {
  gains.set(s, volume); pitches.set(s, pitch);
  start(s, false, 0);
}
export function caster_loop(s: number, volume: number, pitch: number): void {
  gains.set(s, volume); pitches.set(s, pitch);
  start(s, true, 0);
}
/** caster_free(all) silences everything. */
export const caster_free = (s: number): void => { if (s === -3) stopAllSounds(); else snd_stop(s); };
export const caster_stop = caster_free;
export function caster_pause(s: number): void {
  if (playing.has(s)) { const at = songs.get(s)!.currentTime; snd_stop(s); paused.set(s, at); return; }
  const buffer = buffers.get(s);
  if (!ctx || !buffer || !voices.some((v) => v.sound === s)) return;
  const at = ((ctx.currentTime - (startedAt.get(s) ?? ctx.currentTime)) * (pitches.get(s) ?? 1)) % buffer.duration;
  snd_stop(s);
  paused.set(s, at);
}
export function caster_resume(s: number): void {
  const at = paused.get(s);
  if (at === undefined) return;
  paused.delete(s);
  start(s, true, at);
}
