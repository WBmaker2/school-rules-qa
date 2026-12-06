import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  Cloud,
  Database,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  GitCompare,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  REGULATION_CATEGORIES,
  type RegulationCategory,
  type RegulationDocument,
  type RemoteFileSearchStoreInfo,
} from '../../types/rulesQa';
import { formatBytes, type QuotaStatus } from '../../services/quotaEstimator';

interface RegulationVaultPanelProps {
  documents: RegulationDocument[];
  remoteStores: RemoteFileSearchStoreInfo[];
  activeStoreName: string | null;
  hasApiKey: boolean;
  canManageVault?: boolean;
  isSyncingCloud: boolean;
  cloudSyncMessage: string | null;
  quotaStatus: QuotaStatus;
  uploadProgressText: string | null;
  uploadError: string | null;
  quotaWarning: string | null;
  onClearFeedback: () => void;
  onSyncCloudStore: (storeNameOverride?: string) => Promise<void>;
  onUploadFiles: (
    files: FileList | File[],
    category: RegulationCategory,
    schoolYear: number
  ) => Promise<void>;
  onToggleSelect: (docId: string) => void;
  onDeleteDocument: (docId: string) => Promise<void>;
  onLoadSamples: () => void;
  onOpenAuditModal?: () => void;
  onOpenDiffModal?: () => void;
  onCloseDrawer?: () => void;
}

export function RegulationVaultPanel({
  documents,
  remoteStores,
  activeStoreName,
  hasApiKey,
  canManageVault = true,
  isSyncingCloud,
  cloudSyncMessage,
  quotaStatus,
  uploadProgressText,
  uploadError,
  quotaWarning,
  onClearFeedback,
  onSyncCloudStore,
  onUploadFiles,
  onToggleSelect,
  onDeleteDocument,
  onLoadSamples,
  onOpenAuditModal,
  onOpenDiffModal,
  onCloseDrawer,
}: RegulationVaultPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedCategory, setSelectedCategory] = useState<RegulationCategory>('학업성적');
  const [schoolYear, setSchoolYear] = useState<number>(new Date().getFullYear());
  const [isDragging, setIsDragging] = useState(false);

  const selectedCount = documents.filter((d) => d.selected && d.status === 'ready').length;

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onUploadFiles(e.dataTransfer.files, selectedCategory, schoolYear);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await onUploadFiles(e.target.files, selectedCategory, schoolYear);
      e.target.value = '';
    }
  };

  const barColor =
    quotaStatus.level === 'exceeded'
      ? 'bg-rose-600'
      : quotaStatus.level === 'warning'
        ? 'bg-amber-500'
        : 'bg-blue-600';

  return (
    <section className="flex flex-col border-b border-slate-200 bg-white">
      {/* Header + Cloud Sync */}
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Database className="h-4 w-4 shrink-0 text-blue-700" />
          <h2 className="truncate text-xs font-bold tracking-tight text-slate-900">
            우리 학교 규정집 서고
          </h2>
          <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 tabular-nums">
            {selectedCount}/{documents.length}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onOpenDiffModal && (
            <button
              type="button"
              onClick={onOpenDiffModal}
              title="구버전 vs 신버전 규정집 자체 비교 (학년도 Diff)"
              className="inline-flex items-center gap-0.5 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-1 text-[10px] font-bold text-blue-800 transition hover:bg-blue-100"
            >
              <GitCompare className="h-3 w-3" />
              <span>비교</span>
            </button>
          )}
          {onOpenAuditModal && (
            <button
              type="button"
              onClick={onOpenAuditModal}
              title="선택된 규정집과 교육청 공지 전체 상충 조항 일괄 감사"
              className="inline-flex items-center gap-0.5 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-1 text-[10px] font-bold text-indigo-800 transition hover:bg-indigo-100"
            >
              <ClipboardCheck className="h-3 w-3" />
              <span>감사</span>
            </button>
          )}
          <button
            type="button"
            data-testid="cloud-sync-btn"
            disabled={isSyncingCloud}
            onClick={() => void onSyncCloudStore()}
            title={
              hasApiKey
                ? '다른 기기에서 업로드한 Gemini File Search Store 목록 동기화'
                : 'API 키 설정 후 클라우드 규정집 서고를 동기화할 수 있습니다'
            }
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncingCloud ? 'animate-spin text-blue-600' : ''}`} />
            <span>동기화</span>
          </button>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="자료 서고 패널 닫기"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Store Switcher (when multiple cloud stores exist) */}
      {remoteStores.length > 1 && (
        <div className="px-3.5 pb-2">
          <select
            aria-label="클라우드 규정집 Store 선택"
            value={activeStoreName ?? ''}
            onChange={(e) => void onSyncCloudStore(e.target.value)}
            className="w-full rounded-lg border border-blue-200 bg-blue-50/50 px-2 py-1 text-[11px] font-semibold text-blue-900 outline-none"
          >
            {remoteStores.map((store) => (
              <option key={store.name} value={store.name}>
                ☁️ {store.displayName} ({store.activeDocumentsCount}건)
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Category + Year + Upload Dropzone */}
      <div className="space-y-2 px-3.5 pb-3">
        <div className="flex items-center gap-1.5">
          <select
            aria-label="규정집 카테고리"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as RegulationCategory)}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700 outline-none focus:border-blue-500"
          >
            {REGULATION_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            aria-label="적용 학년도"
            value={schoolYear}
            onChange={(e) => setSchoolYear(Number(e.target.value))}
            className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700 outline-none focus:border-blue-500 tabular-nums"
          >
            {[2027, 2026, 2025, 2024].map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </select>
        </div>

        {!canManageVault ? (
          <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11px] font-medium text-indigo-900">
            <Lock className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
            <span>학교 공동 운영(일반 교사 읽기 전용) — 관리자 서고를 안전하게 보호 중입니다.</span>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border border-dashed p-2.5 text-center transition ${
              isDragging
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.hwpx,.docx,.xlsx,.txt,.md,.hwp"
              multiple
              onChange={handleFileChange}
              className="hidden"
              data-testid="regulation-file-input"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={Boolean(uploadProgressText)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 hover:text-blue-900 disabled:opacity-50"
            >
              {uploadProgressText ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>규정집 추가 (PDF·HWPX·DOCX·XLSX)</span>
            </button>
            <p className="mt-0.5 text-[10px] text-slate-500">
              드래그 앤 드롭 · 표 자동 변환 · 업로드 전 PII 자동 검사
            </p>
          </div>
        )}

        {/* Upload / Sync Feedback */}
        {uploadProgressText && (
          <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-800">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            <span className="truncate">{uploadProgressText}</span>
          </div>
        )}

        {cloudSyncMessage && !uploadError && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
            <span className="flex items-center gap-1.5 truncate">
              <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {cloudSyncMessage}
            </span>
            <button
              type="button"
              onClick={onClearFeedback}
              className="shrink-0 font-bold text-emerald-600 hover:text-emerald-900"
            >
              ×
            </button>
          </div>
        )}

        {uploadError && (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800">
            <span>{uploadError}</span>
            <button
              type="button"
              onClick={onClearFeedback}
              className="shrink-0 font-bold text-rose-600 hover:text-rose-900"
            >
              ×
            </button>
          </div>
        )}

        {quotaWarning && (
          <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>{quotaWarning}</span>
          </div>
        )}

        {/* Free 1GB Storage Gauge */}
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between text-[10px]">
            <span className="font-medium text-slate-600">
              무료 저장소 추정 ({formatBytes(quotaStatus.estimatedStoreBytes)} / 1 GB)
            </span>
            <span className="font-semibold text-slate-700 tabular-nums">
              {quotaStatus.usagePercent}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${barColor}`}
              style={{ width: `${Math.max(quotaStatus.rawTotalBytes > 0 ? 3 : 0, quotaStatus.usagePercent)}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
            <span>원본 {formatBytes(quotaStatus.rawTotalBytes)} (임베딩 포함 ×3 추정)</span>
            <span>파일당 최대 100MB</span>
          </div>
        </div>
      </div>

      {/* Document List */}
      <div className="workspace-scroll max-h-52 overflow-y-auto px-3.5 pb-3">
        {documents.length === 0 ? (
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center">
            <FolderPlus className="mx-auto mb-1.5 h-5 w-5 text-slate-400" />
            <p className="text-[11px] text-slate-500">
              등록된 학교 규정집이 없습니다.
            </p>
            <button
              type="button"
              onClick={onLoadSamples}
              data-testid="load-sample-vault-btn"
              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-50"
            >
              <Sparkles className="h-3 w-3" />
              샘플 규정집 불러오기
            </button>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className={`group flex items-start gap-2 rounded-xl border p-2 transition ${
                  doc.selected
                    ? 'border-blue-200 bg-blue-50/40'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={doc.selected}
                  disabled={doc.status !== 'ready'}
                  onChange={() => onToggleSelect(doc.id)}
                  aria-label={`${doc.displayName} 질문 대상 선택`}
                  className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {doc.originalFormat === 'hwpx' || doc.originalFormat === 'docx' ? (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                    ) : doc.originalFormat === 'xlsx' ? (
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                    )}
                    <span
                      className="truncate text-xs font-semibold text-slate-800"
                      title={doc.displayName}
                    >
                      {doc.displayName}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                      {doc.category}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium uppercase text-slate-500">
                      {doc.originalFormat}
                    </span>
                    {doc.syncedFromCloud && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-700">
                        <Cloud className="h-2.5 w-2.5" />
                        동기화됨
                      </span>
                    )}
                    <span className="text-slate-400 tabular-nums">
                      {formatBytes(doc.sizeBytes)}
                    </span>
                    {doc.status === 'indexing' && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-blue-700">
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        색인 중
                      </span>
                    )}
                    {doc.status === 'error' && (
                      <span className="font-semibold text-rose-600">오류</span>
                    )}
                  </div>

                  {doc.statsSummary && (
                    <p className="mt-1 truncate text-[10px] text-slate-500" title={doc.statsSummary}>
                      {doc.statsSummary}
                    </p>
                  )}
                  {doc.errorMessage && (
                    <p className="mt-0.5 text-[10px] text-rose-600">{doc.errorMessage}</p>
                  )}
                </div>

                {canManageVault && (
                  <button
                    type="button"
                    onClick={() => void onDeleteDocument(doc.id)}
                    aria-label={`${doc.displayName} 삭제`}
                    className="rounded p-1 text-slate-400 opacity-60 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
