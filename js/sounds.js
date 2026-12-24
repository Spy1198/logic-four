// Short sounds, made with the Web Audio API, so there are no sound files.

let audio = null; // browsers only allow sound after the first click
let isOn = true;

export function setSound(on) {
  isOn = on;
}

// One soft note. "after" is how many seconds to wait.
function note(frequency, { after = 0, length = 0.15, volume = 0.12, type = "triangle" } = {}) {
  if (!isOn || !globalThis.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume();
  const begin = audio.currentTime + after;
  const oscillator = audio.createOscillator();
  const loudness = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  loudness.gain.setValueAtTime(volume, begin);
  loudness.gain.exponentialRampToValueAtTime(0.0001, begin + length);
  oscillator.connect(loudness).connect(audio.destination);
  oscillator.start(begin);
  oscillator.stop(begin + length);
}

// A 1 sounds higher than a 0.
export const playDrop = (digit, after) => note(digit === 1 ? 330 : 220, { after, length: 0.2, volume: 0.2 });
export const playPick = () => note(520, { length: 0.06, volume: 0.05 });
export const playTick = () => note(880, { length: 0.05, volume: 0.06, type: "square" });
export const playMessage = () => note(700, { length: 0.12 });
export const playWin = () => [392, 494, 587, 784].forEach((f, i) => note(f, { after: 0.6 + i * 0.12, length: 0.3 }));
export const playLoss = () => [330, 277, 220].forEach((f, i) => note(f, { after: 0.6 + i * 0.18, length: 0.35 }));
