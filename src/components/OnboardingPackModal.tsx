import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  ListChecks,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  NoticeSource,
  PresetQuestionItem,
  SchoolOnboardingPack,
  WorkspaceBackupPayload,
} from '../types/rulesQa';
import {
  buildSchoolOnboardingPack,
  getRegionalPackById,
  parseOnboardingPackJson,
  REGIONAL_ONBOARDING_PACKS,
  serializeOnboardingPack,
} from '../services/onboardingPack';
import { triggerBlobDownload } from '../services/hwpx/hwpxExportBuilder';
import {
  DEFAULT_PRESET_QUESTIONS,
  parseWorkspaceBackupJson,
  serializeWorkspaceBackup,
} from '../services/storageManager';

interface OnboardingPackModalProps {
  open: boolean;
  schoolName: string;
  notices: NoticeSource[];
  presetQuestions: PresetQuestionItem[];
  onClose: () => void;
  onApplyPack: (pack: SchoolOnboardingPack) => void;
  onUpdatePresets: (nextPresets: PresetQuestionItem[]) => void;
  onBuildWorkspaceBackup: () => WorkspaceBackupPayload;
  onRestoreWorkspaceBackup: (payload: WorkspaceBackupPayload) => void;
}

type ModalTab = 'regional' | 'presets' | 'backup';

export function OnboardingPackModal({
  open,
  schoolName,
  notices,
  presetQuestions,
  onClose,
  onApplyPack,
  onUpdatePresets,
  onBuildWorkspaceBackup,
  onRestoreWorkspaceBackup,
}: OnboardingPackModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const packFileInputRef = useRef<HTMLInputElement>(null);
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<ModalTab>('regional');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('gyeongbuk');
  const [packName, setPackName] = useState(`${schoolName} 업무 온보딩 팩`);
  const [regionName, setRegionName] = useState('경상북도교육청');
  const [includeFallbackTexts, setIncludeFallbackTexts] = useState(true);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Preset editor state
  const [newPresetCategory, setNewPresetCategory] = useState('학업성적');
  const [newPresetText, setNewPresetText] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setActiveTab('regional');
      setPackName(`${schoolName || '우리 학교'} 업무 온보딩 팩`);
      setFeedback(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, schoolName]);

  const selectedTemplate = getRegionalPackById(selectedRegionId);

  const handleApplyRegionalPack = () => {
    const tpl = selectedTemplate;
    onApplyPack({
      ...tpl.pack,
      schoolName:
        schoolName && schoolName !== '우리 학교' ? schoolName : tpl.pack.schoolName,
    });
    setRegionName(tpl.regionLabel);
    setFeedback({
      ok: true,
      text: `${tpl.regionLabel} 표준 공지(${tpl.pack.notices.length}건)와 질문 프리셋(${tpl.pack.presetQuestions.length}건)이 적용되었습니다.`,
    });
  };

  // Preset editor handlers
  const handleAddPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newPresetText.trim();
    if (!text) return;
    const category = newPresetCategory.trim() || '기타';
    onUpdatePresets([...presetQuestions, { category, text }]);
    setNewPresetText('');
    setFeedback({ ok: true, text: '새 빈출 질문 프리셋을 추가했습니다.' });
  };

  const handleEditPreset = (idx: number, patch: Partial<PresetQuestionItem>) => {
    const next = presetQuestions.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onUpdatePresets(next);
  };

  const handleMovePreset = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= presetQuestions.length) return;
    const copy = [...presetQuestions];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    onUpdatePresets(copy);
  };

  const handleDeletePreset = (idx: number) => {
    if (presetQuestions.length <= 1) {
      setFeedback({ ok: false, text: '최소 1개 이상의 질문 프리셋이 필요합니다.' });
      return;
    }
    onUpdatePresets(presetQuestions.filter((_, i) => i !== idx));
  };

  const handleResetPresets = () => {
    onUpdatePresets(DEFAULT_PRESET_QUESTIONS);
    setFeedback({ ok: true, text: '질문 프리셋을 기본 4종으로 초기화했습니다.' });
  };

  // Pack export / import
  const handleExportPack = () => {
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

  const handleImportPackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  // Full Workspace Backup / Restore
  const handleExportWorkspaceBackup = () => {
    const payload = onBuildWorkspaceBackup();
    const { json, fileName } = serializeWorkspaceBackup(payload);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, fileName);
    setFeedback({
      ok: true,
      text: `전체 워크스페이스 백업(${fileName})을 저장했습니다. (세션 ${payload.sessions.length}개 · 공지 ${payload.notices.length}건 · API 키 제외)`,
    });
  };

  const handleImportWorkspaceBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const raw = await file.text();
      const payload = parseWorkspaceBackupJson(raw);
      onRestoreWorkspaceBackup(payload);
      setFeedback({
        ok: true,
        text: `워크스페이스 복원 완료 (세션 ${payload.sessions.length}개 · 공지 ${payload.notices.length}건 · 감사 이력 ${payload.auditReports.length}건). 기존 API 키는 안전하게 유지됩니다.`,
      });
    } catch (error) {
      setFeedback({
        ok: false,
        text: error instanceof Error ? error.message : '백업 JSON 복원에 실패했습니다.',
      });
    }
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
      className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Package className="h-4 w-4" />
          </div>
          <div>
            <h1 id="onboarding-pack-modal-title" className="text-base font-bold text-slate-900">
              교육청 온보딩 팩 · 질문 프리셋 · 전체 백업
            </h1>
            <p className="text-[11px] text-slate-500">
              전국 시도교육청 표준 세팅, 학교 맞춤 빈출 질문 편집 및 PC 이전용 전체 백업을 관리합니다.
            </p>
          </div>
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

      {/* Tabs */}
      <div className="flex border-b border-slate-100 bg-slate-50/70 px-5 pt-2">
        {[
          { id: 'regional' as const, label: `전국 시도교육청 팩 (${REGIONAL_ONBOARDING_PACKS.length}종)`, icon: MapPin },
          { id: 'presets' as const, label: `질문 프리셋 편집 (${presetQuestions.length})`, icon: ListChecks },
          { id: 'backup' as const, label: '팩 공유 · 전체 백업', icon: Archive },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`onboarding-tab-${tab.id}`}
              onClick={() => {
                setActiveTab(tab.id);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'border-teal-700 text-teal-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="workspace-scroll max-h-[65dvh] space-y-4 overflow-y-auto px-5 py-4">
        {/* TAB 1: Regional Education Office Packs (All 17 + National) */}
        {activeTab === 'regional' && (
          <div className="space-y-3.5">
            <div className="workspace-scroll grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {REGIONAL_ONBOARDING_PACKS.map((tpl) => {
                const isSelected = tpl.regionId === selectedRegionId;
                return (
                  <button
                    key={tpl.regionId}
                    type="button"
                    data-testid={`region-pack-option-${tpl.regionId}`}
                    onClick={() => setSelectedRegionId(tpl.regionId)}
                    className={`rounded-xl border p-2 text-left transition ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50/80 ring-2 ring-teal-100'
                        : 'border-slate-200 bg-white hover:border-teal-300'
                    }`}
                  >
                    <div className="truncate text-[11px] font-bold text-slate-900">
                      {tpl.regionLabel}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] font-medium text-teal-700">
                      {tpl.domainHint}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Region Preview */}
            <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
                    <MapPin className="h-3.5 w-3.5 text-teal-700" />
                    <span>{selectedTemplate.pack.packName}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-teal-900">
                    {selectedTemplate.description}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="apply-regional-pack-btn"
                  onClick={handleApplyRegionalPack}
                  className="shrink-0 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-teal-800"
                >
                  {selectedTemplate.regionLabel} 팩 적용
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-teal-200/70 bg-white/90 p-2.5 text-[11px]">
                  <div className="font-bold text-slate-700">
                    포함 공지 URL ({selectedTemplate.pack.notices.length}건)
                  </div>
                  <ul className="mt-1.5 space-y-1 text-slate-600">
                    {selectedTemplate.pack.notices.map((n, i) => (
                      <li key={i} className="truncate">
                        • {n.label}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-teal-200/70 bg-white/90 p-2.5 text-[11px]">
                  <div className="font-bold text-slate-700">
                    현장 빈출 질문 프리셋 ({selectedTemplate.pack.presetQuestions.length}건)
                  </div>
                  <ul className="mt-1.5 space-y-1 text-slate-600">
                    {selectedTemplate.pack.presetQuestions.map((p, i) => (
                      <li key={i} className="truncate">
                        • [{p.category}] {p.text}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Custom Preset Question Editor */}
        {activeTab === 'presets' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-600">
                중앙 화면에 표시되는 <strong>우리 학교 빈출 질문 칩</strong>을 자유롭게 추가·수정합니다.
              </p>
              <button
                type="button"
                onClick={handleResetPresets}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3 w-3" />
                기본 4종 복원
              </button>
            </div>

            <ul className="space-y-2">
              {presetQuestions.map((item, idx) => (
                <li
                  key={idx}
                  data-testid={`preset-editor-item-${idx}`}
                  className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 sm:flex-row sm:items-center"
                >
                  <input
                    type="text"
                    aria-label={`${idx + 1}번째 프리셋 카테고리`}
                    value={item.category}
                    onChange={(e) => handleEditPreset(idx, { category: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 outline-none focus:border-blue-500 sm:w-28"
                  />
                  <input
                    type="text"
                    aria-label={`${idx + 1}번째 프리셋 질문 내용`}
                    value={item.text}
                    onChange={(e) => handleEditPreset(idx, { text: e.target.value })}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-blue-500"
                  />
                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMovePreset(idx, -1)}
                      aria-label="위로 이동"
                      className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === presetQuestions.length - 1}
                      onClick={() => handleMovePreset(idx, 1)}
                      aria-label="아래로 이동"
                      className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(idx)}
                      aria-label="프리셋 삭제"
                      className="rounded border border-slate-200 bg-white p-1 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <form
              onSubmit={handleAddPreset}
              className="rounded-xl border border-blue-200 bg-blue-50/40 p-3"
            >
              <div className="mb-2 text-[11px] font-bold text-blue-900">새 질문 프리셋 추가</div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newPresetCategory}
                  onChange={(e) => setNewPresetCategory(e.target.value)}
                  placeholder="카테고리 (예: 출결)"
                  data-testid="new-preset-category-input"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-600 sm:w-32"
                />
                <input
                  type="text"
                  value={newPresetText}
                  onChange={(e) => setNewPresetText(e.target.value)}
                  placeholder="예: 교외체험학습 신청서 제출 기한과 인정 일수는?"
                  data-testid="new-preset-text-input"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={!newPresetText.trim()}
                  data-testid="add-preset-btn"
                  className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 disabled:bg-slate-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  추가
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: Onboarding Pack Share & Full Workspace Backup/Restore */}
        {activeTab === 'backup' && (
          <div className="space-y-4">
            {/* Onboarding Pack Export/Import */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
              <div className="text-xs font-bold text-slate-900">
                1. 동료 교사 공유용 온보딩 팩 (.json) — 공지 URL + 질문 프리셋
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pack-name-input"
                    className="mb-1 block text-[11px] font-medium text-slate-600"
                  >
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
                  <label
                    htmlFor="pack-region-input"
                    className="mb-1 block text-[11px] font-medium text-slate-600"
                  >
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  API 키는 보안상 절대 포함되지 않음
                </span>
                <div className="flex items-center gap-2">
                  <input
                    ref={packFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportPackFile}
                    className="hidden"
                    data-testid="import-onboarding-pack-input"
                  />
                  <button
                    type="button"
                    onClick={() => packFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    팩 열기
                  </button>
                  <button
                    type="button"
                    data-testid="export-onboarding-pack-btn"
                    onClick={handleExportPack}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
                  >
                    <Download className="h-3.5 w-3.5" />
                    팩 내보내기 ({notices.length}건)
                  </button>
                </div>
              </div>
            </div>

            {/* Full Workspace Backup / Restore */}
            <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                <Archive className="h-4 w-4 text-indigo-700" />
                <span>2. 학년도 교체 · PC 이전용 전체 워크스페이스 백업 / 복원 (.json)</span>
              </div>
              <p className="text-[11px] leading-relaxed text-indigo-900/90">
                다중 상담 세션 기록, 등록된 공지 목록, 규정집 메타 목록, 일괄 감사 이력 및 설정을 한 번에
                백업하거나 복원합니다. (<strong>API 키 및 로컬 대용량 PDF 캐시는 제외</strong>되며,
                복원 시 현재 브라우저의 API 키는 유지됩니다.)
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportWorkspaceBackup}
                  className="hidden"
                  data-testid="import-workspace-backup-input"
                />
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  백업 파일 복원
                </button>
                <button
                  type="button"
                  data-testid="export-workspace-backup-btn"
                  onClick={handleExportWorkspaceBackup}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  전체 워크스페이스 백업 저장
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Feedback Banner */}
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
