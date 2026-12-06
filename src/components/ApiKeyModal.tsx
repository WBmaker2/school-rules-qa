import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
  AlertCircle,
} from 'lucide-react';
import type { AppSettings } from '../types/rulesQa';
import { testApiKeyConnection } from '../services/gemini/geminiClient';

interface ApiKeyModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: Partial<AppSettings>, shouldSyncCloud?: boolean) => void;
}

export function ApiKeyModal({ open, settings, onClose, onSave }: ApiKeyModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [enableWebSearchFallback, setEnableWebSearchFallback] = useState(
    settings.enableWebSearchFallback
  );
  const [syncAfterSave, setSyncAfterSave] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setSchoolName(settings.schoolName);
      setApiKey(settings.apiKey);
      setEnableWebSearchFallback(settings.enableWebSearchFallback);
      setSyncAfterSave(!settings.fileSearchStoreName);
      setTestResult(null);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [
    open,
    settings.schoolName,
    settings.apiKey,
    settings.enableWebSearchFallback,
    settings.fileSearchStoreName,
  ]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleTest = async () => {
    if (!apiKey.trim()) {
      setTestResult({ ok: false, message: '먼저 API 키를 입력해 주세요.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await testApiKeyConnection(apiKey.trim());
    setTestResult(res);
    setTesting(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = apiKey.trim();
    onSave(
      {
        schoolName: schoolName.trim() || '우리 학교',
        apiKey: trimmedKey,
        enableWebSearchFallback,
      },
      Boolean(trimmedKey && syncAfterSave)
    );
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="api-key-modal-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <KeyRound className="h-4 w-4" />
          </div>
          <h1 id="api-key-modal-title" className="text-base font-bold text-slate-900">
            Google AI Studio API 키 및 학교 설정
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="설정 모달 닫기"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
        {/* Privacy Guarantee */}
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <div className="leading-relaxed">
            <strong className="font-semibold">브라우저 전용 보관 (Zero-Server BYOK):</strong>{' '}
            입력한 API 키는 이 브라우저의 <code className="rounded bg-emerald-100 px-1">localStorage</code>에만
            저장되며, 외부 중계 서버 없이 Google Gemini API와 직접 통신합니다.
          </div>
        </div>

        {/* School Name */}
        <div>
          <label htmlFor="school-name-input" className="mb-1.5 block text-xs font-semibold text-slate-700">
            우리 학교명 (문서 내보내기 헤더 및 Store 명칭에 표시)
          </label>
          <input
            id="school-name-input"
            type="text"
            value={schoolName}
            onChange={(e) => setSchoolName(e.target.value)}
            placeholder="예: 경북 한빛중학교"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* API Key */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="gemini-api-key-input" className="text-xs font-semibold text-slate-700">
              Google AI Studio 무료 API 키
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
            >
              무료 키 발급받기
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="relative">
            <input
              id="gemini-api-key-input"
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              autoFocus
              autoComplete="off"
              className="w-full rounded-lg border border-slate-300 py-2 pr-10 pl-3 font-mono text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'API 키 숨기기' : 'API 키 표시'}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            API 키를 비워두면 경상북도교육청 체험 모드로 모든 기능을 먼저 테스트할 수 있습니다.
          </p>
        </div>

        {/* Multi-Device Cloud Store Sync Option */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-blue-200/80 bg-blue-50/50 p-3">
          <input
            type="checkbox"
            checked={syncAfterSave}
            onChange={(e) => setSyncAfterSave(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
          />
          <div className="text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-blue-950">
              <CloudDownload className="h-3.5 w-3.5 text-blue-700" />
              <span>저장 직후 기존 클라우드 규정집 서고(Store) 자동 동기화</span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              다른 기기(교무실 PC ↔ 노트북)에서 이미 업로드한 Gemini File Search Store 목록을 즉시 복원합니다.
            </div>
          </div>
        </label>

        {/* Branch B Google Search Fallback Option */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <input
            type="checkbox"
            checked={enableWebSearchFallback}
            onChange={(e) => setEnableWebSearchFallback(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
          />
          <div className="text-xs">
            <div className="font-semibold text-slate-800">
              교육청 공지 분석 시 Google Search 보조 검색 함께 사용
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Branch B(<code className="rounded bg-slate-200/70 px-1">url_context</code>)에서 추가 법령·시행지침 확인이 필요할 때 보조 웹 검색을 허용합니다.
            </div>
          </div>
        </label>

        {/* Connection Test Result */}
        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
              testResult.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}

        {/* Footer Buttons */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !apiKey.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            연결 테스트
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              data-testid="save-api-key-btn"
              className="rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-900"
            >
              저장하기
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
