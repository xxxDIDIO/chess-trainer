export type SoundName = "move" | "capture" | "check" | "promote" | "end" | "illegal" | "correct" | "wrong";

const FILE: Record<SoundName, string> = {
  move: "Move.ogg",
  capture: "Capture.ogg",
  check: "Check.ogg",
  promote: "Confirmation.ogg",
  end: "Victory.ogg",
  illegal: "Error.ogg",
  correct: "GenericNotify.ogg",
  wrong: "Defeat.ogg",
};

export const soundPrefs = { enabled: true, volume: 0.8 };

const cache = new Map<SoundName, HTMLAudioElement>();

export function playSound(name: SoundName): void {
  if (!soundPrefs.enabled || soundPrefs.volume <= 0) return;
  try {
    let audio = cache.get(name);
    if (!audio) {
      audio = new Audio(`${import.meta.env.BASE_URL}sounds/${FILE[name]}`);
      cache.set(name, audio);
    }
    audio.volume = soundPrefs.volume;
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  } catch {
    /* autoplay can be blocked until the first gesture */
  }
}
