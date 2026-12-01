import { useEffect, useRef, useState } from 'react';
import { FloatingWindow } from './FloatingWindow';
import { AudioLines, Check, Loader2, Music2, Sparkles, X } from 'lucide-react';
import { useStore } from './store';
import { aiAudioGenerate, aiAudioHealth, loadAiSettings, llmHealth, llmImproveMusicPrompt, openAiListModels, type AiSettings, type JobState } from './ai';
import { AudioEditor } from './AudioEditor';

type Phase = 'idle' | 'generating' | 'done';

export function AiAudioDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const s = useStore();
  const [prompt, setPrompt] = useState('');
  const [aiCfg, setAiCfg] = useState<AiSettings>(() => loadAiSettings());
  const [llmAvailable, setLlmAvailable] = useState(false);
  const [enhancingPrompt, setEnhancingPrompt] = useState(false);
  const [lyrics, setLyrics] = useState('');
  const [instrumental, setInstrumental] = useState(true);
  const [duration, setDuration] = useState(30);
  const [bpm, setBpm] = useState('');
  const [name, setName] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; url: string; filename: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const enhanceAbortRef = useRef<AbortController | null>(null);
  const endpoint = (s.director.aiEndpoint || 'http://127.0.0.1:8765').replace(/\/+$/, '');

  useEffect(() => {
    if (!open) return;
    let active = true;

    const refreshLlmAvailability = async () => {
      const cfg = loadAiSettings();
      if (active) setAiCfg(cfg);
      let available = false;

      if (cfg.llmProvider === 'openai') {
        const isYandex = cfg.openaiBaseUrl.includes('ai.api.cloud.yandex.net');
        if (isYandex) {
          available = !!cfg.openaiApiKey && !!cfg.openaiProject && !!cfg.openaiModel;
        } else if (cfg.openaiBaseUrl.trim() && cfg.openaiModel.trim()) {
          try {
            const result = await openAiListModels(endpoint, {
              baseUrl: cfg.openaiBaseUrl,
              apiKey: cfg.openaiApiKey,
              projectId: cfg.openaiProject,
            });
            const ids = (result.data ?? []).map(item => item.id);
            available = !ids.length || ids.includes(cfg.openaiModel);
          } catch {
            available = false;
          }
        }
      } else {
        const health = await llmHealth(endpoint);
        available = !!health.loaded;
      }

      if (active) setLlmAvailable(available);
    };

    const onSettingsChanged = () => { void refreshLlmAvailability(); };
    window.addEventListener('vn-studio-ai-settings', onSettingsChanged);
    void refreshLlmAvailability();
    const interval = window.setInterval(() => {
      if (loadAiSettings().llmProvider === 'local') void refreshLlmAvailability();
    }, 8000);

    return () => {
      active = false;
      window.removeEventListener('vn-studio-ai-settings', onSettingsChanged);
      window.clearInterval(interval);
    };
  }, [open, endpoint]);

  useEffect(() => {
    if (!open) enhanceAbortRef.current?.abort();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setPrompt('');
    setLyrics('');
    setInstrumental(true);
    setDuration(30);
    setBpm('');
    setName('AI музыка');
    setPhase('idle');
    setProgress(0);
    setStage('');
    setError('');
    setResult(null);
    setSaving(false);
    setEnhancingPrompt(false);
  }, [open]);

  useEffect(() => () => {
    abortRef.current?.abort();
    enhanceAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result?.url]);

  if (!open) return null;

  const busy = phase === 'generating' || saving;
  const editingLocked = busy || enhancingPrompt;

  const generate = async () => {
    if (prompt.trim().length < 3) {
      setError('Опиши, какое звучание нужно получить.');
      return;
    }
    setError('');
    setResult(null);
    setProgress(0);
    setStage('Проверка аудиомодели…');
    setPhase('generating');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const health = await aiAudioHealth(endpoint);
      if (!health.model_loaded) {
        throw new Error(
          health.installed
            ? 'Аудиомодель не загружена. Открой настройки AI, запусти ACE-Step и дождись статуса «модель загружена».'
            : 'Аудиодвижок не установлен. Открой настройки AI и сначала установи ACE-Step 1.5.'
        );
      }
      const audio = await aiAudioGenerate(
        endpoint,
        {
          prompt: prompt.trim(),
          lyrics: instrumental ? '' : lyrics.trim(),
          duration,
          bpm: bpm.trim() ? Number(bpm) : undefined,
          instrumental,
          mode: 'music',
        },
        (job: JobState) => {
          setProgress(job.progress ?? 0);
          setStage(job.stage || 'Генерация…');
          if (job.state === 'error') setError(job.message || 'Ошибка генерации');
        },
        controller.signal,
      );
      const url = URL.createObjectURL(audio.blob);
      setResult({ blob: audio.blob, url, filename: audio.filename });
      setPhase('done');
      setProgress(1);
      setStage('Готово');
      if (!name.trim()) setName('AI музыка');
    } catch (e: any) {
      if (e?.name !== 'AbortError') setError(e?.message ?? String(e));
      setPhase('idle');
      setStage('');
    } finally {
      abortRef.current = null;
    }
  };

  const enhancePrompt = async () => {
    if (!llmAvailable || enhancingPrompt || busy) return;
    const sourcePrompt = prompt.trim();
    if (sourcePrompt.length < 3) {
      setError('Сначала введи описание музыки, которое нужно улучшить.');
      return;
    }

    const controller = new AbortController();
    enhanceAbortRef.current = controller;
    setEnhancingPrompt(true);
    setError('');
    try {
      const remote = aiCfg.llmProvider === 'openai'
        ? {
            baseUrl: aiCfg.openaiBaseUrl,
            apiKey: aiCfg.openaiApiKey,
            projectId: aiCfg.openaiProject,
            model: aiCfg.openaiModel,
          }
        : undefined;
      const improved = await llmImproveMusicPrompt(
        endpoint,
        sourcePrompt,
        {
          duration,
          bpm: bpm.trim() ? Number(bpm) : undefined,
          instrumental,
          lyrics: instrumental ? '' : lyrics,
        },
        remote,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setPrompt(improved);
        s.toast('Промпт улучшен. Проверь и отредактируй его перед генерацией.');
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') setError(e?.message ?? String(e));
    } finally {
      if (enhanceAbortRef.current === controller) enhanceAbortRef.current = null;
      setEnhancingPrompt(false);
    }
  };

  const apply = async () => {
    if (!result) return;
    setSaving(true);
    setError('');
    try {
      await s.addTrackBlob(name.trim() || 'AI музыка', result.blob, 'music');
      s.toast('AI-музыка добавлена в ассеты');
      onClose();
    } catch (e: any) {
      setError(e?.message ?? 'Не удалось сохранить аудио в ассеты');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FloatingWindow id="ai-audio-generator" title="AI-генерация музыки" open={open} onClose={onClose} width={760} height={720}>
      <div
        className="panel border border-ink-600 rounded-2xl w-[min(760px,95vw)] max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div data-floating-handle className="sticky top-0 z-10 flex items-center gap-2 px-4 py-3 border-b border-ink-700 panel cursor-move">
          <AudioLines size={16} style={{ color: 'var(--accent)' }} />
          <span className="font-display font-bold text-[13px] uppercase tracking-widest">
            AI-генерация музыки
          </span>
          <div className="flex-1" />
          <span className="chip !text-[10px]" style={{ borderColor: phase === 'done' ? '#9dff5766' : '#3a4666', color: phase === 'done' ? '#9dff57' : '#8d97b5' }}>
            {phase === 'done' ? 'аудио готово' : 'ACE-Step 1.5 · локально'}
          </span>
          <button className="btn !px-2" disabled={busy} onClick={onClose} title="Закрыть"><X size={14} /></button>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-[1fr_250px] gap-4">
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[10.5px] uppercase tracking-wider text-mute">Описание звучания</label>
                {llmAvailable && (
                  <button
                    className="btn !px-2 !py-1 text-[10px] shrink-0"
                    disabled={editingLocked || prompt.trim().length < 3}
                    onClick={() => void enhancePrompt()}
                    title="Развернуть идею в подробный музыкальный промпт"
                  >
                    {enhancingPrompt ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {enhancingPrompt ? 'Улучшаю…' : '🪄 Улучшить'}
                  </button>
                )}
              </div>
              <textarea
                className="textarea !min-h-[150px]"
                placeholder='Например: энергичный панк-рок с быстрыми барабанами и резкими гитарами'
                value={prompt}
                disabled={editingLocked}
                onChange={e => setPrompt(e.target.value)}
              />
              {llmAvailable && (
                <div className="text-[10px] text-mute mt-1">
                  Улучшенный промпт заменит исходное описание. Перед генерацией его можно свободно отредактировать.
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-[11px] text-mute">
              <input type="checkbox" checked={instrumental} disabled={editingLocked} onChange={e => setInstrumental(e.target.checked)} />
              Инструментальная композиция без вокала
            </label>

            {!instrumental && (
              <div>
                <label className="block text-[10.5px] uppercase tracking-wider text-mute mb-1">Текст песни</label>
                <textarea
                  className="textarea !min-h-[90px]"
                  value={lyrics}
                  disabled={editingLocked}
                  onChange={e => setLyrics(e.target.value)}
                  placeholder="Введи текст песни или оставь поле пустым, если модель должна работать только с описанием"
                />
              </div>
            )}

            {error && (
              <div className="text-[12px] rounded-lg border border-danger/50 bg-danger/10 text-danger px-3 py-2 leading-snug whitespace-pre-wrap">
                {error}
              </div>
            )}

            {phase === 'generating' && (
              <div className="rounded-lg border border-ink-600 bg-ink-900/70 p-3 space-y-2">
                <div className="flex items-center gap-2 text-[11px] text-mute">
                  <Loader2 size={14} className="animate-spin" />
                  {stage || 'Генерация аудио…'}
                </div>
                <div className="h-1.5 rounded bg-ink-700 overflow-hidden">
                  <div className="h-full transition-all" style={{ width: String(Math.max(3, Math.round(progress * 100))) + '%', background: 'var(--accent)' }} />
                </div>
                <div className="text-[10px] text-mute">Генерация может занять несколько минут. Не закрывай окно до завершения.</div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[10.5px] uppercase tracking-wider text-mute mb-1">Длительность: {duration} сек.</label>
              <input
                className="w-full"
                type="range"
                min={10}
                max={180}
                step={5}
                value={duration}
                disabled={editingLocked}
                onChange={e => setDuration(Number(e.target.value))}
              />
              <div className="flex justify-between text-[9px] text-mute"><span>10 сек.</span><span>3 мин.</span></div>
            </div>

            <div>
              <label className="block text-[10.5px] uppercase tracking-wider text-mute mb-1">Темп BPM (необязательно)</label>
              <input
                className="input"
                type="number"
                min={30}
                max={300}
                value={bpm}
                disabled={editingLocked}
                onChange={e => setBpm(e.target.value)}
                placeholder="Например, 90"
              />
            </div>

            <div>
              <label className="block text-[10.5px] uppercase tracking-wider text-mute mb-1">Имя в ассетах</label>
              <input className="input" value={name} disabled={editingLocked} onChange={e => setName(e.target.value)} />
            </div>

            <button className="btn btn-primary w-full justify-center" disabled={editingLocked} onClick={generate}>
              {phase === 'generating' ? <Loader2 size={14} className="animate-spin" /> : <Music2 size={14} />}
              {phase === 'generating' ? 'Генерация…' : result ? 'Сгенерировать ещё' : 'Сгенерировать'}
            </button>

            <button className="btn w-full justify-center" disabled={editingLocked || !result} onClick={apply}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Добавить в ассеты
            </button>
            <div className="text-[10px] text-mute leading-snug">
              После сохранения композиция появится в разделе «Ассеты → Музыка». Чтобы использовать её в сценарии, нажмите «+» у трека и добавьте ноду.
            </div>
          </div>
        </div>

        {result && (
          <div className="px-4 pb-4">
            <AudioEditor
              blob={result.blob}
              filename={result.filename}
              onApply={blob => {
                const url = URL.createObjectURL(blob);
                setResult(current => current ? { ...current, blob, url, filename: current.filename.replace(/\.[^.]+$/, '.wav') } : current);
                s.toast('Обработка аудио применена');
              }}
            />
          </div>
        )}
      </div>
    </FloatingWindow>
  );
}
