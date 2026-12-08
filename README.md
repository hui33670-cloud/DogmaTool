# Dogma Data Studio — Web Tool (`Tools/DogmaTool`)

GitHub Pages 같은 **정적 웹 호스팅**에서 백엔드 서버 없이 바로 실행되며, 사용자의 로컬 **`Dogma` 또는 `DataTables` 폴더를 지정**하여 밸런스 JSON을 직접 읽고·검증하고·덮어쓰는 웹 관리툴입니다.

## 주요 기능

- **로컬 폴더 지정 (`File System Access API`)**
  - `Dogma/` 프로젝트 루트 선택 시: `DataTables/static/*.json` + `DataTables/config/balance_config.json` 직접 읽기/저장, `DataTables/.backups/` 자동 백업, `Assets/Art`·`Characters` 스프라이트 썸네일 미리보기 모두 지원
  - `DataTables/` 폴더만 선택하거나 JSON 폴더만 선택해도 자동 인식
  - **이전 작업 폴더 IndexedDB 기억**: 다음 접속 시 1클릭 재연결 지원
  - **호환 모드**: Chrome/Edge 외 브라우저에서는 폴더 업로드 + JSON 다운로드 폴백 제공
- **로컬 세이브 파일(`dogma_save.json`) 편집**
  - `세이브 파일 지정`으로 `LocalLow/.../dogma_save.json` 직접 덮어쓰기 또는 파일 불러오기/다운로드 + 초기/중반/엔딩 프리셋 지원
- **저장 전 무결성 검증 & 스냅샷 백업**
  - 중복 ID, 빈 ID, `NaN`/누락 숫자, 외래키 참조 오류 시 빨간색 행/셀 강조와 함께 저장 차단

## 로컬 개발 및 빌드

```bash
cd C:\UnityProjects\Dogma\Tools\DogmaTool
npm install
npm run typecheck
npm run build
```

## GitHub Pages 배포 방법

`vite.config.ts`에 `base: "./"`가 설정되어 있어 **어느 저장소 경로에서도** 그대로 정적 배포됩니다.

1. **별도 저장소로 푸시해 배포하는 경우**:
   - `C:\UnityProjects\Dogma\Tools\DogmaTool` 폴더 내용을 새 GitHub 저장소의 `main` 브랜치에 push합니다.
   - 포함된 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)이 자동 실행됩니다.
   - GitHub 저장소 **Settings → Pages → Source**를 **GitHub Actions**로 선택하면 `https://<아이디>.github.io/<저장소명>/` 로 바로 접속할 수 있습니다.
2. **기존 저장소의 하위 폴더에서 배포하고 싶다면**:
   - 루트 `.github/workflows/`에 `working-directory: Tools/DogmaTool`로 `npm ci && npm run build` 후 `./Tools/DogmaTool/dist`를 `actions/upload-pages-artifact`로 업로드하도록 워크플로우를 추가하면 됩니다.
