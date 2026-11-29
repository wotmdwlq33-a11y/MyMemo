<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# MyMemo

태그와 검색으로 정리하는 개인 메모 앱입니다. 메모는 브라우저의 `localStorage`(`mymemo.notes` 키)에만 저장되며 서버로 전송되지 않습니다.

AI Studio에서 보기: https://ai.studio/apps/9c459aa9-28d7-4bb4-862a-d4198416aae3

## 로컬 실행

**필요 조건:** Node.js 20 이상

```bash
npm install
npm run dev      # http://localhost:3000
```

현재 앱 코드는 외부 API를 호출하지 않으므로 API 키 없이 실행됩니다.

## 스크립트

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (포트 3000) |
| `npm run lint` | TypeScript 타입 검사 (`tsc --noEmit`) |
| `npm test` | Vitest 단위 테스트 |
| `npm run build` | 프로덕션 빌드 (`dist/`) |
| `npm run preview` | 빌드 결과 미리보기 |

## 구조

- `src/App.tsx` — 화면(UI)
- `src/lib/notes.ts` — 메모 로드/저장, 태그 파싱·집계, 검색·정렬 로직
- `src/lib/notes.test.ts` — 위 로직의 단위 테스트

저장된 데이터가 손상돼 읽을 수 없으면 원본을 `mymemo.notes.corrupt-backup` 키에 보관한 뒤 빈 목록으로 시작합니다.
