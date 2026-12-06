import { FolderOpen, Plus, Search, Trash2, X } from 'lucide-react';
import type { QaSession, SessionCategory } from '../../types/rulesQa';

interface SessionSidebarBarProps {
  sessions: QaSession[];
  activeSessionId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: (title?: string, category?: SessionCategory) => void;
  onDeleteSession: (sessionId: string) => void;
}

export function SessionSidebarBar({
  sessions,
  activeSessionId,
  searchQuery,
  onSearchChange,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
}: SessionSidebarBarProps) {
  return (
    <div
      data-testid="session-bar"
      className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2"
    >
      {/* Session Tabs */}
      <div className="workspace-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        {sessions.map((session) => {
          const isActive = session.id === activeSessionId;
          const qaCount = session.messages.filter(
            (m) => m.role === 'assistant' && m.answer
          ).length;

          return (
            <div
              key={session.id}
              className={`group flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                isActive
                  ? 'border-blue-300 bg-blue-50 font-bold text-blue-900'
                  : 'border-slate-200 bg-slate-50/70 font-medium text-slate-600 hover:bg-slate-100'
              }`}
            >
              <button
                type="button"
                data-testid={`session-tab-${session.id}`}
                onClick={() => onSelectSession(session.id)}
                className="flex items-center gap-1.5"
              >
                <span className="max-w-[130px] truncate">{session.title}</span>
                {qaCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[9px] tabular-nums ${
                      isActive
                        ? 'bg-blue-200/80 text-blue-900'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {qaCount}
                  </span>
                )}
              </button>
              {sessions.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(session.id);
                  }}
                  aria-label={`${session.title} 세션 삭제`}
                  className="rounded p-0.5 text-slate-400 opacity-50 hover:bg-rose-100 hover:text-rose-600 group-hover:opacity-100"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          data-testid="new-session-btn"
          onClick={() => onCreateSession()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
        >
          <Plus className="h-3 w-3" />
          <span>새 세션</span>
        </button>
      </div>

      {/* Session Keyword Search */}
      <div className="relative w-44 shrink-0 sm:w-48">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="세션·조항 키워드 검색"
          data-testid="session-search-input"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1 pr-6 pl-7 text-[11px] text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="검색어 지우기"
            className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
