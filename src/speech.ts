/**
 * Lecture à voix haute des annonces, via l'API Web Speech native.
 * Aucun service externe : le téléphone parle tout seul, même hors ligne.
 */

export interface Speech {
  supported: boolean;
  enabled: boolean;
  speak(text: string): void;
  stop(): void;
  setEnabled(enabled: boolean): void;
}

const RATE = 0.95;
const PITCH = 1.0;
const FRENCH_LANG = 'fr-FR';

function synth(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  return window.speechSynthesis;
}

function pickFrenchVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const fr = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
  return fr[0] ?? null;
}

export function createSpeech(): Speech {
  const s = synth();
  let enabled = true;

  return {
    supported: s !== null,
    get enabled() {
      return enabled;
    },
    setEnabled(value: boolean) {
      enabled = value;
      if (!value && s) s.cancel();
    },
    speak(text: string) {
      if (!enabled || !s) return;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = FRENCH_LANG;
      utterance.rate = RATE;
      utterance.pitch = PITCH;
      const voice = pickFrenchVoice(s.getVoices());
      if (voice) utterance.voice = voice;
      s.speak(utterance);
    },
    stop() {
      if (s) s.cancel();
    },
  };
}

/** Lit une liste d'annonces à la suite. */
export function speakLines(speech: Speech, lines: string[]): void {
  speech.stop();
  for (const line of lines) speech.speak(line);
}