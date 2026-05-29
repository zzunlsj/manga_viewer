# Manga Viewer

## 프로젝트 개요
CBZ/CBR/PDF/이미지 폴더를 지원하는 만화책 뷰어. Claude API를 활용한 자동 번역 기능 포함.

## 기술 스택
- **프레임워크**: Electron + Vite + React + TypeScript
- **스타일**: TailwindCSS (CSS 변수 기반 다크 테마)
- **상태 관리**: Zustand
- **라우팅**: React Router DOM (HashRouter)
- **파일 파싱**: unzipper (CBZ/ZIP), node-unrar-js (CBR), pdfjs-dist (PDF)
- **번역**: Claude API (Anthropic SDK)

## 주요 명령어
```bash
npm run dev      # 개발 서버 실행 (electron-vite dev)
npm run build    # 프로덕션 빌드
# 빌드 후 실행:
./node_modules/.bin/electron .
```

## 폴더 구조
```
src/
├── main/           # Electron Main Process
│   ├── index.ts    # 앱 진입점, IPC 핸들러
│   ├── fileHandler.ts  # CBZ/CBR/PDF 파싱
│   ├── claudeApi.ts    # Claude Vision API 번역
│   └── store.ts    # 라이브러리/설정 JSON 저장
├── preload/
│   └── index.ts    # IPC 브릿지 (contextBridge)
└── renderer/src/
    ├── pages/
    │   ├── Library.tsx  # 라이브러리 화면
    │   └── Viewer.tsx   # 뷰어 화면
    ├── components/
    │   ├── ViewerToolbar.tsx
    │   ├── PageView.tsx
    │   ├── BottomBar.tsx
    │   ├── TranslationOverlay.tsx
    │   ├── PanelZoomMode.tsx
    │   ├── SettingsPanel.tsx
    │   └── SettingsModal.tsx
    └── store/
        ├── appStore.ts   # 라이브러리/설정 상태
        └── viewerStore.ts  # 뷰어 상태
```

## 핵심 기능
- 로컬 만화책 파일 라이브러리 관리
- CBZ/ZIP (unzipper), CBR (node-unrar-js), PDF, 이미지 폴더 지원
- 한국어/일본어 인코딩 ZIP 자동 처리
- 단일/두 장 페이지 보기, 좌→우/우→좌 읽기 방향
- 스프레드 페이지 오프셋 조정
- Claude Vision API로 말풍선 감지+번역 (일본어/영어→한국어)
- 컷 확대 모드

## 데이터 저장 위치
`%APPDATA%/manga-viewer/manga-viewer/`
- `library.json` - 라이브러리
- `settings.json` - 앱 설정
- `covers/` - 표지 캐시
- `translations/` - 번역 캐시
