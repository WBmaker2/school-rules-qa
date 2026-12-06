# 📚 우리 학교 규정집 + 교육청 공지 링크 기반 업무 Q&A 도우미 — 웹앱 구현 계획서

> [!NOTE]
> **프로젝트 개요**: Google AI Studio 무료 API 키(BYOK: Bring Your Own Key)와 **`gemini-3.5-flash-lite`** 모델의 **File Search Store(영구 RAG) + URL Context + 1M 컨텍스트 + Implicit Caching**을 결합하여, 수십~수백 쪽짜리 학교 규정집(PDF·`.hwpx`)과 교육청 최신 공지 웹페이지 URL을 자동 교차 검증하고 **"몇 조 몇 항 / 어느 공지"**인지 원문 출처와 함께 답변하며, 결과를 **업무 인수인계·협의록용 `.hwpx` 문서**로 즉시 내보낼 수 있는 **Vite + React + TypeScript 기반 교사 업무 지원 웹앱**입니다.

---

## 1. 기획 목표 및 현장 업무 해결 가치

* **대상 사용자**: 신규·저경력 교사, 전입 교사, 교무·연구·생활·행정 업무 담당자
* **해결하는 현장 Pain Point**:
  1. **수백 쪽 규정집 탐색 피로**: 학업성적관리규정, 교직원 복무 매뉴얼, 학생생활규정, 방과후·돌봄 운영 규정 PDF를 매번 `Ctrl+F`로 뒤지거나 선배 교사에게 반복 질문해야 하는 부담.
  2. **학교 규정 vs 교육청 최신 공지 간 시차(충돌)**: 학교 규정집은 연초 기준인데 학기 중 교육청 최신 지침(예: 출결 인정 기준 변경, 복무 처리 지침 개정, 평가 유의사항 공지)이 내려왔을 때 두 문서를 교차 대조하지 못해 발생하는 행정 실수.
  3. **공지·규정 포맷 파편화(PDF + HWPX + 웹 링크)**: 학교 규정이나 교육청 공지 첨부파일이 `.hwpx`인 경우가 많아 일반 PDF 전용 AI 도구에서 바로 쓰지 못하는 불편함.
  4. **상담·결재 근거 문서화**: 확인한 규정 조항과 교육청 공지 대조 결과를 업무 인수인계서, 부서 협의록, 교감·교장 결재 참고 자료(`.hwpx`)로 다시 정리해야 하는 이중 작업.

---

## 2. 시스템 아키텍처 및 기술 스택 (Vite + React + TypeScript)

별도 백엔드 서버 없이 GitHub Pages 등 정적 호스팅에 무료 배포하며, 각 교사가 본인 Google AI Studio 무료 API 키를 브라우저 `localStorage`에만 저장해 Gemini Interactions API 및 File Search Stores API를 직접 호출하는 **Zero-Server BYOK SPA**로 설계합니다.

```mermaid
flowchart TD
    subgraph Client["🖥️ Vite + React + TypeScript SPA (BYOK 정적 웹 앱)"]
        Vault["🗂️ 우리 학교 규정집 서고 UI<br/>PDF · HWPX 업로드 · 카테고리 태그 · 1GB 용량 게이지"]
        HwpxIn["🧩 클라이언트 HWPX 텍스트 추출기<br/>(JSZip + section*.xml 문단·표 파싱)"]
        NoticeUI["🔗 교육청 공지 입력 & 폴백 UI<br/>공개 URL(최대 20개) · 접근 실패 시 본문/PDF/HWPX 첨부"]
        PII["🛡️ 개인정보 필터 (PiiSanitizer)<br/>학생·교직원 실명/주민번호/연락처 전송 전 차단"]
        Chat["💬 3-Pane 업무 Q&A 워크스페이스<br/>질문 프리셋 · 충돌 판정 배지 · 인라인 각주 · 원문 출처 패널"]
        HwpxOut["📦 업무 근거서 내보내기 엔진<br/>HWPX(JSZip + OWPML) · A4 인쇄/PDF · 마크다운 복사"]
    end

    subgraph Gemini["⚡ Gemini 3.5 Flash-Lite 하이브리드 RAG & 교차 검증 파이프라인"]
        Store[("🗄️ Gemini File Search Store<br/>영구 벡터 색인 (무료 1GB, 48h 만료 없음)<br/>gemini-embedding-2 멀티모달 임베딩")]
        BrA["Branch A: 학교 규정 검색<br/>tools: file_search + JSON Schema<br/>thinking_level: minimal"]
        BrB["Branch B: 교육청 공지 분석<br/>tools: url_context (+ google_search 선택)<br/>thinking_level: minimal"]
        Merge["Merge Step: 조항 vs 공지 교차 검증<br/>response_format: JSON Schema<br/>thinking_level: medium / high<br/>previous_interaction_id (Implicit Caching)"]
    end

    Vault -->|"PDF 원본"| Store
    Vault -->|"HWPX 파일"| HwpxIn -->|"구조화 텍스트(.txt)"| Store
    NoticeUI --> PII
    Chat --> PII
    PII -->|"규정 단독: Branch A 직행"| BrA
    PII -->|"교차 검증: Promise.all 병렬 실행"| BrA
    PII -->|"교차 검증: Promise.all 병렬 실행"| BrB
    Store <--> BrA
    BrA -->|"조항 근거 + file_citation"| Merge
    BrB -->|"최신 지침 + url_citation"| Merge
    Merge --> Chat --> HwpxOut
```

### 핵심 기술 스택

| 영역 | 기술 / 라이브러리 | 선정 이유 |
| :--- | :--- | :--- |
| **프레임워크 / 빌드** | **Vite 6 + React 19 + TypeScript** | 빠른 개발 환경, 엄격한 스키마 타입 안전성, GitHub Pages 정적 배포(`base` 경로 대응) |
| **스타일링** | **Tailwind CSS v4** + `lucide-react` + Pretendard 폰트 | 3-Pane 업무 화면, 충돌 경고 배지, `@media print` A4 인쇄 레이아웃 구현 |
| **Gemini API 연동** | **`@google/genai` (최신 Interactions API & File Search API)** | `gemini-3.5-flash-lite`, `file_search`, `url_context`, `previous_interaction_id`, `thinking_level` 정식 지원 |
| **스키마 검증** | **Zod** | 근거 조항·충돌 판정 JSON 응답 런타임 검증 및 환각 방지 필드 강제 |
| **양방향 `.hwpx` 엔진** | **`jszip`** + 커스텀 **OWPML(KS X 6101) 파서 & 빌더** | ① `.hwpx` 규정집·공지 첨부파일 텍스트 추출(입력), ② Q&A 근거서·인수인계서 `.hwpx` 생성(출력) |
| **PDF 보조 미리보기** | **`pdfjs-dist`** (선택적 로컬 미리보기) | 업로드된 로컬 PDF의 해당 페이지·조항을 브라우저 우측 출처 패널에서 즉시 대조 |
| **테스트** | **Vitest** + **Playwright** | HWPX 파서/빌더·PII 필터·Citation 파서·용량 추정기 단위 테스트 및 브라우저 E2E 검증 |

---

## 3. `gemini-3.5-flash-lite` 하이브리드 RAG & 교차 검증 파이프라인

> [!IMPORTANT]
> **공식 Gemini API 제약 및 최신 규격 반영 사항**
> 1. **`file_search`와 `url_context` 단일 호출 결합 불가**: 공식 문서상 `file_search` 도구는 `url_context`나 `google_search`와 같은 요청의 `tools[]` 배열에 함께 넣을 수 없습니다. 따라서 본 설계는 **질문 유형별 분기 + 교차 검증 시 2-Branch 병렬 실행 후 Merge** 구조를 채택합니다.
> 2. **Interactions API의 Context Caching 방식**: 최신 Interactions API는 레거시 Explicit Caching(`cached_content` 수동 생성) 대신 **서버 측 Implicit Caching**을 자동 지원합니다(4,096토큰 이상 공통 프리픽스 및 `previous_interaction_id` 상태 유지 대화에서 캐시 적중 시 입력 토큰 대폭 절감). 장기 문서 저장은 **File Search Store**(48시간 후 만료되는 Files API와 달리 영구 유지), 멀티턴 후속 질문 최적화는 **`previous_interaction_id` 기반 Implicit Caching**으로 역할을 명확히 분리합니다.
> 3. **구형 샘플링 파라미터 제거**: `gemini-3.5-flash-lite`에서는 `temperature`, `top_p`, `top_k`를 제거하고 `generation_config.thinking_level`만 단계별로 조절합니다.

### 3.1. 질문 모드별 3가지 실행 경로

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as 교사
    participant App as React 앱 (Orchestrator)
    participant Store as File Search Store<br/>(Branch A: file_search)
    participant Url as URL Context<br/>(Branch B: url_context)
    participant Merge as 교차 검증 엔진<br/>(Merge + Implicit Caching)

    Teacher->>App: 업무 질문 입력 + [규정집 선택] + [교육청 URL 첨부]
    App->>App: PII 개인정보 필터 검사 (실명/연락처 차단)

    alt 모드 1: 학교 규정집 단독 질문 (URL 없음)
        App->>Store: file_search 단일 호출 (previous_interaction_id 유지, thinking: minimal/medium)
        Store-->>App: 답변 + file_citation (file_name, source, media_id)
    else 모드 2: 교육청 공지 URL 단독 질문 (규정집 미선택)
        App->>Url: url_context 단일 호출 (previous_interaction_id 유지, thinking: minimal/medium)
        Url-->>App: 답변 + url_citation + url_context_result 상태
    else 모드 3: 규정집 + 교육청 공지 교차 검증 (핵심 모드)
        par 병렬 근거 수집 (429 발생 시 순차 폴백)
            App->>Store: Branch A: 관련 학교 규정 조항·원문 추출 JSON (thinking: minimal)
            App->>Url: Branch B: 공지 URL 본문 핵심 지침·시행일 추출 (thinking: minimal)
        end
        Store-->>App: 학교 규정 조항 목록 + file_citation
        Url-->>App: 교육청 공지 요지 + url_citation + url_context_result
        App->>App: url_context_result 실패 여부 확인 (실패 시 폴백 배너 안내)
        App->>Merge: Branch A + Branch B 교차 대조 및 충돌 판정 JSON (thinking: medium/high)
        Merge-->>App: 통합 답변 + 충돌 판정(verdict) + 원문 인용 + 실무 체크리스트
    end

    App-->>Teacher: 3-Pane 답변·충돌 배지·원문 출처 패널 렌더링 (+ .hwpx 내보내기 활성화)
```

### 3.2. 단계별 API 호출 규격 (Interactions API & File Search API)

#### ① 학교 규정집 영구 색인 (File Search Store 생성 및 업로드)
* 무료 티어 기준 **프로젝트당 1 GB**(원본 + 임베딩 합산으로 원본의 약 3배 계산 → 실사용 권장 약 300 MB), **문서당 최대 100 MB**, 저장 및 질의 시 임베딩 비용 무료.
* `models/gemini-embedding-2`를 지정해 텍스트뿐 아니라 **PDF 내 스캔된 업무 절차도·평가 배점표 이미지 청크**까지 멀티모달 색인 및 `media_id` 인용을 지원합니다.

```typescript
// 1) 학교별 영구 규정집 Store 생성 (최초 1회, store.name을 localStorage에 저장)
const store = await ai.fileSearchStores.create({
  config: {
    displayName: `${schoolName}-regulations-store`,
    embeddingModel: "models/gemini-embedding-2",
  },
});

// 2) 규정집 PDF (또는 HWPX에서 추출한 구조화 .txt) 업로드 + 커스텀 메타데이터 부여
let operation = await ai.fileSearchStores.uploadToFileSearchStore({
  file: pdfOrExtractedTxtBlob,
  fileSearchStoreName: store.name,
  config: {
    displayName: "2026_학업성적관리규정.pdf",
    customMetadata: [
      { key: "category", stringValue: "학업성적관리" },
      { key: "schoolYear", numericValue: 2026 },
      { key: "sourceType", stringValue: "school_regulation" },
    ],
  },
});

// 3) 비동기 색인 완료 폴링
while (!operation.done) {
  await new Promise((r) => setTimeout(r, 3000));
  operation = await ai.operations.get({ operation });
}
```

#### ② Branch A — 학교 규정집 근거 추출 (`file_search` + Structured Output)
```typescript
const branchAResponse = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: `질문: "${userQuestion}"
업로드된 우리 학교 규정집에서 이 질문과 직접 관련된 조항(제○조 제○항)과 원문 문구를 빠짐없이 추출해줘.
규정집에 없는 내용은 절대 추측하거나 창작하지 말고 found: false로 표시해줘.`,
  tools: [
    {
      type: "file_search",
      file_search_store_names: [storeName],
    },
  ],
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: schoolRuleExtractJsonSchema,
  },
  generation_config: { thinking_level: "minimal" },
});
```

#### ③ Branch B — 교육청 공지 URL 분석 (`url_context` + 상태 검사)
* 요청당 최대 20개 URL, 단일 URL 최대 34 MB, HTML 및 직접 PDF 링크(`application/pdf`) 지원.
```typescript
const branchBResponse = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: `다음 교육청/학교 공지 URL의 내용을 읽고 질문 "${userQuestion}"과 관련된 최신 지침, 시행일, 예외 조건, 담당자 유의사항을 원문 근거와 함께 정리해줘.
대상 URL 목록:
${noticeUrls.map((u, i) => `${i + 1}. ${u}`).join("\n")}`,
  tools: enableWebSearchFallback
    ? [{ type: "url_context" }, { type: "google_search" }]
    : [{ type: "url_context" }],
  generation_config: { thinking_level: "minimal" },
});
```

#### ④ Merge Step — 조항 vs 공지 교차 검증 및 멀티턴 대화 (`previous_interaction_id`)
```typescript
const mergeResponse = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  previous_interaction_id: currentSessionLastInteractionId, // 서버 측 Implicit Caching 활용
  input: buildCrossCheckPrompt({
    userQuestion,
    schoolRuleData: branchAJson,
    schoolCitations: branchACitations,
    officeNoticeText: branchBText,
    officeCitations: branchBCitations,
    fallbackAttachmentsText, // URL 접근 실패 시 사용자가 붙여넣은 공지 본문/HWPX 추출 텍스트
  }),
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: crossCheckAnswerJsonSchema,
  },
  generation_config: {
    thinking_level: deepVerifyMode ? "high" : "medium",
  },
});
```

### 3.3. 출처(`file_citation`, `url_citation`, `media_id`) 추출 규칙

* **규정집 출처(`file_citation`)**: `step.content[].annotations`에서 `type === "file_citation"`을 추출해 `file_name`, `source` 및 멀티모달 표/도식 청크의 `media_id`를 보존합니다. `media_id`가 있으면 우측 출처 패널에서 `ai.fileSearchStores.downloadMedia(media_id)`로 참조된 원문 이미지(예: 인정점 산출표)를 바로 미리보기로 표시합니다.
* **공지 출처(`url_citation`)**: `type === "url_citation"`에서 `title`, `url`, `start_index`, `end_index`를 추출해 본문 인라인 각주(`[공지 1]`)와 원문 새 탭 링크를 연결합니다.
* **URL 상태 검증(`url_context_result`)**: 응답의 `url_context_result` 단계에서 특정 URL의 상태가 실패(`unsafe`, 접근 불가, 401/403 로그인 벽 등)로 반환되면 UI에 즉시 경고 배지를 띄우고 **"공지 본문 붙여넣기 / PDF·HWPX 파일 첨부 폴백"** 입력창을 엽니다.

---

## 4. 양방향 `.hwpx` (KS X 6101 / OWPML) 처리 엔진 설계

한국 학교 현장의 표준 문서 포맷인 `.hwpx`를 **입력(규정집·공지 읽기)**과 **출력(업무 근거서·인수인계서 생성)** 양쪽 모두에서 백엔드 없이 브라우저(`JSZip`)로 처리합니다.

### 4.1. 입력 엔진: 클라이언트 `.hwpx` 규정집·공지 텍스트 추출기 (`hwpxTextExtractor.ts`)

교육청 공지 첨부파일이나 학교 자체 규정집이 PDF가 아닌 `.hwpx`일 때, 브라우저에서 즉시 텍스트와 표 구조를 추출하여 File Search Store에 업로드(`.txt`)하거나 공지 폴백 컨텍스트로 주입합니다.

1. **ZIP 해제 및 섹션 탐색**: `JSZip.loadAsync(file)`로 아카이브를 열고 `Contents/section0.xml`, `section1.xml`, ... 을 번호순 정렬합니다.
2. **OWPML DOM 파싱**: 브라우저 내장 `DOMParser().parseFromString(xml, "application/xml")`을 사용해 네임스페이스(`hp:p`, `hp:t`, `hp:tbl`, `hp:tr`, `hp:tc`)를 순회합니다.
3. **조항·표 구조 보존 직렬화**:
   * 일반 문단(`<hp:p>`)은 줄바꿈을 유지하며 `제○장`, `제○조`, `① ② ③` 조항 헤더를 원형 그대로 보존합니다.
   * 표(`<hp:tbl>`)는 행·열 구조를 **마크다운 파이프 표(`| 항목 | 기준 | 비고 |`)**로 직렬화하여 LLM이 표 안의 숫자·인정점·일수를 행/열 혼동 없이 정확히 읽도록 변환합니다.
4. **메타데이터 헤더 삽입**: 추출된 텍스트 상단에 `[문서명: ... / 추출일: ... / 원본포맷: HWPX]` 메타 헤더를 부착해 `file_citation` 가독성을 높입니다.

### 4.2. 출력 엔진: 업무 근거서·인수인계서 `.hwpx` 빌더 (`hwpxExportBuilder.ts`)

Q&A 대화에서 교차 검증된 답변과 출처를 **결재 참고 자료·부서 협의록·신규 교사 업무 인수인계서**로 즉시 활용할 수 있도록 표준 `.hwpx` 파일을 생성합니다.

```text
업무규정_교차검증_근거서_결시자인정점.hwpx (ZIP 아카이브)
├── mimetype                     # ⚠️ 첫 번째 엔트리, 무압축(STORE), 내용: application/hwp+zip
├── version.xml                  # OWPML 1.2 메타데이터
├── settings.xml                 # 기본 문서 보기 설정
├── META-INF/
│   ├── container.xml            # Contents/content.hpf 진입점 선언
│   └── manifest.xml             # 패키지 파일 목록
├── Contents/
│   ├── content.hpf              # OPF 매니페스트 & spine
│   ├── header.xml               # 공문 글꼴(함초롬바탕/맑은 고딕), 글자모양(charPr), 개조식(paraPr), 표 테두리(borderFill)
│   └── section0.xml             # 질문 개요 · 교차검증 판정표 · 규정 vs 공지 대조표 · 실무 체크리스트 · 출처 목록
└── Preview/
    └── PrvText.txt              # 한글 탐색기 미리보기용 요약 텍스트
```

#### `.hwpx` 출력 문서 구성 옵션 (3종 선택)
1. **`[📄 단일 Q&A 근거 확인서 .hwpx]`**: 특정 질문 1건에 대해 ① 질의 내용 및 검토 일시, ② **교차 검증 판정 요약(일치/충돌/주의)**, ③ **우리 학교 규정 근거 표(`문서명 | 조항 | 원문 발췌`)**, ④ **교육청 최신 공지 근거 표(`공지명 | URL | 핵심 지침`)**, ⑤ **담당자 실무 처리 체크리스트**를 A4 1~2쪽 공문 서식으로 출력.
2. **`[📚 세션 전체 업무 인수인계 FAQ집 .hwpx]`**: 현재 대화 세션에서 주고받은 여러 질문·답변을 목차와 함께 페이지 나누기(`<hp:p pageBreak="1">`)로 묶어 신규 교사 인수인계 매뉴얼로 출력.
3. **한컴 한글 호환성 보장 규칙**:
   * `mimetype` 무압축(`STORE`) 최우선 배치, 나머지 XML `DEFLATE` 압축.
   * 모든 표(`<hp:tbl>`) 열 너비 합계를 A4 본문 폭(`48190` HWPUNIT, 좌우 여백 `5669`)과 일치시켜 열 깨짐 방지.
   * 모든 사용자 텍스트·URL의 `&`, `<`, `>`, `"`, `'` XML 엔티티 이스케이프 및 `\n` 문단 분리(`xmlEscape.ts`).

---

## 5. 핵심 데이터 모델 및 환각 방지(Citation-First) 스키마

행정·복무·성적 규정은 잘못된 조항을 지어내는(Hallucination) 순간 현장 사고로 이어지므로, Zod + JSON Schema로 **근거 강제 구조**를 적용합니다.

### 5.1. 교차 검증 응답 스키마 (`CrossCheckAnswer`)

| 필드명 | 타입 / 허용값 | 역할 및 환각 방지 장치 |
| :--- | :--- | :--- |
| `verdict` | `"MATCH"` \| `"NOTICE_SUPERSEDES"` \| `"CONFLICT_REVIEW_NEEDED"` \| `"INSUFFICIENT_DATA"` | **교차 검증 판정 배지** (일치 / 교육청 최신 공지 우선 적용 주의 / 학교 규정 개정 검토 필요 / 자료 미확인) |
| `confidenceLevel` | `"HIGH_GROUNDED"` \| `"PARTIAL"` \| `"UNVERIFIED"` | 원문 근거 충족도 표시 (`UNVERIFIED`일 경우 "규정집·공지에서 근거를 찾을 수 없음" 명시) |
| `summaryAnswer` | `string` | 신규 교사도 즉시 이해할 수 있는 핵심 결론 (3~5줄 요약 + 인라인 각주 `[규정1]`, `[공지1]`) |
| `schoolRuleRefs[]` | `{ docName, articleRef, exactQuote, interpretation }[]` | **우리 학교 규정 근거 목록** (`제12조 제2항`, 원문 그대로 발췌 `exactQuote` 필수) |
| `officeNoticeRefs[]` | `{ noticeTitle, url, effectiveDate?, exactQuote, keyChange }[]` | **교육청 공지 근거 목록** (시행일·변경 사항 강조) |
| `conflictDetail` | `string \| null` | 학교 규정과 교육청 공지가 다를 때 어느 부분이 상충하는지 구체적 대조 설명 |
| `actionChecklist[]` | `{ stepOrder, task, requiredForm?, warningNote? }[]` | 담당 교사가 바로 실행할 행정 절차 체크리스트 (예: 나이스 결재 경로, 증빙서류 목록) |
| `followUpQuestions[]` | `string[]` | 맥락상 신규 교사가 다음에 물어볼 만한 추천 후속 질문 2~3개 |

---

## 6. UI/UX 화면 구성 명세 (3-Pane 업무 워크스페이스)

교사용 데스크톱(16:9) 기준 **좌측 자료 서고(28%) + 중앙 Q&A 채팅(44%) + 우측 출처·근거 검증(28%)** 3단 레이아웃으로 구성하며, 태블릿·좁은 화면에서는 우측 출처 패널이 슬라이드 드로어로 전환됩니다.

1. **상단 헤더 바**
   * 모델·세션 상태 배지 (`gemini-3.5-flash-lite` · `Implicit Caching 활성` · 현재 세션 토큰/캐시 절감 정보)
   * `[🔑 API 키 설정]` 모달 (Google AI Studio 무료 키 안내 + `localStorage` 전용 보관 고지 + 연결 테스트)
   * `[📥 내보내기 ▼]` 메뉴 (`단일 Q&A 근거서 .hwpx`, `세션 FAQ 인수인계집 .hwpx`, `A4 인쇄/PDF`, `마크다운 복사`)
2. **좌측 패널 — 자료 서고 & 공지 관리 (28%)**
   * **섹션 A: 우리 학교 규정집 서고 (`File Search Store`)**
     * `[+ 규정집 추가 (PDF / HWPX)]` 드래그 앤 드롭 업로드 + 카테고리 태그(`학업성적`, `복무`, `생활규정`, `방과후/돌봄`, `예산/회계`, `기타`)
     * **무료 저장소 용량 게이지**: 업로드 원본 합계와 추정 임베딩 점유량(`원본 × 3배 / 1 GB`) 시각화 및 개별 문서 삭제 버튼
     * 문서별 체크박스(이번 질문에 포함할 카테고리/서고 선택)
   * **섹션 B: 교육청 최신 공지 (`URL Context` + 폴백)**
     * 교육청 공지 URL 입력 + `[+ 추가]` (최대 20개, 유효 URL 형식 검증)
     * 각 URL별 상태 배지 (`대기` / `정상 로드` / `접근 불가·로그인 필요`)
     * **접근 불가 시 원클릭 폴백 버튼**: `[📋 공지 본문 붙여넣기]` · `[📎 공지 PDF/HWPX 첨부]`
3. **중앙 패널 — 업무 Q&A 채팅 워크스페이스 (44%)**
   * **신규 교사 빈출 질문 프리셋 칩** (초기 빈 화면):
     * `"지필평가 당일 병결 학생의 인정점 산출 기준은?"`
     * `"경조사 휴가 일수와 나이스 복무 상신 시 증빙서류는?"`
     * `"관내 출장과 관외 출장 여비 지급 기준 차이는?"`
     * `"방과후학교 강사 교체 시 학교운영위원회 심의 절차는?"`
   * **질문 입력 바**: 현재 자동 선택된 검색 모드 배지(`규정 단독` / `공지 단독` / `규정+공지 교차검증`), 추론 강도 토글(`빠른 답변: medium` vs `정밀 대조: high`), `PiiSanitizer` 실시간 경고 배너
   * **구조화 답변 카드**:
     * 상단 **교차 검증 판정 배너** (초록: `규정·공지 일치` / 주황: `교육청 최신 공지 우선 주의` / 빨강: `규정 상충·개정 검토 필요` / 회색: `자료 미확인`)
     * 핵심 요약 + 클릭 가능한 인라인 각주(`[규정1]`, `[공지1]`)
     * 접이식 **실무 체크리스트** (체크 가능) + 추천 후속 질문 버튼
4. **우측 패널 — 원문 출처·근거 검증 패널 (28%)**
   * 중앙 답변의 각주(`[규정1]`, `[공지1]`) 클릭 시 해당 근거 카드로 즉시 스크롤·하이라이트
   * **학교 규정 근거 카드**: 문서명, `제○조 제○항`, 원문 발췌(`exactQuote`), 멀티모달 표/도식 청크(`media_id`) 이미지 미리보기, 로컬 PDF 업로드 직후라면 해당 페이지 점프(`pdfjs-dist`)
   * **교육청 공지 근거 카드**: 공지 제목, 원문 링크(새 탭 열기), 시행일 및 변경 핵심 문구, `url_context_result` 수집 상태 표시

---

## 7. 개인정보(PII) 보호 및 무료 티어 운영 안전장치

* **`PiiSanitizer` (클라이언트 전송 전 가드)**:
  * 질문 입력창 및 공지 본문 붙여넣기 영역에서 휴대전화번호(`010-xxxx-xxxx`), 주민등록번호, 이메일, "○○○ 학생(교사)" 형태의 실명 의심 패턴을 정규식으로 검사합니다.
  * 감지 시 API 요청을 전송하지 않고 경고 배너와 `[비식별화 자동 치환(학생 A 등)]` 원클릭 버튼을 제공합니다.
* **무료 티어 할당량 및 오류 복구**:
  * **429 (RPM/RPD 제한) 대응**: 교차 검증 시 Branch A·B 병렬 호출 중 429가 발생하면 지수 백오프(2초 → 5초) 후 **자동 순차 실행 폴백**으로 전환합니다.
  * **Store 용량 초과 방지**: 업로드 전 `현재 추정 용량 + (신규 파일 크기 × 3) > 900 MB`이면 사전 경고를 띄워 무료 한도(1 GB) 초과 오류를 예방합니다.
  * **오프라인/세션 영속화**: 대화 기록, 등록한 교육청 URL 북마크, File Search Store ID 및 문서 메타 목록을 `localStorage`(대용량 대화는 `IndexedDB`)에 저장해 새로고침해도 유지됩니다.

---

## 8. Vite + React 프로젝트 디렉토리 및 모듈 구조

```text
school-rules-qa/
├── index.html
├── package.json                        # react, vite, tailwindcss, @google/genai, zod, jszip, pdfjs-dist, lucide-react, vitest
├── vite.config.ts                      # GitHub Pages 정적 배포용 base 설정 및 워커 번들 설정
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx                         # 3-Pane 레이아웃, 세션·자료 상태 오케스트레이션
    ├── types/
    │   └── rulesQa.ts                  # RegulationDocument, NoticeSource, CrossCheckAnswer, Citation, ChatMessage 타입
    ├── schemas/
    │   └── qaSchemas.ts                # Branch A 추출 스키마 & Merge 교차검증 JSON Schema + Zod 검증기
    ├── services/
    │   ├── gemini/
    │   │   ├── geminiClient.ts         # @google/genai 래퍼, 429 순차 폴백, usage/캐시 메트릭 추출
    │   │   ├── fileSearchService.ts    # FileSearchStore 생성/조회/업로드 폴링/문서 삭제/media_id 다운로드
    │   │   ├── urlContextService.ts    # url_context 호출, url_context_result 상태 검증, 접근 불가 URL 감지
    │   │   ├── citationParser.ts       # file_citation / url_citation / media_id 통합 파서
    │   │   └── qaOrchestrator.ts       # 3모드(규정 단독/공지 단독/2-Branch 병렬 교차검증) & previous_interaction_id 관리
    │   ├── hwpx/
    │   │   ├── hwpxTextExtractor.ts    # [입력] JSZip + DOMParser 기반 .hwpx 문단·표 마크다운 텍스트 추출기
    │   │   ├── hwpxExportBuilder.ts    # [출력] JSZip 기반 Q&A 근거서·인수인계서 .hwpx 빌더 (mimetype STORE 규격)
    │   │   ├── xmlEscape.ts            # XML 엔티티 이스케이프 & 줄바꿈 문단 분할
    │   │   └── templates/
    │   │       ├── containerXml.ts     # META-INF/container.xml, manifest.xml, version.xml, settings.xml
    │   │       ├── contentHpf.ts       # Contents/content.hpf
    │   │       ├── headerXml.ts        # 공문 글꼴·개조식·표 테두리 스타일 정의
    │   │       └── qaSectionXml.ts     # 교차검증 근거서 & FAQ 인수인계집 section0.xml 빌더
    │   ├── piiSanitizer.ts             # 개인정보 패턴 탐지 및 비식별 치환 유틸
    │   ├── quotaEstimator.ts           # File Search Store 1GB 무료 용량 추정(원본×3) 유틸
    │   └── storageManager.ts           # localStorage/IndexedDB API 키·Store ID·URL 북마크·세션 저장
    ├── hooks/
    │   ├── useRegulationVault.ts       # 규정집 PDF/HWPX 업로드, 색인 진행률, 삭제, 용량 관리 훅
    │   └── useQaChat.ts                # 멀티턴 질의, 2-Branch 진행 단계(Stepper), 출처 선택 하이라이트 훅
    ├── components/
    │   ├── HeaderBar.tsx               # 모델·캐시 상태, API 키 버튼, 내보내기 드롭다운(.hwpx/PDF/MD)
    │   ├── ApiKeyModal.tsx             # 무료 API 키 입력·테스트·보안 안내 모달
    │   ├── vault/
    │   │   ├── RegulationVaultPanel.tsx # 좌측 상단 규정집 서고, 드래그 업로드, 1GB 용량 게이지
    │   │   └── NoticeSourcePanel.tsx   # 좌측 하단 교육청 URL 목록, 상태 배지, 본문/HWPX 첨부 폴백 모달
    │   ├── chat/
    │   │   ├── ChatWorkspace.tsx       # 중앙 채팅 영역, 신규 교사 질문 프리셋, 입력 바 + PII 경고
    │   │   ├── CrossCheckCard.tsx      # 판정 배지, 인라인 각주, 실무 체크리스트, 추천 후속 질문
    │   │   └── PipelineStepper.tsx     # Branch A/B 병렬 수집 → 교차 검증 진행 상태 표시기
    │   └── citations/
    │       ├── CitationPanel.tsx       # 우측 원문 출처 검증 패널 (규정 카드 + 공지 카드)
    │       └── MediaChunkPreview.tsx   # file_citation media_id 이미지 및 로컬 PDF 페이지 미리보기
    └── __tests__/
        ├── piiSanitizer.test.ts        # 개인정보 패턴 차단 및 비식별 치환 단위 테스트
        ├── hwpxTextExtractor.test.ts   # 샘플 .hwpx 문단·표 마크다운 추출 정확도 테스트
        ├── hwpxExportBuilder.test.ts   # 생성된 .hwpx ZIP 구조(mimetype STORE) 및 XML 유효성 테스트
        ├── citationParser.test.ts      # file_citation / url_citation / url_context_result 파싱 테스트
        └── quotaEstimator.test.ts      # 무료 1GB 한도(원본×3) 경고 임계치 테스트
```

---

## 9. 단계별 개발 로드맵 및 검증 체크리스트

```mermaid
flowchart LR
    P1["Phase 1<br/>Vite+React 기반 &<br/>API 키 · PII · 용량 가드"] --> P2["Phase 2<br/>File Search 서고 &<br/>HWPX 입력 추출기"]
    P2 --> P3["Phase 3<br/>URL Context & 2-Branch<br/>교차 검증 파이프라인"]
    P3 --> P4["Phase 4<br/>3-Pane UI · 출처 패널 &<br/>HWPX 근거서 출력 엔진"]
    P4 --> P5["Phase 5<br/>Vitest/Playwright 검증 &<br/>GitHub Pages 배포"]
```

### 단계별 구현 목표
1. **Phase 1 — 프로젝트 스캐폴딩 & 보안 가드**: Vite + React + TypeScript + Tailwind CSS 구성, `ApiKeyModal`, `StorageManager`, `PiiSanitizer`, `quotaEstimator` 구현 및 단위 테스트 통과.
2. **Phase 2 — 규정집 서고 & `.hwpx` 입력 파서**: `FileSearchStore` 생성/업로드 폴링/삭제 연동, `hwpxTextExtractor`로 `.hwpx` 규정집·첨부 공지를 표 보존 텍스트로 변환해 색인하는 파이프라인 완성.
3. **Phase 3 — URL Context & 2-Branch 교차 검증 엔진**: `url_context` 상태 검사 + 폴백 UI, Branch A(`file_search`)·Branch B(`url_context`) 병렬 호출 및 429 순차 폴백, Merge 단계 JSON Schema + `previous_interaction_id` Implicit Caching 연동.
4. **Phase 4 — 3-Pane 워크스페이스 & `.hwpx` 근거서 빌더**: 각주 클릭 → 우측 출처 하이라이트, `media_id` 이미지 미리보기, 단일 Q&A 근거서 / 세션 FAQ 인수인계집 `.hwpx` 생성 및 A4 인쇄 스타일 완성.
5. **Phase 5 — 자동화 테스트 & 배포**: Vitest 단위 테스트, `npm run build` 검증, Playwright E2E 점검 및 GitHub Pages 배포.

### 검증 체크리스트

#### 자동화 검증 (Vitest / Playwright)
* `npx vitest run`:
  * `hwpxTextExtractor`: 문단 + 다열 표(`<hp:tbl>`)가 포함된 샘플 `.hwpx` 입력 시 조항 번호와 마크다운 표가 손실 없이 추출되는지 검증.
  * `hwpxExportBuilder`: 생성된 `.hwpx`를 `JSZip`으로 재열기해 ① 첫 엔트리가 무압축 `mimetype`(`application/hwp+zip`)인지, ② `header.xml`·`section0.xml`이 well-formed XML인지, ③ URL 내 `&` 파라미터 등 특수문자가 안전하게 이스케이프되었는지 검증.
  * `citationParser`: `file_citation`(`media_id` 포함), `url_citation`, `url_context_result`(`unsafe`/실패) 파싱 검증.
  * `piiSanitizer` & `quotaEstimator`: 개인정보 차단 및 900 MB 임계치 경고 검증.
* Playwright E2E: Mock 응답 기반 3모드(규정 단독/공지 단독/교차 검증) 전환, 인라인 각주 클릭 시 우측 출처 패널 하이라이트, URL 접근 불가 시 폴백 입력창 노출, `.hwpx` 파일 다운로드 이벤트 확인.

#### 수동 실사용 검증
* **실제 무료 API 키 교차 검증 테스트**: 실제 학교 학업성적관리규정 PDF(또는 `.hwpx`)를 서고에 색인하고 시도교육청 공개 공지 URL을 붙여넣어 ① 정확한 `제○조 제○항` 및 공지 출처가 인용되는지, ② 규정과 공지 내용이 다를 때 충돌 경고 배지가 정확히 뜨는지, ③ 없는 조항을 물었을 때 `INSUFFICIENT_DATA`로 정직하게 응답하는지 확인.
* **교육청 로그인/첨부 벽 폴백 테스트**: 접근 제한 URL 입력 시 오류 크래시 없이 폴백 UI가 열리고, 다운로드한 공지 `.hwpx` 첨부 시 즉시 교차 검증이 완료되는지 확인.
* **한컴 한글 실파일 열기 테스트**: 내려받은 `단일 Q&A 근거 확인서.hwpx`와 `세션 FAQ 인수인계집.hwpx`를 한컴 한글 및 한컴독스에서 열었을 때 오류 팝업 없이 표·개조식·페이지 나누기가 정상 렌더링되는지 확인.
