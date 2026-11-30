# YCC - Photo Booth

연세대학교 컴퓨터 동아리의 행사형 인생네컷 웹사이트입니다. 제공된 마스코트를 활용해 프레임 선택 → 웹캠 최대 6회 촬영 → 사진 4장 선택·정렬 → 필터·합성 → PC 저장 / QR 다운로드 흐름을 구현했습니다.

시작 화면의 촬영 버튼은 바로 프레임 선택으로 이동합니다. 프레임을 고른 뒤 촬영으로 넘어갈 때 기기 인증 상태를 확인하고, 인증이 필요한 기기에만 행사 입장 코드 입력창을 표시합니다. 카메라 연결이 완료되면 별도의 시작 버튼 없이 10초 카운트다운 후 자동 촬영을 시작합니다.

최종 이미지는 **1200×1800px, 2:3 세로 비율, 2×2 배치의 PNG**이며, 4×6인치 300 DPI 인화를 위한 해상도 메타데이터를 포함합니다. 화면 미리보기, PC 다운로드, 서버 업로드는 같은 PNG Blob을 사용합니다.

## 현재 구현된 기능

### 촬영부터 저장까지

| 단계 | 기능 |
| --- | --- |
| 시작 | 마스코트와 촬영 시작 버튼 표시. 별도의 촬영 안내·동의창 없이 프레임 선택으로 바로 이동 |
| 프레임 선택 | 4가지 테마 미리보기와 선택 상태 표시. **클래식을 선택한 경우에만 컬러 5종 표시** |
| 기기 인증 | 촬영 진입 시 인증 상태 확인. 행사 인증이 필요한 기기에만 입장 코드 입력창 표시. 인증된 기기와 로컬 촬영 모드는 바로 카메라 연결 |
| 사진 촬영 | 카메라 연결 완료 시 **버튼 조작 없이 10초 후 자동 촬영 시작**. 이후에도 각 촬영 전 10초 카운트다운으로 총 **6장 연속 촬영**. 카운트다운 중 스페이스바를 누르면 남은 시간을 건너뛰고 현재 컷을 바로 촬영합니다. 거울 방향 미리보기·저장, 촬영 횟수·썸네일, 플래시·셔터음, 카메라 재연결 지원 |
| 사진 선택 | 촬영한 6장을 3×2로 표시. **정확히 4장을 선택해야 다음 단계 활성화**. 선택 순서 표시, 선택 취소, 앞뒤 순서 변경, 재촬영 지원 |
| 꾸미기 | **클래식 컬러와 테마 프레임을 별도 그룹으로 표시**. 프레임 변경, 오리지널·흑백·빈티지 필터, 사진 재선택 지원 |
| 이미지 합성 | 브라우저 Canvas에서 선택 순서대로 왼쪽 위 → 오른쪽 위 → 왼쪽 아래 → 오른쪽 아래 배치. 사진 비율을 유지해 중앙 크롭한 후 투명 PNG 프레임 합성 |
| 완성 | 최종 확정 시 합성 이미지 한 장 업로드, QR 생성, 다운로드 만료 시각 표시. 업로드 실패 시 재시도 및 PC 직접 저장 지원 |
| 휴대폰 저장 | QR의 고유 링크로 로그인 없이 완성 사진 확인·다운로드. 지원 브라우저에서 파일 공유·사진 앱 저장, 이미지 길게 누르기 안내와 만료·존재하지 않는 링크 안내 제공 |

인화용 결과물은 **4×6인치 / 1200×1800px / 300 DPI / PNG**입니다. 미리보기에서 확인한 파일을 그대로 PC 다운로드와 서버 업로드에 사용합니다.

### 제공 프레임

| 분류 | 구성 |
| --- | --- |
| 클래식 | 블랙·그레이·화이트·블루·핑크 5색 |
| 레트로 컴퓨터 | 윈도 창과 터미널 느낌의 컴퓨터 테마 |
| 크리스마스 | 녹색 배경과 겨울 장식, 마스코트가 들어간 테마 |
| 와글와글 | 형광색·체커 패턴·장식이 들어간 화려한 테마 |

총 **8종의 투명 PNG 프레임**과 편집용 SVG 원본을 제공합니다. 새 PNG와 `src/configs/frames.ts`의 설정을 추가하면 선택 목록에 등록됩니다. 사진 삽입 좌표도 프레임별로 지정할 수 있습니다.

### 화면과 행사 운영

- **상단 바에 진행 단계 통합**: 넓은 화면에서는 전체 5단계, 작은 화면에서는 `꾸미기 4 / 5`처럼 현재 단계와 진행 숫자 표시
- 데스크톱·태블릿·모바일 대응, 브라우저 전체 화면 모드 지원
- 사이트 글꼴을 **Noto Sans KR와 Inter 두 종류**로 통일하고 로컬 번들로 제공
- 완료 버튼·홈 이동·**120초 미조작** 시 촬영 사진, 선택 순서, 필터, 결과 이미지, QR 정보 초기화
- 페이지를 벗어나면 카메라 스트림 해제, 이미지 변경·초기화 시 Object URL 해제
- 카메라 권한 거부·연결 실패, 합성 실패, 업로드 실패, 네트워크 오류에 대한 안내 및 해당 단계의 재시도 제공

촬영 횟수·카운트다운·미조작 초기화 시간은 `src/configs/booth.ts`에서 관리합니다. 기본값은 **6장 / 10초 / 120초**입니다.

### 사진 보관과 접근 제어

- 촬영 원본은 브라우저 메모리에서만 관리하며 서버와 브라우저 영구 저장소에 저장하지 않음
- 최종 확정한 합성 이미지 한 장만 Supabase Private Storage에 UUID 파일명으로 저장
- 서버에서 새 Supabase Secret Key 사용. 사진 목록을 브라우저에 공개하지 않고 고유 다운로드 토큰은 해시로 보관
- 업로드에 행사 코드 인증·동일 출처 검사 적용. PNG 형식·1200×1800px 크기·최대 4 MiB 검증, 영속적 요청 횟수 제한, 중복 업로드 방지 지원
- 업로드 완료 시각부터 **24시간 동안 다운로드 허용**. Signed URL은 최대 60초이며 원래 사진의 보관 만료 시각을 넘지 않음
- **5분 주기 삭제 함수**로 만료된 실제 이미지 파일을 삭제한 후 메타데이터 삭제. 실패하면 다음 주기에 재시도
- 촬영 화면을 초기화해도 서버에 올라간 이전 사진은 원래 만료 시각까지 QR 링크로 다운로드 가능

### 실행 환경별 사용 범위

| 실행 환경 | 사용할 수 있는 기능 | 필요한 설정 |
| --- | --- | --- |
| Vite 로컬 실행 (`npm run dev`) | 프레임 선택, 웹캠 촬영, 사진 선택·순서 변경, 필터·합성, PC PNG 저장 | 카메라 권한. 서버리스 API가 없어 QR 공유는 제공하지 않음 |
| Vercel Functions + Supabase | 로컬 촬영 기능에 더해 행사 코드 인증, 최종 사진 업로드, QR·휴대폰 다운로드, 만료 접근 차단 | 서버 환경변수, DB 마이그레이션, Private Storage |
| Supabase 삭제 스케줄 | 만료 이미지와 관련 메타데이터의 실제 삭제 및 실패 재시도 | Edge Function 배포, 함수용 Secret Key, Cleanup Secret, Vault·Cron 설정 |

위 기능은 현재 코드 기준입니다. **실제 Supabase 업로드·Signed URL 발급·주기적 파일 삭제의 운영 확인은 외부 서비스 설정 후 별도로 필요합니다.** 아래에 실행·배포 방법과 행사 전 체크리스트를 정리했습니다.

## 기술 구성

- Vue 3, Vite, TypeScript, Vue Router, Pinia
- Tailwind CSS 4와 공통 CSS 디자인 시스템
- 로컬 번들 폰트 2종: Noto Sans KR(한국어), Inter(영문·숫자)
- MediaDevices API, HTML Canvas API, qrcode
- Vercel Functions, Supabase Private Storage / Postgres
- Supabase Edge Function, pg_cron, pg_net, Vault
- Vitest, Playwright

상시 실행하는 백엔드 서버는 필요하지 않습니다. 브라우저의 촬영 원본은 서버, localStorage, IndexedDB에 저장하지 않습니다. 사용자가 최종 확정한 합성 이미지 한 장만 업로드합니다.

시작부터 다운로드까지 각 화면은 데스크톱·태블릿·모바일에서 한 화면에 담기도록 구성했습니다. 브라우저 테스트는 1366×768, 1024×768, 390×844에서 가로·세로 스크롤과 주요 버튼 잘림을 확인합니다.

## 빠른 로컬 실행

Node.js **22.16 이상 22.x**, npm을 사용합니다.

```sh
npm ci --include=dev
npm run dev
```

터미널에 표시되는 `http://127.0.0.1:5173`에 접속합니다. 로컬에서는 별도 안내창 없이 실제 웹캠 촬영, 선택, 필터, 인화용 PNG 저장을 사용할 수 있습니다. Vite 자체에는 서버리스 API가 없으므로 QR 공유를 표시하지 않습니다.

실제 API까지 실행하려면 아래 Supabase 설정 및 `.env.local` 구성을 완료한 후 실행합니다.

```sh
npx vercel dev
```

이때 접속 주소와 `PUBLIC_SITE_URL`을 일치시키세요. Vite 포트가 아니라 Vercel CLI가 출력하는 주소로 접속해야 합니다. 카메라는 `localhost` / `127.0.0.1` 또는 HTTPS에서 작동합니다. 휴대폰에서 일반 HTTP LAN 주소로 카메라를 여는 것은 지원되지 않습니다.

## 환경변수

프로젝트 루트의 `.env` 또는 `.env.local`에 아래 환경변수를 설정합니다. 이미 `.env`를 사용하고 있다면 그 파일을 수정하세요. 비밀값은 Git에 커밋하지 않습니다.

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SECRET_KEY=
SUPABASE_PHOTO_BUCKET=ycc-photos
EVENT_PASSWORD=
SESSION_SECRET=
PUBLIC_SITE_URL=http://localhost:3000
PHOTO_RETENTION_SECONDS=86400
CLEANUP_SECRET=
```

| 이름                        | 용도                                                          |
| --------------------------- | ------------------------------------------------------------- |
| `SUPABASE_URL`              | Supabase 프로젝트 URL                                         |
| `SUPABASE_SECRET_KEY`       | 서버 전용 새 Secret Key (`sb_secret_...`)                     |
| `SUPABASE_PHOTO_BUCKET`     | 기본 `ycc-photos`                                             |
| `EVENT_PASSWORD`            | 촬영 기기의 행사 입장 코드                                    |
| `SESSION_SECRET`            | 32자 이상 난수. 인증 쿠키와 다운로드 토큰 서명                |
| `PUBLIC_SITE_URL`           | 접속할 정확한 사이트 origin. 운영은 `https://도메인`          |
| `PHOTO_RETENTION_SECONDS`   | 운영은 `86400`(24시간). 만료 검증용으로만 `60` 이상 단축 가능 |
| `CLEANUP_SECRET`            | Edge Function과 Vault에 동일하게 설정할 32자 이상 난수        |

난수 생성 예시:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

`SESSION_SECRET`, `CLEANUP_SECRET`, 행사 입장 코드는 각각 다르게 만드세요. `VITE_` 접두사를 붙이면 브라우저에 노출되므로 위 변수에 붙이지 않습니다. `SESSION_SECRET`을 교체하면 기존 인증 쿠키가 무효화되고, 진행 중인 업로드 재시도도 새 촬영이 필요합니다.

Supabase의 **Settings → API Keys → Secret keys**에서 새 Secret Key를 생성·복사해 `SUPABASE_SECRET_KEY`에 넣습니다. 공개용 `sb_publishable_...` 키와 기존 JWT 형식 키는 사용하지 않습니다. 이전의 `SUPABASE_SERVICE_ROLE_KEY` 환경변수는 코드에서 읽지 않습니다. 이미 Vercel에 배포했다면 새 변수도 해당 배포 환경에 등록하고 다시 배포하세요. [Supabase API 키 공식 안내](https://supabase.com/docs/guides/getting-started/api-keys)

## Supabase 설정

1. Supabase 프로젝트를 만들고 SQL Editor에서 `supabase/migrations/001_photo_storage.sql`을 실행합니다.
2. `ycc-photos`가 **Private**인지 확인합니다. 파일 크기 제한은 4 MiB, MIME은 `image/png`입니다.
3. `photo_sessions`, `ycc_rate_limits`, 요청 제한 RPC가 만들어졌는지 확인합니다. RLS가 켜져 있고, `anon` / `authenticated`에 사진 조회 정책이 없어야 합니다.
4. Vercel의 서버 환경변수에 `SUPABASE_URL`과 `SUPABASE_SECRET_KEY`를 설정합니다. 프런트엔드에는 Supabase 키를 전달하지 않습니다.

버킷 이름을 바꾸면 마이그레이션의 버킷 이름, Vercel 환경변수, Edge Function 환경변수도 모두 맞춰 주세요. 사진 목록과 Storage 직접 업로드는 클라이언트에 허용하지 않습니다.

## 24시간 만료 및 실제 파일 삭제

다운로드 허용은 업로드 완료 시각부터 정확히 24시간입니다. API는 만료를 검사한 뒤 최대 60초의 Signed URL을 발급하며, **남은 보관 기간을 넘는 URL은 반환하지 않습니다.** 서명 서버의 시계 차이도 반환 URL의 만료값으로 확인합니다.

실제 파일 삭제를 설정하려면 Supabase CLI로 로그인한 후 다음을 수행합니다.

```sh
npx supabase login
npx supabase functions deploy cleanup-photos --project-ref YOUR_PROJECT_REF --no-verify-jwt
npx supabase secrets set --project-ref YOUR_PROJECT_REF CLEANUP_SECRET=YOUR_RANDOM_SECRET
```

호스팅된 자동 삭제 함수는 기본 환경변수 `SUPABASE_URL`과 **`SUPABASE_SECRET_KEYS` JSON의 `default` 새 Secret Key**를 사용합니다. Supabase에서 새 Secret Key를 생성했는지 확인하세요. 이 키가 없거나 형식이 잘못되면 503을 반환하며 기존 키로 대체하지 않습니다.

특정 키를 지정하거나 로컬에서 함수를 시험할 때는 **`YCC_SUPABASE_SECRET_KEY`**에 `sb_secret_...` 값을 설정하세요. 이 값은 기본 키보다 우선합니다. Supabase Edge Functions의 사용자 정의 secret은 `SUPABASE_`로 시작할 수 없으므로, Vercel용 `SUPABASE_SECRET_KEY`를 그대로 등록하면 안 됩니다. 버킷을 바꿨다면 Edge Function에는 **`YCC_PHOTO_BUCKET`**을 설정합니다. [Edge Function 환경변수 공식 안내](https://supabase.com/docs/guides/functions/secrets)

Edge Function을 로컬에서 실행할 때는 Git에서 제외된 `supabase/functions/.env`에 함수용 변수를 넣습니다. 루트 `.env`의 값이 자동으로 전달되지는 않습니다. 사용자 정의 키를 호스팅 환경에 등록할 때는 Supabase Dashboard의 **Edge Functions → Secrets**를 사용하면 키가 셸 명령 기록에 남지 않습니다. Vercel과 Edge Function은 별도 환경이므로 값을 각각 설정해야 합니다.

`CLEANUP_SECRET`은 Cron 요청을 인증하는 별도의 난수입니다. Supabase API Secret Key와 다르게 설정하세요. 기존 Cron·Vault 설정은 유지할 수 있지만, 변경된 자동 삭제 함수는 다시 배포해야 합니다. `--no-verify-jwt` 상태에서도 함수 내부에서 `x-cleanup-secret`을 검증합니다. 데이터베이스 권한 이름인 `service_role`은 새 Secret Key에도 사용되므로 SQL의 권한 이름은 바꾸지 않습니다.

`supabase/schedule.sql`의 **프로젝트 URL과 cleanup secret 두 자리**를 실제 값으로 교체해 SQL Editor에서 실행하세요. 이 값이 들어간 SQL을 저장소에 커밋하지 마세요. Vault에 두 값을 보관하고 5분마다 Edge Function을 호출합니다. Vault 초기값은 한 번만 만들고, 교체할 때는 파일 주석의 `vault.update_secret`을 사용합니다.

삭제 순서는 다음과 같습니다.

1. 만료된 사진과 중단 후 30분이 지난 미완료 업로드를 조회합니다.
2. `supabase.storage.from(bucket).remove()`로 **실제 파일을 삭제**합니다.
3. Storage 삭제가 성공한 경우에만 메타데이터를 삭제합니다.
4. 실패한 파일과 메타데이터는 다음 스케줄에 재시도합니다.

정상적인 스케줄 실행 기준 만료 후 최대 5분 내 삭제를 목표로 합니다. 한 호출에서 최대 2,000개까지 처리합니다. Cron의 성공 로그만으로 실제 삭제를 판단하지 말고 `net._http_response`의 HTTP 상태, Edge Function 실행 결과, 버킷의 실제 파일까지 확인하세요. 스케줄 장애나 처리량 초과 시 운영자가 복구해야 합니다. 접근 차단은 삭제 작업의 성공 여부와 별개로 적용됩니다.

## Vercel 배포

1. 저장소를 Vercel에 연결합니다.
2. Framework는 Vite, Node.js는 22.x, Build Command는 `npm run build`, Output Directory는 `dist`로 설정합니다. 저장소의 `vercel.json`도 포함합니다.
3. 위 서버 환경변수를 Production에 등록합니다. Preview를 사용할 때도 해당 환경의 정확한 `PUBLIC_SITE_URL`을 설정하세요.
4. 배포 후 실제 HTTPS 도메인으로 `PUBLIC_SITE_URL`을 맞추고 다시 배포합니다.
5. `/api/config`가 `storageReady: true`를 반환하는지 확인하고, 행사 입장 코드로 촬영 기기를 인증합니다.
6. Supabase 마이그레이션, Edge Function, 삭제 Cron까지 설정한 뒤 실제 휴대폰으로 QR 다운로드를 확인합니다.

QR 페이지는 로그인 없이 사용하므로, Vercel Deployment Protection이 방문자를 로그인 화면으로 보내지 않는지도 확인하세요. 촬영 업로드는 별도 행사 코드 인증으로 보호됩니다. 행사 인증 쿠키는 12시간 유효하고, 사용자별 촬영 초기화 후에도 기기 인증은 유지합니다.

`api/photos.ts`는 PNG 바이너리를 그대로 읽기 위해 [Vercel Node.js Web Request 핸들러](https://vercel.com/docs/functions/runtimes/node-js)를 사용합니다. 웹캠 원본을 전송하는 API는 없습니다.

## 프레임 추가·변경

현재 프레임은 클래식 **검정·회색·흰색·파랑·핑크**, 레트로 컴퓨터, 크리스마스, 와글와글 테마입니다. 모두 투명 PNG이고 편집 가능한 SVG 원본도 `public/frames`에 있습니다.

1. `public/frames/새이름.png`에 **1200×1800px 투명 PNG**를 추가합니다. 사진이 들어갈 네 영역은 투명하게 만듭니다.
2. `src/configs/frames.ts`의 `FRAMES`에 항목을 추가합니다. `id`, `category`, 한글 이름, 설명, 대표색, 글자색, `overlay` 경로를 지정합니다.
3. `slots`에 각 사진의 `{ x, y, width, height }`를 지정합니다. 순서는 왼쪽 위 → 오른쪽 위 → 왼쪽 아래 → 오른쪽 아래입니다. 항목별로 좌표를 다르게 지정할 수 있습니다.
4. 신규 항목은 프레임 선택 갤러리와 꾸미기 화면에 자동으로 표시됩니다. `classic`은 컬러 선택으로 묶이고, 나머지 프레임은 개별 카드로 나타납니다. 완전히 새로운 분류도 `frames.ts`의 `FrameCategory`에 추가하면 됩니다.

기본 사진 영역은 `(64,150,516,670)`, `(620,150,516,670)`, `(64,850,516,670)`, `(620,850,516,670)`입니다. 기존 프레임의 아트를 변경하려면 `scripts/generate-frames.mjs`를 수정하고 실행합니다.

```sh
npm run frames:generate
```

이 명령은 기본 8종 PNG/SVG를 다시 만듭니다. 별도 추가한 파일은 다른 이름을 사용하세요. 제공된 마스코트는 `public/mascot.png`이며 생성된 프레임에도 포함됩니다. 인화할 때는 4×6인치, 비율 유지 설정을 선택하고, 사용 프린터의 테두리 없는 인화 크롭 여부도 시험해 주세요.

촬영 횟수·카운트다운·미조작 초기화는 `src/configs/booth.ts`에서 변경합니다. 기본값은 **6장 / 10초 / 120초**입니다. 결과물은 4장 선택 구조이고 1200×1800px 업로드 검증도 있으므로 출력 크기를 변경할 때는 프레임과 서버 검증을 함께 변경해야 합니다. 24시간 보관 정책은 서버 환경변수와 DB 제약으로 관리합니다.

## 프로젝트 구조

```text
src/
  components/       공통 제목, 실제 슬롯을 사용하는 프레임 미리보기
  views/            시작, 프레임, 촬영, 선택, 꾸미기, 완료, 모바일 다운로드
  composables/      카메라, 촬영 타이머, 이미지 합성, 기기 인증 확인
  stores/           메모리 기반 촬영 세션과 Object URL 관리
  services/         API 요청, 다운로드, 만료 시각 표시
  configs/          프레임 좌표, 촬영·초기화 설정
  style.css         반응형 공통 디자인
public/
  mascot.png        제공된 마스코트
  frames/           투명 PNG와 SVG 원본
api/                Vercel 서버리스 엔드포인트
server/             인증, PNG 검증, Supabase 서버 전용 모듈
supabase/
  migrations/       비공개 Storage, 메타데이터, 요청 제한
  functions/        실제 파일 삭제 함수
  schedule.sql      Vault 기반 5분 주기 스케줄
scripts/            프레임 이미지 생성
tests/              단위·API 테스트 및 Playwright E2E
```

## API 및 보호 장치

| 엔드포인트                | 동작                                                              |
| ------------------------- | ----------------------------------------------------------------- |
| `GET /api/config`         | 저장 서버 준비 여부와 기기 인증 상태                              |
| `POST /api/auth`          | `{password}`로 행사 인증. HttpOnly / SameSite 쿠키 발급           |
| `DELETE /api/auth`        | 기기 인증 해제                                                    |
| `POST /api/photos`        | 인증된 기기의 `image/png` 바이너리. `x-idempotency-key` UUID 필요 |
| `GET /api/photos?token=…` | 공개 다운로드 메타데이터. 만료 검사 후 Signed URL 반환            |

업로드는 같은 origin만 허용하고, PNG 서명·CRC·디코딩·크기·1200×1800 해상도를 서버에서 검증합니다. 최대 4 MiB이며 초과 시 사진을 PC에 저장하고 운영자가 촬영 품질을 조정할 수 있습니다. 요청 제한은 Postgres RPC로 관리하여 서버리스 콜드 스타트에도 유지됩니다. 동일 이미지·동일 업로드 ID 재시도는 기존 결과를 반환합니다.

사진 파일명은 UUID, 다운로드 토큰은 256비트 HMAC이며 DB에는 토큰 해시만 보관합니다. API와 모바일 페이지에 캐시 방지 헤더를 적용합니다. 사진·다운로드 토큰·쿠키·요청 본문은 로그나 분석 도구에 기록하지 않습니다. 다운로드 링크를 아는 사람은 사진을 볼 수 있습니다.

## 검증 명령

```sh
npm run build
npm test
npm run test:e2e
npm audit --include=dev
```

배포용 번들에서도 화면 전환을 확인하려면 빌드 후 아래 테스트를 실행합니다.

```sh
npm run build
npm run test:production
```

이 테스트는 실제 `dist`를 제공하는 서버에서 촬영 도중 JS·CSS 요청을 404로 바꾼 뒤, 6장 촬영 → 사진 선택 → 꾸미기 → PNG 저장까지 추가 화면 파일 요청 없이 완료되는지 확인합니다. 실제 Supabase에는 연결하지 않습니다.

브라우저 테스트는 시작 버튼에서 프레임 선택으로 바로 이동하는 흐름, 필요한 기기의 행사 코드 인증, 가상 웹캠으로 6회 촬영·필수 4장 선택·필터·PNG 다운로드·세션 초기화와 각 화면의 반응형 배치를 확인합니다. 모든 API 요청을 테스트 응답으로 처리하여 로컬 계정 비밀값과 실제 저장 서버를 사용하지 않습니다. 캐시된 Chromium이 없으면 최초 한 번 `npx playwright install chromium`을 실행하세요. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`로 설치된 Chromium 경로를 지정할 수도 있습니다. 테스트 스크린샷은 Git에서 제외된 `.local`에 저장합니다.

단위/API 테스트는 실제 계정 비밀값 없이 실행됩니다. **실제 Supabase 저장·Signed URL·Cron 파일 삭제는 아래 운영 전 체크리스트로 별도 검증해야 합니다.**

## 배포 후 화면 파일 404 대응

배포 전에 열어둔 탭은 이전 버전의 JS를 계속 실행합니다. 이후 화면을 이동할 때 이전 배포의 `SelectView-....js` 같은 파일을 요청하면 404가 발생할 수 있습니다. CSS 주소도 사라졌다면 서버의 `text/plain` 404 응답 때문에 MIME 오류가 함께 표시됩니다. 이때 MIME 타입만 강제로 바꿔서는 해결되지 않습니다.

촬영용 화면은 최초 접속 시 하나의 앱 번들로 함께 불러오도록 구성했습니다. 촬영 이후 화면 전환에서 이전 버전의 화면별 JS·CSS를 새로 요청하지 않습니다. HTML에는 `no-store` 헤더를 적용하고, 촬영 완료 후 화면 이동이 실패하면 사진을 메모리에 유지한 채 재시도 버튼을 표시합니다. [Vite의 동적 가져오기 오류 안내](https://vite.dev/guide/build.html#load-error-handling)

수정 배포 후에는 촬영을 시작하기 전에 기존 탭을 새로고침해 새 버전을 불러오세요. 촬영 도중 자동 새로고침은 하지 않습니다. 원본이 메모리에만 있으므로 직접 새로고침하거나 탭을 닫으면 진행 중인 사진은 사라집니다.

## 실제 행사 전 체크리스트

- [ ] 실제 노트북·태블릿의 HTTPS 브라우저에서 카메라 권한 허용·거부·재연결 시험
- [ ] 최대 6회 카운트다운, 거울 방향, 노출, 사진 크롭과 인물 잘림 확인
- [ ] 네 장 선택·취소·순서 변경·재촬영·프레임·필터 확인
- [ ] 실제 사진으로 다운로드 PNG가 1200×1800 / 300 DPI인지 확인하고 4×6인치 시험 인화
- [ ] 최종 확정 전 서버에 원본·중간 사진이 올라가지 않는지 확인
- [ ] 행사 코드 없이 업로드가 거부되고, 다른 origin 요청이 차단되는지 확인
- [ ] 최종 확정 후 Private 버킷에 최종 한 장만 저장되는지 확인
- [ ] 업로드 중 네트워크를 끊은 후 재시도해 중복 파일이 생기지 않는지 확인
- [ ] iPhone Safari / Android Chrome에서 실제 QR을 스캔해 로그인 없이 사진 저장
- [ ] Signed URL의 만료 시각이 사진 보관 만료를 넘지 않는지 확인
- [ ] 테스트 환경에서 보관을 60초로 줄여 API 차단 후 다음 Cron에서 **실제 버킷 파일과 메타데이터 삭제** 확인
- [ ] Storage 삭제 실패 시 메타데이터 유지와 다음 주기 재시도 확인
- [ ] 운영 보관 기간을 반드시 86400초로 복구
- [ ] 완료·홈 이동·120초 미조작 후 사진·선택·결과·QR이 초기화되고 카메라가 종료되는지 확인
- [ ] 초기화 후에도 이전 QR은 원래 만료 시각까지 다른 기기에서 정상 다운로드되는지 확인
- [ ] Vercel 환경변수, `PUBLIC_SITE_URL`, 만료 삭제 Cron과 HTTP 실행 결과 확인
