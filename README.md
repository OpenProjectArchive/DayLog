# Daylog

**Make every day yours.** 할 일, 시간표, 습관, 목표, 하루 기록을 한 장에 담는 플래너입니다.
한 벌의 TypeScript 코드로 iOS, Android, 웹(설치형 PWA)에서 돌아갑니다.

## 바로 실행하기

```powershell
npm install
```

```powershell
npm run web
```

처음 화면에서 **예시 데이터로 둘러보기**를 누르면 채워진 상태로 볼 수 있습니다.
휴대폰에서 보려면 `npm start`를 실행하고 Expo Go로 QR 코드를 읽습니다. 푸시 알림과 홈 화면 위젯은 Expo Go에서 되지 않으니 아래의 개발 빌드가 필요합니다.

계정이나 서버 없이도 모든 기록이 기기에 저장됩니다. 로그인, 동기화, 친구(같이 집중하기, 함께하는 습관 포함), Claude 플래너는 Supabase를 연결하면 켜집니다.

## 서버 연결 (Supabase)

1. [supabase.com](https://supabase.com)에서 프로젝트를 만듭니다.
2. `.env.example`을 `.env.local`로 복사하고 프로젝트 URL과 publishable key를 넣습니다.
3. 데이터베이스와 함수를 올립니다.

   ```powershell
   npx supabase login
   ```
   ```powershell
   npx supabase link
   ```
   ```powershell
   npx supabase db push
   ```
   ```powershell
   npx supabase functions deploy
   ```
4. Claude API 키를 **함수 비밀값**으로 넣습니다. 대시보드의 Edge Functions → Secrets에서 이름을 `ANTHROPIC_API_KEY`로 추가하세요. 앱 코드나 `.env.local`에는 넣지 않습니다.
5. Authentication 설정
   - **Email**: 메일 템플릿(Magic Link, Confirm signup) 본문에 `{{ .Token }}`을 넣어야 6자리 코드가 전송됩니다.
   - **Google / Apple**: Providers에서 켜고 각 콘솔에서 받은 값을 넣습니다.
   - **URL Configuration**: Redirect URLs에 `daylog://**`와 웹 주소를 추가합니다.

함수가 `INVALID_JWT`로 401을 돌려주면 프로젝트가 아직 예전 JWT secret으로 서명하는 것입니다. Project Settings → JWT Keys에서 새 서명 키로 전환하세요.

플래너는 `claude-opus-5-6`을 쓰고, 한 사람당 하루 40번으로 제한됩니다(`use_ai_request`). 이 모델은 30일 데이터 보관이 필요하며, 안전 검사로 거절된 요청은 다른 Claude 모델이 이어받도록(`fallbacks`) 설정돼 있습니다.

## 앱 빌드 (EAS)

`app.json`의 `com.daylog.app`은 임시 식별자입니다. 스토어에 올리기 전에 본인 것으로 바꾸세요.

```powershell
git add -A
```
```powershell
git commit -m "Daylog"
```
```powershell
npx eas-cli init
```
```powershell
npx eas-cli build --profile development --platform android
```

빌드에는 홈 화면 위젯 "Daylog"가 함께 들어갑니다(`src/widgets`). 홈 화면을 길게 눌러 추가하고, 위젯에서 체크한 할 일은 앱을 열 때 반영됩니다.

`eas init`이 넣어 주는 project ID가 있어야 친구 푸시 알림이 등록됩니다. iOS 빌드에는 Apple Developer 계정이 필요합니다.
`.env.local`은 EAS로 올라가지 않으므로 두 값을 `npx eas-cli env:create`로도 등록하세요.

## 웹 배포 (GitHub Pages)

`main`에 올리면 `.github/workflows/deploy-web.yml`이 웹 버전을 만들어 배포합니다. 처음 한 번은 저장소의 Settings → Pages에서 Source를 **GitHub Actions**로 바꿔야 합니다.
Supabase를 연결한 뒤에는 Settings → Secrets and variables → Actions의 **Variables**에 `EXPO_PUBLIC_SUPABASE_URL`과 `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 추가하세요.

다른 곳에는 `npx expo export -p web`으로 만든 `dist/`를 올립니다. 없는 주소를 `index.html`로 보내는 설정이 필요하고, 하위 폴더에 올릴 때는 `WEB_BASE_PATH`에 그 경로(예: `/DayLog`)를 넣고 만듭니다.

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/app` | 화면과 주소 |
| `src/features` | 할 일, 캘린더, 습관, 목표, 플래너 등 기능별 화면 조각 |
| `src/components` | 하루 띠(`day-strip`), 히트맵, 버튼, 시트 같은 공용 부품 |
| `src/theme` | 색, 글자, 간격. 라이트와 다크를 따로 정의 |
| `src/lib` | 날짜, 반복, 통계, 자연어 해석, 재배치. 화면과 무관한 순수 함수 |
| `src/stores` | 기기에 저장되는 상태 |
| `src/services` | 인증, 동기화, 친구, 알림, 사진, 위젯, 기기 캘린더, AI |
| `src/widgets` | 홈 화면 위젯. 앱과 따로 실행돼서 바깥 코드를 쓸 수 없음 |
| `supabase` | 테이블과 권한 규칙, 서버 함수 |

**동기화**: 모든 변경은 기기에 먼저 저장되고 나중에 서버로 갑니다. 같은 항목을 두 기기에서 고치면 더 늦게 고친 쪽이 남습니다.
**공유**: 친구에게는 "친구 공개" 분류의 오늘 할 일만 보이고, 공유 스위치를 켜기 전에는 아무것도 나가지 않습니다. 같이 집중하기는 타이머가 돈다는 것과 끝나는 시각만, 함께하는 습관은 지킨 날만 보여 줍니다.
**사진**: 하루 기록의 사진은 줄여서 기기에 저장하고, 로그인하면 본인만 읽을 수 있는 저장소에도 올라갑니다. 친구에게는 보이지 않습니다.

## 검사

```powershell
npm test
```
```powershell
npm run typecheck
```
```powershell
npm run lint
```

`npm test`에는 실제 Postgres 엔진(PGlite)에서 권한 규칙과 동기화 충돌을 확인하는 시험이 들어 있습니다.

글꼴은 [Pretendard](https://github.com/orioncactus/pretendard)(SIL OFL 1.1)입니다.
