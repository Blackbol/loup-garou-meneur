/**
 * Lecture à voix haute des annonces, via l'API Web Speech native.
 * Aucun service externe : le téléphone parle tout seul, même hors ligne.
 */

export interface Speech {
  supported: boolean;
  enabled: boolean;
  /** Voix choisie au réglage, par URI ; vide pour la première voix française. */
  voiceUri: string;
  rate: number;
  speak(text: string): void;
  stop(): void;
  setEnabled(enabled: boolean): void;
  setVoice(voiceUri: string): void;
  setRate(rate: number): void;
}

/** Ce que le meneur choisit pour la voix du compte. */
export interface SpeechSettings {
  enabled: boolean;
  voiceUri: string;
  rate: number;
}

const DEFAULT_RATE = 0.95;
const PITCH = 1.0;
const FRENCH_LANG = 'fr-FR';
const SETTINGS_KEY = 'loup-garou-meneur:voix:v1';

/** Les réglages de voix, lus au démarrage ; un stockage cassé ne bloque pas. */
export function loadSpeechSettings(): SpeechSettings {
  const fallback = { enabled: true, voiceUri: '', rate: DEFAULT_RATE };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SpeechSettings>;
    return {
      enabled: parsed.enabled !== false,
      voiceUri: typeof parsed.voiceUri === 'string' ? parsed.voiceUri : '',
      rate: typeof parsed.rate === 'number' && parsed.rate >= 0.5 && parsed.rate <= 2
        ? parsed.rate
        : DEFAULT_RATE,
    };
  } catch {
    return fallback;
  }
}

export function saveSpeechSettings(settings: SpeechSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Navigation privée : la voix marche, le choix ne survit pas au rechargement.
  }
}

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
  const saved = loadSpeechSettings();
  let enabled = saved.enabled;
  let voiceUri = saved.voiceUri;
  let rate = saved.rate;

  function persist(): void {
    saveSpeechSettings({ enabled, voiceUri, rate });
  }

  return {
    supported: s !== null,
    get enabled() {
      return enabled;
    },
    get voiceUri() {
      return voiceUri;
    },
    get rate() {
      return rate;
    },
    setEnabled(value: boolean) {
      enabled = value;
      if (!value && s) s.cancel();
      persist();
    },
    setVoice(value: string) {
      voiceUri = value;
      persist();
    },
    setRate(value: number) {
      rate = value;
      persist();
    },
    speak(text: string) {
      if (!enabled || !s) return;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = FRENCH_LANG;
      utterance.rate = rate;
      utterance.pitch = PITCH;
      const voices = s.getVoices();
      const chosen = voiceUri
        ? voices.find((v) => v.voiceURI === voiceUri) ?? pickFrenchVoice(voices)
        : pickFrenchVoice(voices);
      if (chosen) utterance.voice = chosen;
      s.speak(utterance);
    },
    stop() {
      if (s) s.cancel();
    },
  };
}

/**
 * Les voix que le navigateur propose, françaises d'abord.
 * `getVoices()` se remplit de façon asynchrone : l'appelant écoute
 * `voiceschanged` avant d'afficher la liste.
 */
export function listVoices(): SpeechSynthesisVoice[] {
  const s = synth();
  if (!s) return [];
  const all = s.getVoices();
  const fr = all.filter((v) => v.lang.toLowerCase().startsWith('fr'));
  return [...fr, ...all.filter((v) => !fr.includes(v))];
}

/** Lit une liste d'annonces à la suite. */
export function speakLines(speech: Speech, lines: string[]): void {
  speech.stop();
  for (const line of lines) speech.speak(line);
}