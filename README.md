<div align="center">

<img src="resources/icon.png" width="120" alt="Manga Viewer Icon" />

# 📚 Manga Viewer

**Claude AI 번역 내장 만화책 뷰어**

[![Electron](https://img.shields.io/badge/Electron-33-47848F?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

</div>

---

## ✨ 주요 기능

| 기능 | 설명 |
|---|---|
| 📖 **다양한 포맷 지원** | CBZ · CBR · PDF · 이미지 폴더 |
| 🌐 **AI 번역** | Claude Vision API로 말풍선 자동 감지 후 한국어 직역 |
| 🎯 **정밀 버블 감지** | Canvas BFS + Wide-Bridge로 뾰족형·타원형·사각형 버블 감지 |
| 📚 **라이브러리 관리** | 시리즈 자동 그룹핑, 읽기 진행도, 메타데이터 편집 |
| 🔤 **세로쓰기 지원** | 일본 만화 縦書き 그대로 번역 텍스트 표시 |
| 👁️ **원문 비교** | Space 홀드 → 원문 보기 / 떼면 번역 복귀 |
| 📄 **PDF 뷰어** | pdfjs-dist 기반 고품질 PDF 렌더링 |
| 🌙 **다크 테마** | 완전 다크 UI, 배경색 변경 가능 |

---

## 📸 스크린샷

<div align="center">

### 라이브러리
<img src="https://github.com/user-attachments/assets/library-screenshot" width="700" alt="Library" />

### 번역 오버레이
<img src="https://github.com/user-attachments/assets/viewer-screenshot" width="700" alt="Translation Overlay" />

</div>

---

## 🚀 설치 & 실행

### 배포판 설치 (Windows)

[**⬇ Manga Viewer Setup 1.0.0.exe**](https://github.com/zzunlsj/manga_viewer/releases) 다운로드 후 실행

---

### 개발 환경 실행

```bash
# 저장소 클론
git clone https://github.com/zzunlsj/manga_viewer.git
cd manga_viewer

# 의존성 설치
npm install

# 개발 서버 실행
npm run dev
```

### 배포 빌드

```bash
# Windows 설치 파일(.exe) 생성
CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:win
# → release2/Manga Viewer Setup 1.0.0.exe
```

---

## 🌐 번역 기능 사용 방법

1. **Claude API Key 발급** → [console.anthropic.com](https://console.anthropic.com)
2. 뷰어 상단 **⚙️ 설정** → `Claude API Key` 입력
3. 만화 페이지에서 **🌐 번역** 버튼 클릭
4. 말풍선 내 일본어가 한국어로 자동 번역

| 단축키 | 기능 |
|---|---|
| `Space` 홀드 | 원문 보기 (떼면 번역으로 복귀) |
| `T` | 번역 ON/OFF 토글 |
| `O` | 원문/번역 전환 |
| `←` `→` | 페이지 이동 |
| `F` | 전체화면 |

---

## 🏗️ 기술 스택

```
Electron 33  ──  데스크탑 앱 프레임워크
React 18     ──  UI 렌더링
TypeScript 5 ──  타입 안전성
Vite / electron-vite  ──  번들러
TailwindCSS  ──  스타일링 (다크 테마)
Zustand      ──  전역 상태 관리

── 번역 엔진 ──
Claude Sonnet (claude-sonnet-4-5)   ──  번역 품질 (직역)
Canvas BFS + Wide-Bridge              ──  말풍선 자동 감지
pdfjs-dist                            ──  PDF 렌더링

── 파일 파싱 ──
unzipper      ──  CBZ / ZIP
node-unrar-js ──  CBR
pdfjs-dist    ──  PDF
```

---

## 📁 폴더 구조

```
src/
├── main/                    # Electron Main Process
│   ├── index.ts             # 앱 진입점, IPC 핸들러
│   ├── fileHandler.ts       # CBZ/CBR/PDF/폴더 파싱
│   ├── claudeApi.ts         # Claude Vision API 번역
│   └── store.ts             # 라이브러리/설정 저장
├── preload/
│   └── index.ts             # IPC 브릿지 (contextBridge)
└── renderer/src/
    ├── pages/
    │   ├── Library.tsx      # 라이브러리 메인 화면
    │   ├── Viewer.tsx       # 뷰어 (페이지 읽기)
    │   ├── SeriesDetail.tsx # 시리즈 상세
    │   └── AuthorPage.tsx   # 작가별 목록
    ├── components/
    │   ├── TranslationOverlay.tsx  # 번역 오버레이 (핵심)
    │   ├── PageView.tsx            # 페이지 렌더링
    │   ├── BottomBar.tsx           # 하단 컨트롤
    │   ├── ViewerToolbar.tsx       # 상단 툴바
    │   └── SettingsPanel.tsx       # 뷰어 설정
    ├── utils/
    │   ├── bubbleDetector.ts  # Canvas BFS 버블 감지
    │   └── pdfRenderer.ts     # PDF 페이지 렌더링
    └── store/
        ├── appStore.ts        # 라이브러리/설정 상태
        └── viewerStore.ts     # 뷰어 상태
```

---

## 💾 데이터 저장 위치

```
%APPDATA%/manga-viewer/
├── library.json      # 라이브러리 (만화 목록, 진행도)
├── settings.json     # 앱 설정 (API Key 포함)
└── translations/     # 번역 캐시 (comicId별 JSON)
```

---

## 📝 License

MIT © [zzunlsj](https://github.com/zzunlsj)
