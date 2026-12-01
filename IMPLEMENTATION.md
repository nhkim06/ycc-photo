# YCC - Photo Booth 기능별 구현 방식

현재 소스 코드를 기준으로 화면, 촬영, 이미지 합성, 인증, 저장과 삭제가 연결되는 방식을 정리한 문서다. 초기 요구사항인 `CODEX.md` 이후 변경된 요청을 반영하여 **최대 6장 촬영, 매 촬영 전 10초 대기, 스페이스바로 즉시 촬영**을 기준으로 설명한다.

실행 및 외부 서비스 설정 절차는 [README.md](README.md)를 참고한다. 이 문서는 구현 설명이며, 운영 중인 Supabase·Vercel의 설정이나 정기 삭제 작업의 실제 성공을 보증하는 점검 기록은 아니다.

## 1. 전체 구조

| 영역 | 사용 기술 | 역할 |
| --- | --- | --- |
| 화면 | Vue 3, TypeScript, Tailwind CSS | 단계별 화면과 반응형 키오스크 UI |
| 이동·상태 | Vue Router, Pinia | 단계 진입 조건, 촬영 세션과 결과 관리 |
| 촬영 | MediaDevices, Canvas | 웹캠 연결, 좌우 반전 촬영 |
| 이미지 처리 | Canvas, PNG 청크 처리 | 네 컷 합성, 필터, 300 DPI 메타데이터 |
| 서버 | Vercel Functions | 행사 기기 인증, 업로드 검증, 다운로드 URL 발급 |
| 저장 | Supabase Postgres, private Storage | 사진 메타데이터, 요청 제한, 완성 이미지 |
| 삭제 | Supabase Edge Function, pg_cron | 만료 사진과 메타데이터 정리 |

```mermaid
flowchart LR
  A[프레임 선택] --> B[행사 기기 인증]
  B --> C[웹캠 6장 촬영]
  C --> D[4장 선택·순서 변경]
  D --> E[프레임·필터 합성]
  E --> F[완성 PNG]
  F --> G[기기에서 저장]
  F --> H[Vercel 업로드 API]
  H --> I[Supabase private Storage]
  H --> J[다운로드 페이지 QR]
  J --> K[휴대폰에서 다운로드]
```

촬영 원본과 선택 상태는 브라우저 메모리에만 존재한다. 서버에는 확정한 네 컷 PNG 한 장만 업로드한다. 새로고침하면 브라우저의 촬영 세션은 사라진다.

## 2. 화면 이동과 공통 UI

관련 파일: [router.ts](src/router.ts), [App.vue](src/App.vue), [style.css](src/style.css), [main.ts](src/main.ts)

| 경로 | 화면 | 진입 조건 |
| --- | --- | --- |
| `/` | 시작 | 없음 |
| `/frames` | 프레임 선택 | 없음 |
| `/camera` | 촬영 | 촬영 세션 시작 상태 |
| `/select` | 사진 선택 | 촬영 사진 존재 |
| `/preview` | 꾸미기 | 사진 4장 선택 |
| `/complete` | 완성·QR | 합성한 결과 Blob 존재 |
| `/download/:token` | 휴대폰 다운로드 | 서버에서 토큰과 만료 검증 |

라우터 가드가 필수 상태를 확인하고, 조건에 맞지 않으면 시작 또는 선택 화면으로 이동시킨다. 시작 화면으로 돌아오면 이전 촬영 상태를 초기화한다.

진행 단계는 별도 큰 영역 대신 상단 바에 배치했다. 넓은 화면에서는 다섯 단계를 표시하고, 좁은 화면에서는 현재 단계와 단계 수를 표시한다. 시작·다운로드 화면에는 촬영 단계 표시가 없다.

폰트는 자체 제공하는 Noto Sans KR Variable과 Inter Variable 두 종류를 사용한다. 화면 크기에 따른 간격과 배치를 CSS에서 조정해 주요 작업이 한눈에 보이도록 구성했다. 화면 높이와 확대 배율에 따라 스크롤이 생길 수 있다.

공통 도움말·사진 보관 안내는 대화상자로 제공한다. 대화상자는 포커스 이동 제한, Escape 닫기, 닫은 뒤 이전 포커스 복원을 처리한다. 별도의 촬영 전 보관 동의 화면은 제거된 상태다.

## 3. 촬영 세션과 메모리 관리

관련 파일: [session.ts](src/stores/session.ts), [booth.ts](src/configs/booth.ts)

Pinia의 세션 저장소가 다음 상태를 관리한다.

| 상태 | 내용 |
| --- | --- |
| `frameId` | 선택한 프레임 ID, 기본값 `classic-blue` |
| `photos` | 촬영 원본 JPEG 데이터 URL 배열 |
| `selectedIndices` | 선택한 사진의 인덱스와 배치 순서 |
| `filter` | 원본·흑백·빈티지 필터 |
| `started` | 촬영 단계 진입 가능 여부 |
| `resultBlob`, `resultUrl` | 합성한 PNG와 미리보기 Object URL |
| `uploadId`, `uploaded` | 재시도용 업로드 ID와 업로드 결과 |

프레임·필터·선택 사진을 바꾸면 이전 합성 결과와 업로드 연결을 무효화하고 새 업로드 ID를 만든다. 기존 Object URL은 해제한다. 결과 Blob에는 불필요한 깊은 반응성 처리를 피하도록 `shallowRef`를 사용한다.

세션 초기화는 촬영 원본, 선택 상태와 결과를 지우지만, 기기에 발급한 행사 인증 쿠키나 이미 서버에 저장된 사진을 삭제하지는 않는다.

공통 설정은 다음과 같다.

| 설정 | 현재 값 | 용도 |
| --- | --- | --- |
| `captureCount` | 6 | 연속 촬영 장수 |
| `countdownSeconds` | 10 | 각 사진 촬영 전 대기 |
| `resetAfterSeconds` | 120 | 활동이 없을 때 시작 화면 복귀 |
| `retentionHours` | 24 | 화면에서 사용하는 보관 안내 기준 |
| `outputWidth`, `outputHeight` | 1200, 1800 | 합성 해상도 |

상단 앱에서 포인터·키보드·터치 입력으로 유휴 타이머를 갱신한다. 촬영 단계에서 120초 동안 활동이 없으면 세션과 열린 인증 창을 정리하고 시작 화면으로 돌아간다.

서버의 보관 시간은 별도 환경변수와 DB 제약으로 검증한다. 출력 크기나 보관 정책을 바꿀 때는 프런트 설정만 수정해서는 안 된다.

## 4. 프레임 등록과 선택

관련 파일: [frames.ts](src/configs/frames.ts), [FramesView.vue](src/views/FramesView.vue), [FramePreview.vue](src/components/FramePreview.vue), [generate-frames.mjs](scripts/generate-frames.mjs)

프레임은 `FrameDefinition` 설정과 투명 PNG의 조합이다. 설정에는 ID, 분류, 표시 이름, 색상, 오버레이 경로와 사진 슬롯 좌표가 들어간다.

현재 제공하는 프레임은 클래식 5색(검정·회색·흰색·파랑·핑크), 컴퓨터, 크리스마스, 화려한 특이 프레임이다. 프레임 선택 화면에서는 클래식을 한 종류로 보여 주고, 클래식을 선택한 경우에만 색상 선택지를 표시한다. 색상 선택 영역의 공간은 항상 확보해 다른 프레임을 선택해도 카드 위치와 크기가 바뀌지 않도록 했다.

꾸미기 화면에서는 클래식 색상과 나머지 테마 프레임을 별도 그룹으로 보여 준다.

모든 기본 프레임은 1200×1800 좌표계를 사용하며 사진 배치 순서는 다음과 같다.

| 순서 | 위치 | x | y | 너비 | 높이 |
| --- | --- | --- | --- | --- | --- |
| 1 | 왼쪽 위 | 64 | 150 | 516 | 670 |
| 2 | 오른쪽 위 | 620 | 150 | 516 | 670 |
| 3 | 왼쪽 아래 | 64 | 850 | 516 | 670 |
| 4 | 오른쪽 아래 | 620 | 850 | 516 | 670 |

`FramePreview`는 같은 좌표를 퍼센트로 변환해 화면 크기에 맞게 표시한다. 실제 합성도 같은 슬롯 설정을 사용한다.

프레임 생성 스크립트는 SVG 도형과 마스코트를 조합하고 Sharp로 PNG를 만든다. 사진 영역은 투명하게 뚫어 둔다. 크리스마스 모자와 마스코트는 같은 로컬 좌표 그룹에서 배치해 이동·확대 시 위치 관계가 유지되도록 했다.

### 프레임을 추가하는 방법

1. 1200×1800 투명 PNG를 `public/frames/`에 추가한다.
2. `FRAMES`에 고유 ID, 분류, 오버레이 경로, 슬롯 좌표를 등록한다.
3. 생성형 프레임이라면 스크립트에도 정의하고 `npm run frames:generate`를 실행한다.
4. 미리보기와 실제 합성에서 사진 영역과 장식의 겹침을 확인한다.

새로운 분류 자체를 추가할 때는 `FrameCategory` 타입과 분류 설정도 함께 확장한다.

## 5. 행사 입장 코드와 기기 인증

관련 파일: [useAccess.ts](src/composables/useAccess.ts), [api/config.ts](api/config.ts), [api/auth.ts](api/auth.ts), [security.ts](server/security.ts)

프레임 화면에서 촬영 진행 버튼을 누르면 `/api/config`로 서버 설정 상태와 인증 여부를 확인한다. 서버 저장 기능이 설정되어 있고 아직 인증되지 않은 기기이면 행사 입장 코드 창을 연다.

입력값은 `/api/auth`에서 서버의 `EVENT_PASSWORD`와 비교한다. 성공하면 서버가 HMAC 서명한 12시간 쿠키를 발급한다. 쿠키는 `HttpOnly`, `SameSite=Strict`이며 운영 환경에서는 `Secure`를 적용한다. 브라우저가 암호를 저장소에 보관하는 방식은 아니다.

행사 인증은 촬영 기기를 위한 것으로 이용자별 회원가입은 없다. 한 이용자의 촬영을 끝내 세션을 초기화해도 인증 쿠키가 남으므로 다음 이용자가 같은 기기에서 다시 코드를 입력할 필요가 없다.

인증 창을 닫거나 다른 작업을 시작하면 작업 번호를 갱신해 늦게 도착한 응답이 화면 이동을 실행하지 못하게 한다. 로그인 시도 횟수도 서버에서 제한한다.

`/api/config`의 준비 여부는 환경변수의 존재와 형식을 확인하는 값이다. 실제 Supabase 연결 상태까지 점검하는 상태 확인 API는 아니다.

## 6. 웹캠 연결과 자동 촬영

관련 파일: [CameraView.vue](src/views/CameraView.vue), [useCamera.ts](src/composables/useCamera.ts), [useCapture.ts](src/composables/useCapture.ts)

### 카메라 연결

`getUserMedia`에 전면 카메라, 이상적인 1920×1080 해상도와 30fps를 요청한다. 실제 해상도는 연결된 기기와 브라우저에 따라 달라진다. 마이크는 요청하지 않는다.

스트림을 비디오 요소에 연결하고 재생 및 영상 준비를 기다린다. 권한 거부, 보안 연결 문제, 준비 시간 초과와 카메라 연결 해제를 오류 상태로 처리한다. 화면을 떠나거나 재연결할 때 모든 트랙을 중지한다. 권한 요청이 늦게 완료된 경우에도 이미 떠난 화면의 스트림을 정리한다.

### 촬영 흐름

1. 촬영 페이지 진입 후 카메라 준비가 끝나면 자동으로 촬영 루프를 시작한다.
2. 매 사진마다 10초 카운트다운을 표시한다.
3. 현재 비디오 화면을 Canvas로 캡처한다.
4. 플래시와 셔터음을 실행하고 다음 사진을 준비한다.
5. 6장을 찍으면 세션에 보관하고 카메라를 종료한 뒤 사진 선택 화면으로 이동한다.

미리보기는 CSS로 좌우 반전하고, 저장할 때도 Canvas 좌표계를 반전해 보이는 방향과 일치시킨다. 원본은 최대 너비 1600px로 조정해 JPEG 데이터 URL로 메모리에 보관한다.

촬영 취소 버튼은 표시하지 않는다. 내부 취소 로직은 화면 이탈·재연결·자원 정리에 사용한다. 촬영 오류가 발생하면 다시 시작할 수 있다.

### 스페이스바 단축

카운트다운 중 스페이스바를 누르면 대기 타이머를 해제하고 현재 사진을 즉시 찍는다. 다음 사진은 다시 10초부터 시작한다. 키를 길게 눌러 발생하는 반복 이벤트는 무시한다.

버튼·입력란 등에 포커스가 있거나 대화상자가 열린 경우, 조합 키를 누른 경우에는 촬영 단축키를 적용하지 않는다. 촬영 순간에는 카운트다운이 비활성 상태이므로 중복 촬영을 막는다.

촬영 후 화면 이동에 실패하더라도 저장한 6장은 유지한다. 이때 선택 화면으로 다시 이동하는 버튼을 제공하며, 원본이 사라질 수 있는 자동 새로고침은 하지 않는다.

## 7. 사진 선택과 배치 순서

관련 파일: [SelectView.vue](src/views/SelectView.vue), [session.ts](src/stores/session.ts)

촬영 사진을 3×2 그리드로 표시하고 최대 4장까지 선택하게 한다. 선택 순서를 별도 인덱스 배열로 관리하므로 원본 배열을 다시 정렬하지 않는다.

선택 번호 1~4가 왼쪽 위, 오른쪽 위, 왼쪽 아래, 오른쪽 아래에 대응한다. 선택 해제와 위·아래 이동으로 순서를 수정할 수 있다. 정확히 4장을 선택한 경우에만 꾸미기로 진행한다. 재촬영은 기존 사진과 선택 상태를 비운 뒤 카메라 화면으로 이동한다.

## 8. 필터·합성과 인화 파일 생성

관련 파일: [PreviewView.vue](src/views/PreviewView.vue), [useComposer.ts](src/composables/useComposer.ts), [pngDensity.ts](src/composables/pngDensity.ts)

합성은 서버가 아닌 브라우저에서 수행한다.

1. 선택한 사진 4장과 프레임 PNG를 불러온다.
2. 1200×1800 Canvas를 만들고 배경을 채운다.
3. 사진 비율을 유지하면서 슬롯을 가득 채우도록 중앙 크롭한다.
4. 사진 픽셀에 선택한 필터를 적용한다.
5. 투명 프레임을 마지막에 덮는다.
6. PNG Blob을 만들고 300 DPI 밀도 정보를 기록한다.

필터는 원본, 흑백, 빈티지다. 흑백은 밝기 가중치로 명도를 계산하며, 빈티지는 따뜻한 색조와 바랜 느낌을 적용한다. Canvas의 `filter` 속성에 의존하지 않고 픽셀을 직접 처리해 브라우저 간 차이를 줄였다.

PNG의 `pHYs` 청크를 삽입·교체하고 CRC를 계산해 11811 pixels/meter, 약 300 DPI를 기록한다. 1200×1800px는 300 DPI에서 4×6인치 세로 인화 크기에 해당한다. 실제 인화 시에는 인화 프로그램에서 4×6 용지와 맞춤 설정을 확인해야 한다.

프레임이나 필터를 빠르게 변경할 때는 합성 작업 번호를 비교해 가장 최근 요청의 결과만 저장한다. 미리보기, 기기 저장과 업로드는 동일한 결과 Blob을 사용한다.

## 9. 완성 화면과 QR 공유

관련 파일: [CompleteView.vue](src/views/CompleteView.vue), [api.ts](src/services/api.ts)

꾸미기에서 결과를 확정하면 완성 화면이 업로드를 시작한다. PNG를 JSON이나 Base64로 변환하지 않고 `image/png` 바이너리 본문으로 전송한다. 업로드 ID는 `x-idempotency-key` 헤더에 담는다.

실패 후 재시도할 때는 같은 Blob과 ID를 사용한다. 이미 업로드한 결과가 세션에 있으면 재사용한다. 화면을 떠나면 진행 중인 요청을 중단하고, 뒤늦은 응답이 초기화된 세션을 다시 채우지 못하게 한다.

성공하면 `/download/{token}` 주소를 `qrcode` 라이브러리로 QR 이미지로 만든다. 완성 화면에는 QR, 만료 시각, 기기 저장과 종료 동작을 제공한다. 기기 저장은 Blob의 임시 Object URL을 다운로드 링크에 연결한 뒤 해제한다.

API 요청에는 같은 출처 쿠키, 캐시 사용 금지와 45초 제한을 적용한다. 오류 응답은 메시지·코드·상태를 가진 공통 오류로 처리한다.

## 10. 업로드 API와 서버 검증

관련 파일: [api/photos.ts](api/photos.ts), [png.ts](server/png.ts), [security.ts](server/security.ts), [supabase.ts](server/supabase.ts)

| API | 역할 |
| --- | --- |
| `GET /api/config` | 저장 설정·인증 여부 반환 |
| `GET /api/auth` | 기기 인증 상태 조회 |
| `POST /api/auth` | 행사 코드 검증·인증 쿠키 발급 |
| `DELETE /api/auth` | 인증 쿠키 해제 |
| `POST /api/photos` | 완성 PNG 저장 |
| `GET /api/photos?token=...` | 다운로드용 짧은 서명 URL 발급 |

사진 API는 원본 바이너리 스트림을 읽을 수 있도록 Fetch 방식의 요청 핸들러를 사용한다.

업로드는 허용된 출처, 유효한 기기 쿠키, 요청 제한과 UUID 형식의 업로드 ID를 확인한다. 이미지 크기는 최대 4MiB이며, PNG 시그니처뿐 아니라 청크 경계·CRC·IHDR·압축 해제된 스캔라인까지 검증한다. 허용 해상도는 1200×1800이며 지원 색상 형식과 비트 깊이도 제한한다.

DB에 먼저 `pending` 행을 만들고 private Storage에 PNG를 저장한 뒤 `ready`로 전환한다. 이미지 SHA-256과 고유 업로드 ID를 함께 사용해 재시도 시 중복 저장을 방지한다. 같은 ID에 다른 내용이 들어오면 충돌 오류를 반환한다. 동시에 완료 요청이 발생해도 최초 확정한 만료 시각을 유지한다.

다운로드 토큰은 서버 비밀키를 이용한 HMAC으로 생성한다. DB에는 토큰 원문 대신 해시를 저장한다. 스토리지 파일 이름은 UUID를 사용한다.

## 11. Supabase 권한과 요청 제한

관련 파일: [001_photo_storage.sql](supabase/migrations/001_photo_storage.sql), [supabase.ts](server/supabase.ts), [secretKey.ts](supabase/functions/_shared/secretKey.ts)

사진 메타데이터에는 업로드 ID, 이미지 해시, 토큰 해시, 파일 경로, 상태와 생성·업로드·만료 시각을 저장한다. DB 제약으로 완성 사진의 보관 기간이 24시간을 넘지 못하게 한다.

버킷은 private이며 관련 테이블은 RLS를 활성화하고 일반 클라이언트의 접근 권한을 제거한다. 브라우저가 Supabase에 직접 업로드하거나 테이블을 조회하지 않는다.

서버 SDK는 `SUPABASE_SECRET_KEY`의 새 `sb_secret_` 키를 사용한다. 레거시 JWT 키와 publishable 키를 서버 Secret Key로 받아들이지 않는다. SQL에 사용되는 `service_role` 역할명은 DB 권한 대상이며, 레거시 `service_role` API 키를 사용한다는 의미가 아니다.

요청 횟수는 Postgres RPC로 원자적으로 집계한다. 서버 메모리에만 저장하지 않으므로 서버리스 인스턴스가 바뀌어도 제한이 유지된다. IP 기반 제한 키는 해시로 저장한다.

| 동작 | 제한 |
| --- | --- |
| 행사 코드 인증 | 15분당 8회 |
| 업로드 | 기기 세션당 시간당 60회, IP당 시간당 120회 |
| 다운로드 URL 조회 | IP당 분당 120회 |

## 12. 휴대폰 다운로드와 만료 처리

관련 파일: [DownloadView.vue](src/views/DownloadView.vue), [api/photos.ts](api/photos.ts)

QR을 열면 다운로드 페이지가 토큰을 서버에 보낸다. 서버는 토큰 해시로 `ready` 사진을 찾고 원래 만료 시각을 확인한다. 유효하면 최대 60초짜리 Storage 서명 URL을 발급한다.

서명 URL의 실제 만료 시각도 확인해 사진 자체의 만료 시각을 넘지 않도록 한다. 남은 시간이 부족하거나 사진이 만료되면 다운로드를 거절한다. 응답에는 캐시 금지와 referrer 제한을 적용한다.

휴대폰 화면은 사진과 남은 시간을 표시한다. 저장할 때 URL을 새로 조회하고 이미지를 받아, 지원 기기에서는 Web Share로 파일을 공유하고 그 외에는 다운로드 링크를 사용한다. iPhone 등의 저장 동작을 위한 안내도 제공한다.

페이지가 열린 상태에서 만료되어도 타이머가 이미지와 로컬 Blob을 정리한다. 서버 파일이 아직 물리적으로 삭제되지 않았더라도 만료된 토큰으로 새 다운로드 URL을 받을 수 없다. 사용자가 이미 기기에 저장한 파일은 서버 만료와 별개다.

## 13. 24시간 후 자동 삭제

관련 파일: [cleanup-photos/index.ts](supabase/functions/cleanup-photos/index.ts), [config.toml](supabase/config.toml), `supabase/schedule.sql`

정기 작업은 5분 간격으로 삭제 Edge Function에 POST 요청을 보낸다. 함수는 별도의 `CLEANUP_SECRET`으로 호출을 검증한다. 함수 자체에서 인증하므로 해당 함수의 JWT 검증 설정은 비활성화한다.

삭제 대상은 만료된 `ready` 사진과 30분 이상 완료되지 않은 `pending` 사진이다. 한 번에 100개씩 최대 20회 처리한다. Storage API로 파일을 먼저 삭제하고 성공한 항목의 DB 행을 삭제한다. 파일 삭제 실패 시 메타데이터를 남겨 다음 실행에서 다시 시도한다. 만료된 요청 제한 기록도 정리한다.

Edge Function은 명시한 `YCC_SUPABASE_SECRET_KEY` 또는 주입된 `SUPABASE_SECRET_KEYS`의 기본 키를 사용한다. 명시한 키가 잘못되었을 때 다른 키로 조용히 대체하지 않는다.

24시간 경과 시 다운로드 차단은 요청 시각에 즉시 적용한다. 물리적 삭제는 정기 작업 실행에 따라 이루어지므로 정상 운영 시에도 간격만큼 차이가 있고, 장애나 처리량에 따라 지연될 수 있다. 운영 시 Cron 실행 결과와 Storage 정리를 함께 확인해야 한다.

## 14. 환경변수와 로컬 실행

| 이름 | 사용 위치 | 목적 |
| --- | --- | --- |
| `SUPABASE_URL` | 서버·Edge 환경 | Supabase 프로젝트 주소 |
| `SUPABASE_SECRET_KEY` | Vercel 서버 | 새 Secret Key |
| `SUPABASE_PHOTO_BUCKET` | Vercel 서버 | 버킷명, 기본 `ycc-photos` |
| `EVENT_PASSWORD` | Vercel 서버 | 행사 기기 입장 코드 |
| `SESSION_SECRET` | Vercel 서버 | 쿠키 서명·토큰 생성, 최소 32자 |
| `PUBLIC_SITE_URL` | Vercel 서버 | 허용할 서비스 출처 |
| `PHOTO_RETENTION_SECONDS` | Vercel 서버 | 기본 86400초, 허용 60~86400초 |
| `CLEANUP_SECRET` | Edge·정기 호출 | 삭제 함수 호출 인증, 최소 32자 |
| `YCC_SUPABASE_SECRET_KEY` | Edge | 명시적인 새 Secret Key 재정의 |
| `SUPABASE_SECRET_KEYS` | Edge | 환경에서 제공하는 기본 Secret Key 집합 |
| `YCC_PHOTO_BUCKET` | Edge | 삭제 대상 버킷명 재정의 |

이 구조에서는 브라우저용 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 사용하지 않는다. 비밀키와 행사 암호는 클라이언트 번들에 넣지 않는다.

순수 Vite 개발·미리보기 서버는 `/api/config`에 로컬 모드 응답을 제공한다. 촬영·선택·합성·기기 저장은 사용할 수 있지만, 행사 인증과 서버 업로드·QR 공유는 제공하지 않는다. 실제 API까지 확인하려면 Vercel Functions와 Supabase 설정이 필요하다.

## 15. 배포 후 화면 전환 오류 방지

관련 파일: [router.ts](src/router.ts), [vercel.json](vercel.json), [vite.config.ts](vite.config.ts), [deployment.spec.ts](tests/production/deployment.spec.ts)

이전 배포에서는 촬영 중 새 버전이 배포되면 뒤늦게 요청한 선택 화면의 과거 해시 JS 파일이 404가 되어 이동이 실패할 수 있었다.

현재는 모든 화면을 정적 import로 초기 번들에 포함한다. 촬영 완료 후 추가 화면 청크를 요청하지 않으므로 이 상황에서의 전환 실패를 방지한다. 초기 JavaScript 크기가 늘어나는 대신 촬영 흐름의 안정성을 확보한다.

HTML에는 캐시 금지를 적용하고, SPA 경로 재작성은 API와 정적 자산 경로를 제외한다. 없는 JS·CSS 요청이 HTML로 잘못 대체되는 문제를 줄인다. 보안 헤더에는 카메라 사용 출처, MIME 추측 금지와 프레임 삽입 제한 등이 포함된다.

## 16. 검증 방식과 수정 시 확인 지점

| 명령 | 확인 내용 |
| --- | --- |
| `npm run test` | 촬영 타이머·단축키, 합성·PNG, 인증·업로드·만료 등 단위 테스트 |
| `npm run build` | Vue·서버 TypeScript 검사와 운영 번들 생성 |
| `npm run test:e2e` | 브라우저에서 촬영·선택·꾸미기·저장, 화면 배치 확인 |
| `npm run test:production` | 빌드한 산출물의 배포 교체 상황 회귀 검사 |
| `npm run frames:generate` | SVG·PNG 프레임 자산 재생성 |

운영 번들 테스트는 먼저 `npm run build`를 실행한 뒤 수행한다. 촬영 이후 추가 JS·CSS 요청을 실패시키는 조건에서도 선택·꾸미기·완성 흐름이 동작하는지 확인한다.

주요 수정 시 함께 확인할 부분은 다음과 같다.

- 촬영 장수·시간 변경: 공통 설정, 자동 촬영과 단축키, 선택 화면 배치.
- 프레임 추가·수정: 슬롯 좌표, 투명 영역, 반응형 미리보기와 실제 출력.
- 출력 크기 변경: 합성 설정, 프레임 자산, 서버 PNG 검증, DPI 메타데이터.
- 보관 정책 변경: 서버 환경변수, DB 제약, 화면 안내, 서명 URL 만료와 삭제 작업.
- 인증·키 변경: 서버와 Edge 키 설정, 쿠키 서명, 기존 다운로드 토큰에 미치는 영향.

로컬 자동 테스트와 별개로 실제 기기의 카메라 권한, 휴대폰 파일 저장, 운영 업로드와 정기 삭제는 연결된 환경에서 확인해야 한다.
