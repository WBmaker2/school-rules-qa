import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MapPin,
  Package,
  ShieldCheck,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  NoticeSource,
  PresetQuestionItem,
  SchoolOnboardingPack,
} from '../types/rulesQa';
import {
  buildSchoolOnboardingPack,
  GYEONGBUK_DEFAULT_PACK,
  parseOnboardingPackJson,
  serializeOnboardingPack,
} from '../services/onboardingPack';
import { triggerBlobDownload } from '../services/hwpx/hwpxExportBuilder';

interface OnboardingPackModalProps {
  open: boolean;
  schoolName: string;
  notices: NoticeSource[];
  presetQuestions: PresetQuestionItem[];
  onClose: () => void;
  onApplyPack: (pack: SchoolOnboardingPack) => void;
}

export function OnboardingPackModal({
  open,
  schoolName,
  notices,
  presetQuestions,
  onClose,
  onApplyPack,
}: OnboardingPackModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [packName, setPackName] = useState(`${schoolName} 업무 온보딩 팩`);
  const [regionName, setRegionName] = useState('경상북도교육청');
  const [includeFallbackTexts, setIncludeFallbackTexts] = useState(true);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setPackName(`${schoolName || '우리 학교'} 업무 온보딩 팩`);
      setFeedback(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, schoolName]);

  const handleExport = () => {
    const pack = buildSchoolOnboardingPack({
      packName,
      regionName,
      schoolName,
      notices,
      presetQuestions,
      includeFallbackTexts,
    });
    const { json, fileName } = serializeOnboardingPack(pack);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, fileName);
    setFeedback({
      ok: true,
      text: `온보딩 팩(${fileName})을 내보냈습니다. API 키는 보안상 제외되었습니다.`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const raw = await file.text();
      const pack = parseOnboardingPackJson(raw);
      onApplyPack(pack);
      setFeedback({
        ok: true,
        text: `"${pack.packName}" 불러오기 완료 (공지 ${pack.notices.length}건 · 질문 프리셋 ${pack.presetQuestions.length}건 적용)`,
      });
    } catch (error) {
      setFeedback({
        ok: false,
        text: error instanceof Error ? error.message : '온보딩 팩 JSON을 읽지 못했습니다.',
      });
    }
  };

  const handleApplyGyeongbuk = () => {
    onApplyPack({
      ...GYEONGBUK_DEFAULT_PACK,
      schoolName: schoolName && schoolName !== '우리 학교' ? schoolName : GYEONGBUK_DEFAULT_PACK.schoolName,
    });
    setFeedback({
      ok: true,
      text: '경상북도교육청 표준 공지 URL(3건)과 경북 현장 질문 프리셋(4건)이 적용되었습니다.',
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="onboarding-pack-modal-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Package className="h-4 w-4" />
          </div>
          <h1 id="onboarding-pack-modal-title" className="text-base font-bold text-slate-900">
            학교 업무 온보딩 팩 공유 (.json)
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="온보딩 팩 모달 닫기"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4 px-5 py-4">
        {/* Gyeongbuk Preset Quick Apply */}
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
                <MapPin className="h-3.5 w-3.5 text-teal-700" />
                <span>경상북도교육청 표준 온보딩 템플릿</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-teal-900">
                경상북도교육청(<code className="rounded bg-white/80 px-1">gbe.kr</code>) 공지·학업성적·늘봄학교
                주요 링크와 신규 교사 빈출 질문 4종을 한 번에 세팅합니다.
              </p>
            </div>
            <button
              type="button"
              data-testid="apply-gyeongbuk-pack-btn"
              onClick={handleApplyGyeongbuk}
              className="shrink-0 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-teal-800"
            >
              경북 팩 적용
            </button>
          </div>
        </div>

        {/* Export Current School Pack */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <div className="text-xs font-bold text-slate-900">
            1. 현재 학교 설정을 온보딩 팩(.json)으로 내보내기
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="pack-name-input" className="mb-1 block text-[11px] font-medium text-slate-600">
                팩 이름
              </label>
              <input
                id="pack-name-input"
                type="text"
                value={packName}
                onChange={(e) => setPackName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="pack-region-input" className="mb-1 block text-[11px] font-medium text-slate-600">
                관할 교육청
              </label>
              <input
                id="pack-region-input"
                type="text"
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={includeFallbackTexts}
              onChange={(e) => setIncludeFallbackTexts(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
            />
            <span>붙여넣기/첨부한 공지 본문 텍스트도 함께 포함</span>
          </label>

          <div className="flex items-center justify-between pt-1">
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              API 키는 보안상 절대 포함되지 않음
            </span>
            <button
              type="button"
              data-testid="export-onboarding-pack-btn"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
            >
              <Download className="h-3.5 w-3.5" />
              JSON 내보내기 ({notices.length}개 공지)
            </button>
          </div>
        </div>

        {/* Import Pack */}
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div>
            <div className="text-xs font-bold text-slate-900">
              2. 동료 교사가 공유한 온보딩 팩 불러오기
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              공유받은 <code className="rounded bg-slate-200/70 px-1">.json</code> 파일을 열면
              공지 URL과 빈출 질문 프리셋이 즉시 세팅됩니다.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
            data-testid="import-onboarding-pack-input"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Upload className="h-3.5 w-3.5" />
            JSON 열기
          </button>
        </div>

        {feedback && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
              feedback.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    </dialog>
  );
}
