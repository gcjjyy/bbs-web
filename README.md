# 도스 박물관 BBS

브라우저에서 한글 BBS에 접속하는 80×33 텔넷 터미널입니다. React와 Vite로 만든 화면이 Socket.IO를 통해 Bun 중계 서버에 연결됩니다. 서버가 BBS와 주고받는 텍스트는 EUC-KR 확장인 CP949로 처리합니다.

## 실행

Node.js 22와 Bun 1.4.4 환경에서 검증했습니다.

```sh
git clone https://github.com/gcjjyy/bbs-web.git
cd bbs-web
npm run serve
```

의존성 설치와 프런트엔드 빌드가 끝나면 [로컬 터미널](http://localhost:8199)을 엽니다. 개발할 때는 `npm run install:all`로 의존성을 설치하고 두 터미널에서 각각 `npm run dev:server`와 `npm run dev:frontend`를 실행합니다.

## 사용법

- **화면 설정**에서 VGA, ACI, HERCULES 테마와 CRT 효과를 선택합니다. 1배와 2배는 각각 640×528, 1280×1056 픽셀입니다. 화면에 맞춤 모드에서 전체화면을 켜면 창 크기에 따라 확대됩니다.
- **이전 화면**은 마우스 휠, 세로 쓸기, 상태 표시줄의 화살표, Shift+PgUp과 Shift+PgDn으로 탐색합니다. 입력하거나 현재 버튼을 누르면 실시간 화면으로 돌아갑니다. 최대 1,000행을 메모리에 보관하며 새 세션에서 초기화합니다.
- **화면 갈무리**는 현재 보이는 텍스트를 복사합니다. 마우스로 드래그하면 선택 영역만 복사할 수 있습니다. 선택 후 Ctrl+Shift+C 또는 ⌘C도 지원합니다. Ctrl+C는 BBS에 전달됩니다.
- **호스트 변경**에서 주소와 포트를 입력합니다. 별표로 브라우저에 즐겨찾기를 추가하거나 삭제합니다. 다른 호스트에 접속하거나 재접속하면 새 세션이 열립니다.
- **모바일 특수키**에서 Ctrl을 한 번 누르면 다음 키에 적용됩니다. 다시 누르면 해제됩니다.
- **ZMODEM** 전송은 BBS에서 시작합니다. 업로드는 파일 하나씩 24KiB 단위로 읽으며 4GiB 미만을 지원합니다. 수신 파일은 브라우저 메모리에 보관합니다. 크기나 위치가 맞지 않으면 재전송을 요청합니다. 구형 송신기와 호환하기 위해 데이터 CRC 불일치 시 경고와 함께 저장을 허용합니다. 60초 동안 응답이 없으면 전송을 중단합니다.

## 서버 설정

| 환경 변수 | 기본값 | 용도 |
| --- | --- | --- |
| `BBS_ADDR` / `BBS_PORT` | `bbsweb.oscc.kr` / `9000` | 처음 접속할 BBS |
| `SERVER_HOST` / `SERVER_PORT` | `0.0.0.0` / `8199` | 웹 서버 수신 주소와 포트 |
| `BBS_CONNECT_TIMEOUT_MS` | `10000` | TCP 연결 대기 시간 |
| `BBS_ALLOWED_TARGETS` | 미설정 | 미설정 시 사용자가 유효한 호스트와 포트를 직접 선택할 수 있습니다. 빈 문자열은 기본 BBS만 허용합니다. 추가 대상은 `bbs.example.org:23,other.example.org:9000`처럼 지정합니다. |

중계 서버가 사용자가 지정한 주소로 직접 TCP 연결을 엽니다. 배포 환경에 맞게 접속 범위를 설정하세요. 브라우저에서 중계 서버까지의 HTTPS와 중계 서버에서 BBS까지의 텔넷 연결은 별개입니다.

## 검증

```sh
npm run verify
```

프런트엔드 타입 검사, Vitest, Vite 빌드, Bun 서버 테스트와 타입 검사를 실행합니다. 모의 BBS는 로컬 임시 포트에서 실행됩니다. 검증용 빌드는 `frontend/build-verify/`에, `npm run build`로 만든 서비스용 빌드는 `frontend/build/`에 저장됩니다.

## 글꼴

[Neo둥근모 v1.601](https://github.com/neodgm/neodgm-webfont/tree/v1.601)와 [이야기 굵은체](https://github.com/JuwanPark/IyagiGGC/tree/c06a080657db3c2c414535f2eee85552449c03a1)를 자체 제공합니다. 글꼴과 각 라이선스는 [frontend/public/fonts](frontend/public/fonts)에 있습니다.
