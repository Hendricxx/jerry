import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export interface UseVoiceResult {
  isSpeechSupported: boolean;
  isMicActive: boolean;
  voiceModeLabel: string;
  startCapture: (onFinalTranscript: (text: string) => void, onInterim: (text: string) => void, onFallback: () => void) => void;
  stopCapture: () => void;
  speakReply: (text: string, muted: boolean) => void;
}

export function useVoiceInterface(): UseVoiceResult {
  const [isSpeechSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [isMicActive, setIsMicActive] = useState(false);
  const [voiceModeLabel, setVoiceModeLabel] = useState<string>(() =>
    getSpeechRecognitionCtor() ? 'Web Speech ready' : 'Simulated voice fallback'
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const gotResultRef = useRef(false);

  const stopCapture = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        // Ignore already-stopped recognition errors
      }
    }
    setIsMicActive(false);
  }, []);

  const startCapture = useCallback(
    (
      onFinalTranscript: (text: string) => void,
      onInterim: (text: string) => void,
      onFallback: () => void
    ) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceModeLabel('Simulated voice fallback');
        onFallback();
        return;
      }

      stopCapture();
      gotResultRef.current = false;

      try {
        const recognition = new Ctor();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.continuous = false;

        recognition.onresult = (event) => {
          let interim = '';
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const text = res[0]?.transcript ?? '';
            if (res.isFinal) {
              finalText += text;
            } else {
              interim += text;
            }
          }
          if (interim) {
            onInterim(interim.trim());
          }
          if (finalText.trim()) {
            gotResultRef.current = true;
            setIsMicActive(false);
            setVoiceModeLabel('Web Speech active');
            onFinalTranscript(finalText.trim());
          }
        };

        recognition.onerror = () => {
          setIsMicActive(false);
          setVoiceModeLabel('Simulated voice fallback');
          if (!gotResultRef.current) {
            onFallback();
          }
        };

        recognition.onend = () => {
          setIsMicActive(false);
        };

        recognitionRef.current = recognition;
        setIsMicActive(true);
        setVoiceModeLabel('Web Speech listening');
        recognition.start();
      } catch {
        setIsMicActive(false);
        setVoiceModeLabel('Simulated voice fallback');
        onFallback();
      }
    },
    [stopCapture]
  );

  const speakReply = useCallback((text: string, muted: boolean) => {
    if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.04;
      utterance.pitch = 0.98;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis is optional in headless/sandbox environments
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCapture();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [stopCapture]);

  return {
    isSpeechSupported,
    isMicActive,
    voiceModeLabel,
    startCapture,
    stopCapture,
    speakReply,
  };
}
