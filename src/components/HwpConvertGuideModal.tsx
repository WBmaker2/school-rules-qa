import { useEffect, useRef } from 'react';
import { ExternalLink, FileWarning, X } from 'lucide-react';

interface HwpConvertGuideModalProps {
  open: boolean;
  fileName: string | null;
  onClose: () => void;
}

export function HwpConvertGuideModal({ open, fileName, onClose }: HwpConvertGuideModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="hwp-guide-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-amber-50/70 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <FileWarning className="h-4.5 w-4.5 text-amber-700" />
          <h1 id="hwp-guide-title" className="text-sm font-bold text-amber-950">
            구형 한글(.hwp) 파일 3초 변환 안내
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="변환 안내 닫기"
          className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3.5 px-5 py-4 text-xs leading-relaxed text-slate-700">
        {fileName && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-[11px] font-semibold text-amber-900">
            선택된 파일: {fileName}
          </div>
        )}
        <p>
          구형 바이너리 <code className="rounded bg-slate-100 px-1 font-semibold">.hwp</code> 파일은
          보안상 브라우저에서 직접 파싱하기 어렵습니다. 아래 방법 중 하나로 표준 개방형 포맷인{' '}
          <strong className="text-blue-800">.hwpx</strong> 또는{' '}
          <strong className="text-blue-800">.pdf</strong>로 저장해 올리면 표와 조항이 100% 정확하게
          인식됩니다.
        </p>

        <ol className="list-decimal space-y-2 pl-4 text-[11px]">
          <li>
            <strong>한컴 한글(PC)</strong>에서 파일 열기 →{' '}
            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-900">
              파일 &gt; 다른 이름으로 저장 &gt; 한글 표준 문서(*.hwpx)
            </span>
          </li>
          <li>
            <strong>한컴독스(웹 무료)</strong>에서 파일 열기 후{' '}
            <span className="font-semibold">HWPX 또는 PDF로 다운로드</span>
          </li>
          <li>
            <strong>DOCX / XLSX 지원</strong>: 워드(<code>.docx</code>)와 엑셀 단가표(
            <code>.xlsx</code>)는 변환 없이 바로 업로드할 수 있습니다.
          </li>
        </ol>

        <div className="flex items-center justify-between pt-2">
          <a
            href="https://www.hancomdocs.com/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
          >
            한컴독스 열기
            <ExternalLink className="h-3 w-3" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#1E3A8A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
          >
            확인했습니다
          </button>
        </div>
      </div>
    </dialog>
  );
}
