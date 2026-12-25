# 학교 공동 운영용 Cloudflare Workers 경량 프록시 (`worker/`)

교무·정보 담당자(관리자) 1명이 무료 Cloudflare Workers(일 10만 요청 무료)에 이 프록시를 배포하면, 동료·신규 교사들은 **Google AI Studio API 키를 개별 발급받지 않고도** 학교 초대 코드만으로 공용 규정 서고와 Q&A, 국가법령정보센터 API, 익명 TOP FAQ 통계를 안전하게 사용할 수 있습니다.

## 5분 배포 절차

```bash
cd worker
npm install
npx wrangler login
```

1. **보안 시크릿 등록** (코드나 브라우저에 키가 절대 노출되지 않습니다):
   ```bash
   npx wrangler secret put GEMINI_API_KEY        # 학교 공용 Gemini API 키
   npx wrangler secret put ADMIN_ACCESS_CODE     # 관리자(규정 업로드·삭제 가능) 코드
   npx wrangler secret put TEACHER_ACCESS_CODE   # 일반 교사(질의·열람 전용) 코드
   # 두 코드는 서로 다르게, 추측하기 어려운 12자 이상으로 정하세요.
   # (선택) 국가법령정보센터 DRF Open API 연동 시:
   npx wrangler secret put LAW_OC_ID
   ```
2. **환경 변수 수정 (`wrangler.toml`)**:
   - `SCHOOL_NAME`, `ALLOWED_ORIGINS`(예: `https://wbmaker2.github.io`), 공용 `DEFAULT_STORE_NAME` 입력.
   - 익명 TOP FAQ 통계를 교직원 전체 합산하려면 KV 네임스페이스 생성 후 `[[kv_namespaces]]` 주석 해제.
3. **배포**:
   ```bash
   npx wrangler deploy
   ```
4. **웹앱 연결**:
   - 상단 `[API 키 설정]` → **`학교 공동 운영 모드`** 탭 선택 → 배포된 Worker URL(`https://...workers.dev`)과 초대 코드 입력 후 `[연결 테스트]` → `[저장하기]`.

## 사용 제한

공용 Gemini 키가 다른 용도로 쓰이지 않도록 프록시가 요청을 확인합니다.

- **허용 기능:** 웹앱이 쓰는 질의(`interactions`)와 규정집 서고 조회만 전달합니다. 서고 만들기, 업로드, 문서 삭제는 관리자 코드로만 됩니다. 모델, 도구, 본문 항목도 정해진 것만 받습니다. 목록은 `src/geminiPolicy.ts`에 있습니다.
- **횟수 제한:** `wrangler.toml`의 `[vars]`에서 조절합니다.

  | 설정 | 기본값 | 기준 |
  |---|---|---|
  | `AI_DAILY_LIMIT` | 1000 | 학교 전체, 하루 (한국 시간 자정에 초기화) |
  | `AI_PER_MINUTE_LIMIT` | 60 | 접속 주소별 1분 |
  | `REQUESTS_PER_MINUTE_LIMIT` | 240 | 접속 주소별 1분, AI 외 요청 포함 |
  | `AUTH_FAILURE_LIMIT` | 30 | 접속 주소별 10분, 틀린 코드 입력 |

- 교사가 질문 1건을 교차 검증하면 AI 질의는 3~4회로 셉니다.
- 학교 안에서는 보통 모든 교사가 같은 접속 주소를 씁니다. 연수처럼 한꺼번에 쓸 때 막히면 1분 제한을 올리세요.
- 횟수는 Durable Object(`UsageLimiter`)에 저장합니다. 저장소에 연결하지 못하면 요청을 전달하지 않습니다.
