import { usePrefs } from './prefs';

/** Mỗi nốt: [kiểu sóng, tần số đầu, tần số cuối (Hz), bắt đầu lúc, độ dài (giây)] */
type Note = [OscillatorType, number, number, number, number];

const SOUNDS = {
  hit: [['square', 220, 50, 0, 0.35]],
  miss: [['sine', 700, 180, 0, 0.3]],
  sunk: [['square', 220, 50, 0, 0.35], ['sawtooth', 300, 30, 0.2, 0.9]],
  win: [['triangle', 523, 523, 0, 0.18], ['triangle', 659, 659, 0.15, 0.18], ['triangle', 784, 784, 0.3, 0.18], ['triangle', 1047, 1047, 0.45, 0.5]],
  lose: [['triangle', 440, 440, 0, 0.25], ['triangle', 349, 349, 0.22, 0.25], ['triangle', 262, 196, 0.44, 0.7]],
} satisfies Record<string, Note[]>;

let ctx: AudioContext | undefined;

function audio() {
  ctx ??= new AudioContext();
  void ctx.resume();
  return ctx;
}

function playNotes(ac: BaseAudioContext, notes: Note[], volume: number) {
  for (const [wave, from, to, delay, length] of notes) {
    const start = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(start + length);
  }
}

/** Phát hiệu ứng âm thanh, trừ khi đã tắt ở màn Cài đặt */
export function playSound(name: keyof typeof SOUNDS) {
  if (usePrefs.getState().sound) playNotes(audio(), SOUNDS[name] as Note[], 0.15);
}

const BEAT = 0.3;
/** Mỗi ô nhịp: nốt trầm rồi 3 nốt của hợp âm (Hz) */
const CHORDS = [
  [110, 220, 262, 330], // La thứ
  [87, 220, 262, 349], // Fa
  [131, 196, 262, 330], // Đô
  [98, 196, 247, 294], // Son
  [110, 262, 330, 440], // La thứ
  [87, 262, 349, 440], // Fa
  [147, 220, 294, 349], // Rê thứ
  [82, 208, 247, 330], // Mi
];
/** Thứ tự rải các nốt của hợp âm trong một ô nhịp */
const PATTERN = [1, 2, 3, 2, 1, 2, 3, 2];
const BAR = BEAT * PATTERN.length;

/** Dựng sẵn một vòng nhạc để phát lặp */
function renderMusic() {
  const ac = new OfflineAudioContext(1, CHORDS.length * BAR * 44100, 44100);
  CHORDS.forEach((chord, i) => {
    playNotes(ac, [['triangle', chord[0], chord[0], i * BAR, BAR]], 0.14);
    playNotes(ac, PATTERN.map((n, j): Note => ['triangle', chord[n], chord[n], i * BAR + j * BEAT, BEAT]), 0.08);
  });
  return ac.startRendering();
}

let loop: Promise<AudioBuffer> | undefined;
let music: AudioBufferSourceNode | undefined;
let musicWanted = false;

/** Bật hoặc tắt nhạc nền */
export async function setMusic(on: boolean) {
  musicWanted = on;
  if (!on) {
    music?.stop();
    music = undefined;
    return;
  }
  const buffer = await (loop ??= renderMusic());
  if (!musicWanted || music) return;
  const ac = audio();
  music = ac.createBufferSource();
  music.buffer = buffer;
  music.loop = true;
  music.connect(ac.destination);
  music.start();
}
