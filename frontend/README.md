# BBS 터미널 프런트엔드

이 디렉터리에서 `npm ci`를 실행한 뒤 `npm run dev`로 Vite를 시작합니다. `/api`와 `/socket.io`는 8199 포트의 Bun 서버로 연결됩니다. 전체 실행 방법과 키 조작은 [프로젝트 안내](../README.md)에 있습니다.

- `npm run typecheck`로 소스와 테스트의 타입을 검사합니다.
- `npm run test:ci`로 Vitest를 한 번 실행합니다.
- `npm run build`로 서버가 제공하는 `build/`를 만듭니다.

터미널 처리는 `src/terminal/`에 있습니다. `emulation.ts`가 제어 문자를 해석하고 `screen.ts`가 셀과 스크롤 기록을 관리합니다. `render.ts`에서 화면을 그리며 스마트 마우스와 갈무리는 같은 셀 데이터를 읽습니다. 파일 전송은 `src/hooks/useZmodem.ts`와 `src/zmodem/`에서 처리합니다.
