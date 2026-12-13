// Web Audio is created and resumed only from a player's button press.
import { soundForEvent } from './sound-core.js';

export function createSound(AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext) {
  let audio = null;
  let output = null;
  let enabled = true;

  function unlock() {
    if (!AudioContextClass) return;
    try {
      if (!audio || audio.state === 'closed') {
        const nextAudio = new AudioContextClass();
        const nextOutput = nextAudio.createGain();
        nextOutput.gain.value = enabled ? 1 : 0;
        nextOutput.connect(nextAudio.destination);
        audio = nextAudio;
        output = nextOutput;
      }
      if (audio.state === 'suspended' || audio.state === 'interrupted') {
        audio.resume().catch(() => {});
      }
    } catch {
      // Audio may be unavailable; it must never prevent the game from running.
    }
  }

  function toggle() {
    enabled = !enabled;
    if (output && audio.state !== 'closed') output.gain.setValueAtTime(enabled ? 1 : 0, audio.currentTime);
  }

  function play(type, altitude) {
    if (!enabled || !audio || audio.state !== 'running') return;
    const sound = soundForEvent(type, altitude);
    if (!sound) return;
    try {
      const now = audio.currentTime;
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = sound.wave;
      oscillator.frequency.setValueAtTime(sound.frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(sound.endFrequency, now + sound.duration);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.05, now + 0.005);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + sound.duration);
      oscillator.connect(envelope);
      envelope.connect(output);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + sound.duration);
    } catch {
      // A failed sound should not interrupt the game.
    }
  }

  return { unlock, toggle, play, get enabled() { return enabled; } };
}