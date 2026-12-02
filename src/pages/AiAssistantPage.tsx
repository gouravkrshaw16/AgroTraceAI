import React, { useState, useRef } from 'react';
import { Bot, Mic, MicOff, Send, Volume2, BookOpen, Loader2 } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface ChatTurn {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  speechText?: string;
  sources?: string[];
  intent?: string;
  language: string;
}

const SAMPLE_PROMPTS = [
  {
    lang: 'or',
    label: 'Odia PHI Voice Query',
    text: 'Mu kete dina pare ada harvest kariparibi?',
  },
  {
    lang: 'en',
    label: 'EU Ginger Restrictions',
    text: 'What pesticide restrictions should I check before exporting ginger to the EU?',
  },
  {
    lang: 'hi',
    label: 'Hindi Turmeric MRL',
    text: 'Koraput haldi export ke liye European Union MRL aur spray niyam kya hain?',
  },
];

export function AiAssistantPage() {
  const { user } = useAuth();
  const [language, setLanguage] = useState<'en' | 'or' | 'hi'>(
    user?.languagePref === 'or' || user?.languagePref === 'hi' ? user.languagePref : 'en'
  );
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Namaskar! Ask me about Pre-Harvest Intervals (PHI), EU/US/Codex MRL limits for Kandhamal ginger, Koraput turmeric, or export vegetables. All answers are strictly grounded in your verified spray records and regulatory tables.',
      sources: ['AgroTrace AI Verified PostgreSQL Registry'],
      language: 'en',
    },
  ]);

  const recognitionRef = useRef<any>(null);

  const speakText = (text: string, langCode: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langCode === 'hi' ? 'hi-IN' : langCode === 'or' ? 'or-IN' : 'en-IN';
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. Type your question below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    setError('');
    const recognition = new SpeechRecognition();
    recognition.lang = language === 'hi' ? 'hi-IN' : language === 'or' ? 'or-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput(transcript);
      }
      setListening(false);
    };

    recognition.onerror = () => {
      setListening(false);
      setError('Voice capture could not transcribe audio. Please try speaking again or type your question.');
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const sendQuery = async (queryText: string, overrideLang?: 'en' | 'or' | 'hi') => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    const activeLang = overrideLang || language;
    if (overrideLang) setLanguage(overrideLang);

    setError('');
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      language: activeLang,
    };
    setTurns((prev) => [...prev, userTurn]);
    setInput('');
    setLoading(true);

    try {
      const res = await apiFetch<{
        reply: string;
        speechText: string;
        sources: string[];
        detectedIntent: string;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          language: activeLang,
        }),
      });

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        sender: 'assistant',
        text: res.reply,
        speechText: res.speechText,
        sources: res.sources || [],
        intent: res.detectedIntent,
        language: activeLang,
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err: any) {
      setError(err.message || 'AI Assistant could not respond.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuery(input);
  };

  return (
    <DashboardLayout
      title="Multilingual AI Agricultural & Voice Assistant"
      breadcrumb="Workspace / AI Compliance Intelligence"
    >
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-green-800" />
              <h2 className="text-base font-bold text-slate-900 font-display">Language &amp; Voice Controls</h2>
            </div>

            <div>
              <label htmlFor="ai-lang" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Response &amp; Speech Language
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100">
                {[
                  { id: 'en', label: 'English' },
                  { id: 'or', label: 'Odia' },
                  { id: 'hi', label: 'Hindi' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLanguage(opt.id as 'en' | 'or' | 'hi')}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      language === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700">Sample Grounded Queries</div>
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  disabled={loading}
                  onClick={() => sendQuery(sample.text, sample.lang as 'en' | 'or' | 'hi')}
                  className="w-full text-left rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 hover:border-green-700 hover:bg-emerald-50/40 transition-colors"
                >
                  <div className="text-xs font-semibold text-green-800">{sample.label}</div>
                  <div className="text-xs text-slate-700 mt-0.5">&ldquo;{sample.text}&rdquo;</div>
                </button>
              ))}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <strong>Strict Grounding Guardrail:</strong> AgroTrace AI never invents dosages, PHI days, or MRL values.
              Every answer cites verified database records and regulatory tables.
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white flex flex-col min-h-[540px]">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 font-display">Compliance Consultation Thread</h2>
              <p className="text-xs text-slate-500">Connected to PostgreSQL spray records, PHI labels &amp; MRL tables</p>
            </div>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[440px]">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex ${turn.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm space-y-2 ${
                    turn.sender === 'user'
                      ? 'bg-green-800 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="whitespace-pre-line leading-relaxed">{turn.text}</div>

                  {turn.sender === 'assistant' && (
                    <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                      {turn.sources && turn.sources.length > 0 && (
                        <div className="flex items-start gap-1.5 text-xs text-slate-600">
                          <BookOpen className="h-3.5 w-3.5 text-green-800 shrink-0 mt-0.5" />
                          <span>Sources: {turn.sources.join(' · ')}</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => speakText(turn.speechText || turn.text, turn.language)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-green-800" />
                        <span>Listen</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-green-800" />
                <span>Checking verified spray records and regulatory tables...</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="border-t border-slate-200 p-4 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice recording' : 'Start voice input'}
              className={`rounded-lg border px-3 py-2.5 transition-colors ${
                listening
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              aria-label="Ask agricultural compliance question"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'or'
                  ? 'Ask in Odia or Roman Odia (e.g. Mu kete dina pare ada harvest kariparibi?)'
                  : language === 'hi'
                  ? 'Hindi mein poochein...'
                  : 'Ask about EU/US MRL limits, PHI harvest timing, or crop compliance...'
              }
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-green-700 focus:outline-none"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
