# Changelog

이 프로젝트의 모든 주요 변경 사항이 이 파일에 기록됩니다.

이 형식은 [Keep a Changelog 1.1](https://keepachangelog.com/ko/1.1.0/) 을 기반으로 하며,
이 프로젝트는 [Semantic Versioning 2.0.0](https://semver.org/lang/ko/) 을 따릅니다.

> ⚠️ 현재 사전 1.0 (`0.x.y`) 단계입니다. minor 버전 업데이트(`0.1 → 0.2`)에 breaking change 가 포함될 수 있습니다. 1.0 도달 시 strict semver 를 따릅니다.

## [0.3.548] - 2027-01-02

### Fixed
- 목록·표·인용·할 일로 끝나는 문서를 연 뒤 그 안을 처음 클릭하면 커서가 맨 위 제목으로 가서 글자가 제목에 입력되던 문제를 고쳤습니다. 입력 직후 실행 취소가 어긋나던 경우도 함께 고쳤습니다.

### Known limitations
- 데스크톱 Chrome에서만 확인했습니다. Safari, Firefox와 모바일 실기기는 확인하지 않았습니다.

## [0.3.547] - 2027-01-02

### Fixed
- HWP 문서를 마크다운으로 바꿀 때 표 안에 `\|`처럼 백슬래시 바로 뒤에 세로줄이 오면 칸이 둘로 나뉘고 마지막 칸이 사라지던 문제를 고쳤습니다. 백슬래시 뒤의 물결표(`~`)가 취소선으로 바뀌던 경우도 함께 고쳤으며, `C:\temp` 같은 다른 백슬래시는 원문 그대로 둡니다.

## [0.3.546] - 2026-12-26

### Added
- 개인정보처리방침, 소개, 문의 페이지를 한국어와 영어로 추가했습니다. 편집기, 도구, 가이드의 아래쪽 링크와 사이트맵에서 찾을 수 있으며 운영자, 문의 이메일, 방침 시행일을 밝힙니다.
- 한국어 도구 페이지 24개에 가상의 문서를 실제로 변환한 예시, 쓰기 좋은 상황, 한계, 자주 묻는 질문을 추가했습니다. 변환기와 입력 화면은 그대로입니다.

### Changed
- 한국어 사용 가이드 본문 9개에서 Google 애드센스 코드를 불러옵니다. 편집기, 도구, 가이드 목록, 영어 화면, 방침·소개·문의 페이지에서는 불러오지 않으며, 가이드에서 다른 화면으로 가면 새 문서로 열려 광고 코드가 따라가지 않습니다.

### Known limitations
- 실제 광고가 놓이는 위치와 모바일 실기기 화면은 확인하지 않았습니다.

## [0.3.545] - 2026-12-22

### Improved
- 영문 홈에서 마크다운 파일을 바로 선택하면 같은 화면에 제목과 표가 표시됩니다. 파일을 고르기 전에는 미리보기를 불러오지 않고, 미리보기만으로 편집기나 서버에 저장하지 않습니다.

## [0.3.544] - 2026-12-22

### Improved
- 한·영 마크다운 뷰어에서 코드 블록 안쪽을 서식 있는 제목·표로 미리본 뒤, 그 안쪽 내용만 편집용 사본으로 저장할 수 있습니다. 기본값과 .md 다운로드는 여전히 바깥 코드 표시를 포함한 원문입니다.

## [0.3.543] - 2026-12-22

### Added
- 한·영 JSON → 마크다운에서 단일 JSON 객체를 배열로 감싸지 않아도 바로 한 행으로 변환할 수 있습니다. 여러 레코드가 담긴 배열은 이전처럼 직접 선택합니다.

## [0.3.542] - 2026-12-22

### Fixed
- 마크다운 문서를 복제하는 동안 다른 문서를 선택하면 복제 완료가 더 최근 선택을 덮어쓰지 않습니다. 복사본은 문서 목록에서 열 수 있습니다.

## [0.3.541] - 2026-12-22

### Improved
- 한·영 변환 도구에서 JSONL·NDJSON을 검색해 마크다운 표 변환으로 바로 갈 수 있습니다. JSON Lines를 선택하면 해당 형식의 예제로 파일 없이 체험할 수 있습니다.

## [0.3.540] - 2026-12-22

### Added
- 한·영 JSON → 마크다운에서 JSON Lines(.jsonl·.ndjson)를 파일로 열거나 붙여넣어 표로 변환할 수 있습니다. 빈 줄을 건너뛰고, 잘못된 줄을 알려 주며, 긴 숫자와 앞자리 0을 유지합니다.

## [0.3.539] - 2026-12-22

### Added
- 한·영 JSON → 마크다운에서 500행이 넘는 배열도 시작·끝 행을 직접 선택해 잘라내거나 재업로드하지 않고 변환할 수 있습니다. 한 번에 최대 500행이며, 결과에 선택한 원본 행 범위를 표시합니다.

## [0.3.538] - 2026-12-22

### Added
- 한·영 마크다운 → TXT에서 Obsidian 속성 같은 맨 위 문서 속성 블록을 복사 결과와 TXT 파일에서 뺄 수 있습니다. 기본값은 유지이며 마크다운 입력과 원본 파일은 바뀌지 않습니다.

## [0.3.537] - 2026-12-22

### Fixed
- 한·영 마크다운 → Word에서 예전 Windows 파일을 열 때 CP949와 Windows-1252 미리보기를 파일 재선택 없이 비교할 수 있습니다. 미리보기를 적용하기 전에는 기존 입력과 Word 다운로드가 유지됩니다.

## [0.3.536] - 2026-12-22

### Added
- 한·영 CSV·TSV → 마크다운에서 스프레드시트로부터 복사한 표의 셀 경계를 직접 적용할 수 있습니다. 일반 텍스트 붙여넣기는 그대로이며, 선택하면 셀 안의 줄바꿈과 마지막 빈 셀도 보존합니다.

## [0.3.535] - 2026-12-22

### Added
- 한·영 PDF → Word·한글 변환에서 제목이나 쪽 번호만 옮겨졌다면 같은 PDF를 다시 고르지 않고 글자 인식(OCR)을 시작할 수 있습니다. 기존 변환 파일을 유지하고, 암호를 입력해 연 PDF에는 이 기능을 표시하지 않습니다.

## [0.3.534] - 2026-12-22

### Added
- 한·영 마크다운 표 → Excel에서 UTF-8로 읽히지 않는 파일을 Windows 한글(CP949)이나 서유럽 Windows(1252)로 열 수 있습니다. 선택을 취소하면 이전 입력과 변환 결과는 그대로입니다.

## [0.3.533] - 2026-12-22

### Added
- 한·영 마크다운 → PDF에서 Obsidian 속성 같은 맨 위 문서 속성 블록을 인쇄용 미리보기에서 빼거나 다시 넣을 수 있습니다. 기본값은 유지이며 입력과 원본 파일은 바뀌지 않습니다.

## [0.3.532] - 2026-12-22

### Added
- 한·영 JSON → 마크다운 표 변환에서 내려받고 다시 불러오지 않아도 편집기로 열 수 있습니다. 버튼을 눌러야 변환 결과만 이 브라우저에 저장되며 큰 표는 계속 복사하거나 내려받을 수 있습니다.

## [0.3.531] - 2026-12-22

### Changed
- 스타일 클래스 충돌을 정리하는 `tailwind-merge`를 3.7.1에서 3.7.3으로 갱신했습니다. 화면 구성이나 파일 처리 방식은 변경하지 않았습니다.

## [0.3.530] - 2026-12-21

### Fixed
- 여러 페이지로 나뉜 문서의 복제 메뉴에 전체 페이지를 복제한다는 점을 표시합니다. 복사 후에도 원본 편집 화면에 머무릅니다.

## [0.3.529] - 2026-12-21

### Fixed
- 한·영 JSON → 마크다운 표 변환에서 500행을 넘는 배열을 선택 전에 표시합니다. 다른 배열은 선택할 수 있고, 모든 배열이 한도를 넘으면 입력을 나눠 변환하는 방법을 안내합니다.

## [0.3.528] - 2026-12-21

### Added
- 한·영 JSON → 마크다운 표 변환에서 저장 전에 표를 미리 볼 수 있습니다. 첫 8행·8열만 미리 보여 주며 복사와 다운로드에는 전체 결과가 들어갑니다.

### Changed
- 개발용 Next.js ESLint 설정을 런타임과 같은 16.5.3으로 맞췄습니다.

## [0.3.527] - 2026-12-21

### Added
- 한·영 JSON → 마크다운 표 변환에서 API 응답 전체를 넣고 변환할 객체 배열을 직접 고를 수 있습니다. 다른 배열은 제외하고, 원본은 업로드하지 않습니다.

## [0.3.526] - 2026-12-21

### Added
- 한·영 JSON → 마크다운 표 변환을 추가했습니다. JSON 파일이나 붙여넣은 객체 배열에서 긴 숫자와 앞자리 0을 유지해 표를 복사하거나 `.md`로 받을 수 있습니다. 파일은 업로드하지 않습니다.

## [0.3.525] - 2026-12-21

### Added
- 한·영 마크다운 뷰어와 영문 홈 빠른 미리보기에서 입력 원문을 UTF-8 `.md` 파일로 내려받을 수 있습니다. 미리보기의 서식이나 편집기 문서 목록은 바뀌지 않습니다.

## [0.3.524] - 2026-12-21

### Added
- 한·영 Markdown → TXT 일괄 변환에서 UTF-8로 읽히지 않는 파일만 한국어 Windows(CP949) 또는 서유럽 Windows(1252) 인코딩을 골라 다시 변환할 수 있습니다. 다른 파일에 선택을 적용하지 않고, 원본은 업로드하지 않습니다.

## [0.3.523] - 2026-12-21

### Fixed
- 한·영 CSV·TSV → Excel 변환에서 줄바꿈이 있는 셀에 자동 줄 바꿈 서식을 적용합니다. 기존 줄바꿈, 앞자리 0, 빈 칸은 그대로 유지됩니다.

## [0.3.522] - 2026-12-21

### Added
- 한·영 마크다운 뷰어와 영문 홈 빠른 미리보기에서 지원되는 브라우저라면 복사한 텍스트를 버튼 한 번으로 읽어 미리 볼 수 있습니다. 기존 입력을 덮어쓰거나 자동 저장하지 않습니다.

## [0.3.521] - 2026-12-21

### Changed
- Next.js를 16.5.3으로 업데이트했습니다. 변환 도구의 사용 방법과 파일 처리 방식은 바뀌지 않습니다.

## [0.3.520] - 2026-12-21

### Added
- 한·영 변환 도구 목록과 검색에서 여러 마크다운 파일을 TXT로 변환하는 항목을 찾고 파일 선택으로 바로 이동할 수 있습니다. 단일 TXT 변환과는 별도 항목입니다.

## [0.3.519] - 2026-12-21

### Added
- 한·영 Markdown → TXT 페이지에서 최대 10개 파일을 각각 일반 텍스트로 변환하고 ZIP으로 받을 수 있습니다. 변환하지 못한 파일은 따로 표시하며 원본은 업로드하지 않습니다.

## [0.3.518] - 2026-12-21

### Fixed
- Word → Markdown 단일·일괄 변환에서 `9)`, `10)`처럼 닫는 괄호를 쓰는 단순 번호 목록이 일반 문단으로 풀리지 않도록 고쳤습니다. 시작 번호와 항목을 유지합니다.

## [0.3.517] - 2026-12-21

### Fixed
- Word → Markdown 단일·일괄 변환에서 12번처럼 번호를 다시 지정한 단순 목록의 시작 번호를 보존합니다. 중첩되거나 번호가 불분명한 목록은 기존처럼 글자를 보존합니다.

## [0.3.516] - 2026-12-21

### Added
- 한·영 Markdown 뷰어에서 편집용 사본을 저장한 뒤 목록을 거치지 않고 그 사본만 바로 열 수 있습니다. 저장만 하면 현재 편집 문서는 바뀌지 않습니다.

## [0.3.515] - 2026-12-21

### Added
- 한국어 홈과 편집기의 마크다운 붙여넣기에 클립보드 텍스트 가져오기를 추가했습니다. 버튼을 눌렀을 때만 읽고, 편집 시작을 눌러야 저장합니다. 지원하지 않거나 읽지 못한 브라우저에서는 기존 붙여넣기를 사용할 수 있습니다.

## [0.3.514] - 2026-12-21

### Added
- 한·영 Markdown → TXT 변환기에 파일을 끌어놓으면 텍스트 미리보기가 바로 열립니다. 다운로드는 직접 선택하며, 읽지 못한 파일은 이전 결과를 덮어쓰지 않습니다.

## [0.3.513] - 2026-12-21

### Added
- 한·영 Markdown → PDF 도구에 파일을 끌어놓으면 인쇄 미리보기를 바로 만듭니다. 인쇄 창은 버튼을 눌러야 열리며 읽지 못한 파일은 이전 미리보기를 덮어쓰지 않습니다.

## [0.3.512] - 2026-12-21

### Fixed
- HTML → Markdown 단일·일괄 변환에서 셀마다 문단 하나로 감싼 표를 일반 텍스트로 풀지 않고 Markdown 표로 유지합니다. 여러 문단·줄바꿈·중첩 표처럼 그대로 옮길 수 없는 경우에는 이전처럼 안내하고 글자를 보존합니다.

## [0.3.511] - 2026-12-21

### Added
- 한·영 여러 문서 → Markdown 변환에 .html·.htm을 추가했습니다. 다른 파일과 함께 변환해 개별 .md 또는 ZIP을 받을 수 있고, 읽지 못한 HTML은 해당 파일만 실패로 표시합니다.

## [0.3.510] - 2026-12-21

### Added
- 한·영 HTML → Markdown 변환기에서 .html·.htm 파일을 끌어놓아 변환하고 원본 이름을 살린 .md 파일을 받을 수 있습니다. 여러 파일이나 폴더를 놓아도 이전 결과는 유지됩니다.

## [0.3.509] - 2026-12-21

### Added
- 한·영 스캔 PDF 글자 인식에서 TXT를 내려받지 않고도 일반 텍스트를 복사할 수 있습니다. 원본 페이지 번호와 인식 실패·재확인 표시는 유지되며, 브라우저가 자동 복사를 막으면 직접 선택해 복사할 수 있습니다.

## [0.3.508] - 2026-12-21

### Fixed
- 설치한 앱에서 마크다운 파일을 직접 선택하는 중에 Finder가 앞서 누른 파일을 늦게 전달해도, 앱이 파일 선택을 가로채지 않습니다. 선택을 취소하면 파일 연결을 다시 사용할 수 있습니다.

## [0.3.507] - 2026-12-21

### Added
- 영문 홈에서 다른 페이지로 이동하지 않고 마크다운을 붙여넣거나 파일을 열어 제목과 표를 미리볼 수 있습니다. 탭 안에서만 처리하며, HTML은 선택해서 내려받을 수 있습니다.

## [0.3.506] - 2026-12-20

### Added
- 한·영 스캔 PDF에서 글자 인식을 시작하기 전 전체 페이지 수를 확인할 수 있습니다. 원본 범위를 고르기 쉬워지고, 확인 자체는 글자 인식을 실행하거나 이전 다운로드를 바꾸지 않습니다.

## [0.3.505] - 2026-12-20

### Added
- 한·영 스캔 PDF 글자 인식 결과를 서식 없는 TXT로도 받을 수 있습니다. 원본 페이지 번호와 인식 실패·재확인 표시는 유지하고, PDF를 바꾸거나 다음 인식이 실패해도 마지막 다운로드는 그대로입니다. 마크다운과 Office 변환 방식은 바뀌지 않습니다.

## [0.3.504] - 2026-12-20

### Added
- 한·영 HWP·HWPX 일괄 변환 도구에서 개인 파일 없이 한글과 영어 예제 두 개를 마크다운으로 변환하고 ZIP으로 내려받을 수 있습니다. 내 파일 선택과 결과는 그대로이며, 예제는 실제 변환 통계에서 제외합니다.

## [0.3.503] - 2026-12-20

### Added
- 한·영 PDF → 마크다운에서 페이지 범위를 먼저 선택하고 PDF를 열면, 변환하지 않아도 전체 페이지 수와 입력 가능한 끝 페이지를 확인할 수 있습니다. 파일을 바꿔도 이전 다운로드는 유지되고, 암호가 필요한 PDF는 기존 변환 절차를 따릅니다.

## [0.3.502] - 2026-12-20

### Added
- 한국어 홈과 편집기에서 붙여넣은 답변 전체가 마크다운 코드 블록으로 감싸져 있으면, 바깥 표시만 빼고 제목·표의 서식을 살릴 수 있습니다. 기본값은 원문 그대로이며, 편집 시작을 누르기 전에는 문서를 저장하지 않습니다.

## [0.3.501] - 2026-12-20

### Added
- 한·영 Markdown → Word에서 UTF-8로 읽히지 않는 서유럽 Windows(1252) 파일을 직접 다시 열 수 있습니다. 악센트와 유로 기호를 확인한 뒤 Word로 변환할 수 있고, 취소하거나 읽지 못해도 기존 입력과 다운로드는 유지합니다.

## [0.3.500] - 2026-12-20

### Fixed
- 한·영 도구 검색에서 ‘TXT와 PDF를 마크다운으로’처럼 TXT와 다른 지원 문서를 함께 찾으면 일괄 변환 도구를 안내합니다. 단일 문서·스캔 PDF·다른 출력 형식은 기존 경로를 유지합니다.

## [0.3.499] - 2026-12-20

### Added
- 한·영 여러 문서 일괄 변환에서 일반 텍스트(.txt)를 PDF·Word 등과 함께 마크다운·ZIP으로 받을 수 있습니다. TXT 안의 마크다운 기호·링크는 서식으로 해석하지 않고 글자로 유지합니다.

## [0.3.498] - 2026-12-20

### Fixed
- 한·영 HTML→마크다운 변환에서 역순 목록과 중간 번호가 바뀌는 목록의 원래 숫자를 유지합니다. 마크다운에서 자동으로 번호가 다시 매겨지지 않도록 글머리표에 원래 숫자를 표시합니다.

## [0.3.497] - 2026-12-20

### Changed
- 한·영 CSV·TSV·TXT→마크다운 변환에서 다운로드 이름에 원본 파일 이름을 사용합니다. 새로 붙여넣은 표는 기존처럼 `table.md`로 받으며, 재변환에 실패해도 이전 결과의 이름과 파일은 유지됩니다.

## [0.3.496] - 2026-12-20

### Added
- 한국어 PDF→마크다운 화면에서 파일 없이 예제 PDF의 2페이지만 변환해 미리 보고 .md로 받을 수 있습니다. 내 파일, 페이지 범위, 변환 결과는 그대로입니다.

## [0.3.495] - 2026-12-20

### Fixed
- 한·영 마크다운→일반 텍스트 변환에서 표를 최대 50열까지 변환합니다. 탭으로 열을 구분하고 빈 마지막 칸과 앞자리 0을 보존하며, PDF 인쇄 한도는 그대로입니다.

## [0.3.494] - 2026-12-20

### Fixed
- 앱으로 열 때 마크다운 파일이 전달되지 않으면 안내에서 파일 선택 창을 한 번에 열 수 있습니다. 선택을 취소하면 안내가 남고, 파일을 고르면 기존 미리보기를 거쳐 확인한 뒤에만 저장합니다.

## [0.3.493] - 2026-12-20

### Changed
- 한국어 첫 화면에서 파일 없이 시작하는 마크다운 붙여넣기를 글자 추출 도구 위로 옮기고 터치 영역을 넓혔습니다. 문서는 편집 시작을 누를 때만 현재 브라우저에 저장됩니다.

## [0.3.492] - 2026-12-20

### Fixed
- 한·영 PowerPoint→마크다운 변환에서 `12)`처럼 괄호형 숫자 목록도 시작 번호와 순서를 유지합니다. 독립된 텍스트 상자는 목록을 분리하며, 혼합·중첩 번호는 이전과 같이 본문만 보존합니다.

## [0.3.491] - 2026-12-20

### Added
- 한·영 한글 뷰어에서 내 HWP·HWPX의 현재 본문을 내려받거나 다시 열지 않고 편집기로 보낼 수 있습니다. 버튼을 누를 때만 마크다운 사본을 이 브라우저에 저장하며, 예제·읽기 전용 표·이전 결과는 편집기로 보내지 않습니다.

## [0.3.490] - 2026-12-20

### Fixed
- 한·영 LibreOffice Writer(.odt) 변환에서 7처럼 1이 아닌 번호로 시작하는 기본 목록도 마크다운에 시작 번호를 유지합니다. 이어지거나 중첩된 복잡한 목록은 기존처럼 일반 텍스트로 표시합니다.

## [0.3.489] - 2026-12-20

### Fixed
- 한·영 Markdown 뷰어에서 기존 20열을 넘는 표를 최대 50열까지 가로로 스크롤해 읽을 수 있습니다. 문서 크기 제한과 별도 PDF 인쇄 도구의 제한은 유지합니다.

## [0.3.488] - 2026-12-20

### Added
- 한·영 HTML 마크다운 변환기에서 인코딩 표식(BOM)이 있는 UTF-16 .html·.htm 파일도 다시 저장할 필요 없이 브라우저에서 바로 변환합니다. 손상된 파일이 들어오면 앞서 변환한 결과와 다운로드를 유지합니다.

## [0.3.487] - 2026-12-20

### Added
- 영문 CSV·TSV 마크다운 변환기에서 현재 결과를 내려받아 다시 가져오지 않고 한국어 편집기로 열 수 있습니다. 버튼을 누를 때만 이 브라우저에 새 문서로 저장하며, 셀 줄바꿈을 보존한 표는 .md 다운로드를 사용합니다.

## [0.3.486] - 2026-12-20

### Added
- 한·영 이미지 글자 추출 도구에서 내 이미지의 현재 인식 결과를 내려받아 다시 가져오지 않고 한국어 편집기로 열 수 있습니다. 버튼을 누를 때만 인식한 글자를 이 브라우저에 저장하며, 예제나 이전 결과는 열지 않습니다.

## [0.3.485] - 2026-12-20

### Fixed
- 한·영 CSV·TSV 마크다운 변환기에서 한 행만 입력해도 기본 머리글 옵션 때문에 실패하지 않습니다. 입력한 행은 데이터로 유지하고 열 번호를 붙입니다.

## [0.3.484] - 2026-12-20

### Added
- 한·영 이미지 글자 추출 도구에서 파일 없이 한글·영문 예제 이미지로 실제 OCR을 체험하고 결과를 복사하거나 다운로드할 수 있습니다. 예제는 실제 파일 인식 성과에 포함하지 않습니다.

## [0.3.483] - 2026-12-20

### Added
- 한·영 이미지 글자 추출 도구에서 지원 브라우저의 붙여넣기 버튼으로 복사한 이미지를 선택할 수 있습니다. 버튼을 눌렀을 때만 이미지를 읽고, 글자 인식은 따로 시작합니다. 권한이 없으면 단축키나 파일 선택을 그대로 사용할 수 있습니다.

## [0.3.482] - 2026-12-19

### Added
- 한국어·영어 LibreOffice Writer (.odt) 변환기에서 현재 마크다운 결과를 편집기로 바로 열 수 있습니다. 직접 열기를 누를 때만 변환 결과를 브라우저에 저장하고, 예제나 이전 결과는 열지 않습니다.

## [0.3.481] - 2026-12-19

### Fixed
- 한국어·영어 PowerPoint → 마크다운 변환기에서 바로 연 문서에도 그림·차트가 빠진 원본 슬라이드 번호와 이미지 글자 추출 경로를 표시합니다. 안내는 편집기에만 표시되며 저장·다운로드한 마크다운은 바뀌지 않습니다.

## [0.3.480] - 2026-12-19

### Added
- 영어 PowerPoint → 마크다운 변환기에서 실제 파일의 현재 결과를 한국어 편집기로 바로 열 수 있습니다. 직접 열기를 누를 때만 선택한 발표자 노트를 포함한 결과를 브라우저에 저장하며, 예제나 이전 결과는 바로 열지 않습니다.

## [0.3.479] - 2026-12-19

### Added
- 한·영 LibreOffice Calc(.ods) → 마크다운 변환기의 현재 시트 결과를 다시 가져오지 않고 편집기에서 열 수 있습니다. 직접 열기를 누를 때만 결과를 현재 브라우저에 저장하고, 실패한 새 파일이나 변경된 시트·범위에 대해 이전 결과를 새 문서로 열지 않습니다. 이전 .md 다운로드와 여러 시트 ZIP은 유지됩니다.

## [0.3.478] - 2026-12-19

### Added
- 한·영 마크다운 뷰어에서 제목·목록·표 등 미리보기 본문을 HTML 소스 코드로 복사할 수 있습니다. 링크와 이미지는 글자로 남으며, 기존 오프라인용 HTML 다운로드도 그대로 제공됩니다.

## [0.3.477] - 2026-12-19

### Added
- 한·영 HTML → 마크다운 변환기에서 결과를 다시 가져오지 않고 편집기에서 열 수 있습니다. 직접 열기를 누른 경우만 Markdown 결과를 현재 브라우저에 새 문서로 저장하며, 이전 결과도 계속 복사하거나 다운로드할 수 있습니다.

## [0.3.476] - 2026-12-19

### Added
- 한·영 HTML → 마크다운 변환기에서 UTF-8 .html·.htm 파일(최대 256 KiB)을 바로 선택해 변환할 수 있습니다. 파일을 업로드하지 않으며, 읽기에 실패해도 붙여넣은 내용과 이전 결과는 그대로 유지합니다.

## [0.3.475] - 2026-12-19

### Added
- 한국어·영어 HTML → 마크다운 변환기를 추가했습니다. 붙여넣은 HTML 소스의 제목, 목록, 코드, 기본 표를 브라우저에서 변환해 복사하거나 .md로 받을 수 있습니다. 주소를 가져오거나 원본 HTML을 렌더링하지 않습니다.

## [0.3.474] - 2026-12-19

### Added
- 영어 Word → 마크다운에서도 .md 파일을 다시 올리지 않고 결과를 한국어 편집기에서 바로 열 수 있습니다. 직접 열기를 선택할 때만 현재 브라우저에 저장하며, 표 셀 줄바꿈을 보존한 결과는 다운로드로 유지합니다.

## [0.3.473] - 2026-12-19

### Fixed
- Markdown → Word에서 머리글보다 셀이 많은 표를 잘라내지 않고 편집 가능한 원문으로 보존합니다. 정상 표는 계속 Word 표로 변환됩니다.

## [0.3.472] - 2026-12-19

### Added
- 영어 PDF → 마크다운에서도 텍스트 추출 결과를 내려받지 않고 한국어 편집기에서 바로 열 수 있습니다. 글자를 읽지 못한 페이지가 남은 경우에는 OCR을 안내하고, 기존 복사와 다운로드는 유지합니다.

## [0.3.471] - 2026-12-19

### Added
- 영어 PDF OCR 결과를 다시 내려받을 필요 없이 브라우저에 마크다운으로 저장하고 한국어 편집기에서 열 수 있습니다. 저장 전에 편집기 언어를 안내하며 원본 PDF나 앞서 만든 결과는 변경하지 않습니다.

## [0.3.470] - 2026-12-19

### Fixed

- 한국어·영어 Markdown → PowerPoint에서 체크 상태와 할 일 내용이 같은 줄에 유지됩니다. 중첩 목록과 번호가 붙은 할 일도 편집 가능한 .pptx에 반영됩니다.

## [0.3.469] - 2026-12-19

### Fixed
- 마크다운 → TXT에서 목록 안의 인용문은 문단을 나누고, 표는 행과 열을 구분해 내보냅니다. 표 마지막 열이 비어 있어도 열 구분을 유지합니다.

## [0.3.468] - 2026-12-19

### Fixed
- Excel → 마크다운에서 한 행짜리 시트나 한 행·한 셀 범위를 변환할 때, 첫 행을 제목으로 쓰도록 설정해도 그 행을 데이터로 보존하고 기본 열 이름을 붙입니다. 여러 행을 변환할 때의 제목 설정은 그대로입니다.

## [0.3.467] - 2026-12-19

### Fixed
- Calc ODS → 마크다운에서 여러 시트를 ZIP으로 내보낼 때, 첫 행을 제목으로 쓰도록 설정해도 한 행뿐인 시트는 데이터로 보존합니다. 다른 시트의 제목은 그대로 유지하고, 보존한 시트는 결과에 표시합니다.

## [0.3.466] - 2026-12-19

### Fixed
- 한국어·영어 Markdown → PowerPoint에서 UTF-8로 읽히지 않는 서유럽 Windows 파일을 Windows-1252로 열 수 있습니다. 변환 전에 본문을 확인할 수 있고, 선택을 취소하거나 읽지 못해도 이전 초안과 다운로드는 유지합니다.

## [0.3.465] - 2026-12-19

### Fixed
- Excel → 마크다운에서 수식의 저장된 숫자 결과에도 선택한 앞자리 0과 날짜 서식을 적용합니다. 수식을 다시 계산하지 않고 저장값이 없는 셀은 비워 둡니다.

## [0.3.464] - 2026-12-19

### Added
- 한국어·영어 Markdown → PowerPoint에서 파일 없이 예제 슬라이드 3장을 만들고 편집 가능한 .pptx로 받을 수 있습니다.

## [0.3.463] - 2026-12-19

### Added
- 한국어 PDF → 마크다운의 글자 인식 결과를 같은 화면에서 편집기로 바로 열 수 있습니다. 읽어낸 페이지만 현재 브라우저에 저장하며, 앞서 변환한 내용과 섞지 않습니다.

## [0.3.462] - 2026-12-19

### Added
- 한국어 스캔 PDF → 마크다운에서 인식이 완료된 페이지를 파일 다운로드나 복사 없이 편집기에서 열 수 있습니다. 직접 선택할 때만 현재 브라우저에 마크다운 문서를 저장합니다.

## [0.3.461] - 2026-12-18

### Fixed
- 새 스캔 PDF에 확인이 필요한 페이지가 있으면 이미 만든 이전 Word·한글 파일을 별도로 다시 받을 수 있습니다. 새 PDF는 확인을 마치기 전까지 Office 파일을 만들지 않습니다.

## [0.3.460] - 2026-12-18

### Fixed
- 스캔 PDF 글자 인식에서 새 작업이 실패하거나 취소돼도 직전 결과의 Word·한글 파일을 다시 받을 수 있습니다. 새 결과가 준비되면 다운로드도 새 결과 기준으로 바뀝니다.

## [0.3.459] - 2026-12-18

### Improved
- 영문 도구 검색에서 `OCR to Word`를 입력하면 사진·스크린샷과 스캔 PDF 중 원본 유형을 골라 편집 가능한 Word로 이어갈 수 있습니다. 원본 배치는 복원하지 않으며, 스캔 PDF는 확인이 필요한 페이지가 없어야 Word로 받을 수 있습니다.

## [0.3.458] - 2026-12-18

### Improved
- 영문 도구 검색에서 사진·스크린샷의 글자를 편집 가능한 Word로 바꾸려는 검색이 이미지 OCR 도구로 연결됩니다. Word에는 인식한 글자만 담기며 이미지나 원래 배치는 복원하지 않습니다.

## [0.3.457] - 2026-12-18

### Added
- 한국어와 영어 한글→Word 변환기에서 내 파일을 고르지 않아도 회의록 예제로 실제 Word (.docx) 파일을 만들어 내려받을 수 있습니다. 예제는 일반 변환 통계에 포함하지 않습니다.

## [0.3.456] - 2026-12-18

### Improved
- 한국어 도구 찾기에서 ‘챗GPT 답변을 TXT로 저장’ 같은 검색어로 붙여넣기 기반의 일반 텍스트 변환기를 찾을 수 있습니다. 대화 기록이나 계정을 가져오지 않습니다.

## [0.3.455] - 2026-12-18

### Improved
- 영문 홈에서 ‘ChatGPT answer to plain text’처럼 검색하면 복사한 마크다운을 붙여넣어 일반 텍스트로 변환하고 TXT로 받을 수 있는 도구로 연결됩니다. 채팅 기록이나 계정을 가져오지 않습니다.

## [0.3.454] - 2026-12-18

### Fixed
- 한·영 마크다운 → TXT 도구에서 파일 내용을 모두 지우거나 새 글로 통째로 붙여넣으면 이전 파일명이 새 결과에 붙지 않습니다. 일부만 편집할 때는 파일명을 유지합니다.

## [0.3.453] - 2026-12-18

### Added
- 한·영 마크다운 → 일반 텍스트 도구에서 개인 파일 없이 제목·목록·표가 담긴 예제로 변환과 기본/Windows용 TXT 다운로드를 체험할 수 있습니다.

## [0.3.452] - 2026-12-18

### Fixed
- 한·영 PDF → 마크다운 도구에서 새 PDF를 선택하면 이전 파일의 페이지 범위를 넘겨받지 않고 1페이지부터 다시 지정합니다. 페이지 범위 모드에서는 파일 선택만으로 변환하지 않으며 이전 다운로드도 유지합니다.

## [0.3.451] - 2026-12-18

### Added
- 한·영 Calc → 마크다운 도구에서 파일을 고르지 않고 두 시트가 있는 예제로 개별 마크다운과 ZIP 다운로드를 체험할 수 있습니다.

## [0.3.450] - 2026-12-18

### Fixed
- 사이드바 검색에서 한글 자모나 악센트가 다르게 저장된 제목과 본문 미리보기도 같은 글자로 찾을 수 있습니다. 저장된 문서 이름과 원문은 바뀌지 않습니다.

## [0.3.449] - 2026-12-18

### Changed
- 한·영 마크다운 표 → 엑셀 도구에서 파일로 가져온 표를 다운로드하면 전체 엑셀 파일과 선택한 시트 파일에 원본 파일의 이름이 반영됩니다. 다음 파일을 선택해도 이전 결과의 이름은 바뀌지 않습니다.

## [0.3.448] - 2026-12-18

### Changed
- 사이드바 문서 목록은 처음 100개를 표시하고 ‘문서 더 보기’에서 100개씩 펼칩니다. 검색은 이전과 같은 범위에서 작동하며, 현재 열린 문서는 첫 목록 밖에 있어도 표시됩니다.

## [0.3.447] - 2026-12-18

### Added
- 한·영 PDF → 마크다운 도구에서 25 MB를 넘는 PDF를 선택하면 최대 100 MB까지 열 수 있는 편집기의 PDF 보기를 안내합니다. 이 경로는 열기 암호가 없고 선택 가능한 텍스트가 있는 PDF에 적합합니다. 새 탭에서 다시 선택하기 전에는 파일을 저장하지 않으며 이전 변환 결과도 그대로 남습니다.

## [0.3.446] - 2026-12-18

### Fixed
- 편집기에서 PDF를 열 때 텍스트 복사가 허용되지 않으면 원본 보기는 유지하고, 미리보기용 텍스트 저장과 전체·범위 마크다운 변환을 하지 않습니다.

## [0.3.445] - 2026-12-18

### Added
- 홈과 편집기의 마크다운 가져오기에서 UTF-8로 열리지 않는 Windows-1252 파일을 선택해 미리 본 뒤 편집용으로 가져올 수 있습니다. 원본은 바뀌지 않고 확인을 누르기 전에는 저장하지 않습니다.

## [0.3.444] - 2026-12-18

### Added
- 한·영 도구 검색에서 Marp 초안을 편집 가능한 PowerPoint로 바꾸는 도구를 찾을 수 있습니다. 초안에 YAML 설정이 있으면 버튼 한 번으로 YAML을 제외하고 구분선에 맞춰 슬라이드를 나눕니다. Marp 테마나 배치는 가져오지 않습니다.

## [0.3.443] - 2026-12-18

### Fixed
- 마크다운 표 바로 뒤에 3번처럼 1 이외의 번호로 시작하는 목록을 썼을 때, 목록이 표의 행으로 합쳐지지 않고 시작 번호와 함께 분리됩니다. 마크다운 파서 Marked를 18.4.2로 업데이트했습니다.

## [0.3.442] - 2026-12-18

### Added
- 마크다운 뷰어와 PDF 인쇄 도구에서 UTF-8로 열리지 않는 서유럽 Windows(Windows-1252) 파일을 직접 선택해 읽을 수 있습니다. 악센트와 유로 기호를 보존하며, 취소하거나 읽지 못한 경우 이전 미리보기는 그대로입니다.

## [0.3.441] - 2026-12-17

### Security
- Next.js와 eslint-config-next를 16.5.2로 업데이트해 Next.js 공식 보안 패치를 반영합니다.

## [0.3.440] - 2026-12-17

### Added
- 마크다운 → PowerPoint에서 문서 맨 위 YAML 설정을 슬라이드에서 제외할 수 있습니다. 원본은 그대로이고 본문 구분선과 코드 블록은 기존대로 처리합니다.

## [0.3.439] - 2026-12-17

### Fixed
- CSV·텍스트를 엑셀로 바꿀 때 세로줄(|)로 나뉜 표를 자동 감지가 한 열로 저장하지 않고, 구분 방식을 확인하도록 안내합니다.

## [0.3.438] - 2026-12-17

### Added
- Word를 마크다운으로 변환한 뒤 링크나 표 줄바꿈 옵션을 바꾸면 파일을 다시 선택하지 않고 같은 문서를 변환할 수 있습니다. 새 결과가 준비될 때까지 이전 다운로드를 유지합니다.

## [0.3.437] - 2026-12-17

### Fixed
- 영어 홈에서 Word를 마크다운으로 변환하면서 HTTPS 링크를 유지하는 방법을 찾으면, 해당 옵션이 있는 단일 파일 변환기를 안내합니다.

## [0.3.436] - 2026-12-17

### Fixed
- 암호가 있는 PDF를 마크다운으로 변환할 때 암호 입력창을 닫지 않고 시작·끝 페이지를 고칠 수 있습니다. 수정한 범위만 변환하며 이전 다운로드는 유지됩니다.

## [0.3.435] - 2026-12-17

### Fixed
- 암호로 잠긴 PDF를 마크다운으로 변환할 때 두 단 읽기 옵션을 바꿔도 암호 입력창과 선택한 페이지가 유지됩니다. 이전 다운로드도 다시 받을 수 있습니다.

## [0.3.434] - 2026-12-17

### Added
- 한글 뷰어에서 내 HWP·HWPX 파일을 올리거나 고르지 않고도 예제의 본문과 표를 열어 PDF 저장을 체험할 수 있습니다. 한국어·영어 예제를 제공합니다.

## [0.3.433] - 2026-12-17

### Added
- 마크다운으로 PowerPoint를 만들 때 UTF-8로 읽히지 않는 한국어 Windows 파일을 CP949로 열 수 있습니다. 인코딩 선택을 취소하면 기존 초안과 다운로드를 유지합니다.

## [0.3.432] - 2026-12-17

### Fixed
- 설치한 Chrome 앱의 마크다운 파일 열기를 일반 홈 실행과 구분합니다. 파일이 전달되지 않으면 직접 선택할 수 있고, 늦게 도착하면 자동으로 미리보기를 엽니다.

## [0.3.431] - 2026-12-17

### Added
- Chrome에 설치한 MDView 웹 앱이 운영체제의 연결 프로그램으로 .md와 .markdown 파일을 받을 수 있습니다. 미리보기에서 확인한 뒤에만 브라우저에 사본을 저장하며, 원본을 덮어쓰거나 업로드하지 않습니다.

## [0.3.430] - 2026-12-17

### Added
- Word를 마크다운으로 변환할 때 본문 문단의 단순 HTTPS 링크를 유지할 수 있습니다. 기본값은 기존처럼 링크 글자만 남기며, 변환 중 주소에 접속하지 않습니다.

## [0.3.429] - 2026-12-17

### Added
- PDF를 Word 또는 한글로 변환할 때, 논문 등 두 단 문서의 글을 왼쪽 단부터 읽는 옵션을 추가했습니다. 단 배치는 복원하지 않으며 구분이 불분명한 페이지는 기존 순서를 유지합니다.

## [0.3.428] - 2026-12-17

### Fixed
- 영어 도구 검색에서 “CSV to Excel without losing leading zeros”처럼 코드의 앞자리 0을 유지하려는 검색을 엑셀 변환기로 연결합니다.

## [0.3.427] - 2026-12-17

### Fixed
- 한글·이모지가 들어간 긴 CSV·TSV·TXT 파일명도 엑셀로 변환한 뒤 .xlsx로 다운로드할 수 있도록 파일명 길이를 줄입니다. 원본과 셀 내용은 그대로입니다.

## [0.3.426] - 2026-12-17

### Added
- 한국어·영어 CSV → 엑셀 변환기에서 파일 없이 예제를 변환하고 실제 .xlsx를 받을 수 있습니다. 앞자리 0, 쉼표가 든 셀, 빈 셀이 어떻게 저장되는지 확인할 수 있습니다.

## [0.3.425] - 2026-12-17

### Added
- Word를 마크다운으로 변환할 때 단순 표 셀 안의 줄바꿈을 .md 다운로드에 유지할 수 있습니다. 기존 변환과 편집기 열기는 기본값에서 그대로 작동합니다.

## [0.3.424] - 2026-12-17

### Added
- 여러 마크다운을 Word로 변환할 때 HTTPS 링크를 클릭할 수 있게 유지하는 옵션을 추가했습니다. 기본값은 꺼짐이고, 상대 경로나 로컬 파일 링크는 옮기지 않습니다.

## [0.3.423] - 2026-12-17

### Fixed
- 한글·이모지 등으로 된 긴 파일명의 마크다운을 PowerPoint로 바꿀 때, 파일명을 안전한 길이로 줄이고 .pptx 확장자를 유지해 다운로드가 실패하지 않도록 했습니다.

## [0.3.422] - 2026-12-17

### Fixed
- 영어 홈에서 “open HWP on Mac”, “HWPX viewer for iPhone”처럼 검색하면 설치 없이 읽을 수 있는 HWP·HWPX 뷰어를 찾을 수 있습니다.

## [0.3.421] - 2026-12-17

### Fixed
- PowerPoint를 마크다운으로 변환할 때 표 셀의 여러 줄이 공백으로 합쳐지지 않고 같은 셀 안에서 구분됩니다.

## [0.3.420] - 2026-12-17

### Added
- PowerPoint→마크다운 변환을 파일 없이 체험할 수 있습니다. 한국어·영어 도구에서 제목과 표가 담긴 예제를 변환하고 .md 파일을 받을 수 있습니다.

## [0.3.419] - 2026-12-17

### Added
- Calc(.ods)에서 B2:D10처럼 원하는 셀 범위만 선택해 마크다운으로 다운로드할 수 있습니다. 선택 범위 안의 빈 셀을 유지하며 여러 시트 ZIP은 기존대로 전체 시트를 변환합니다.

## [0.3.418] - 2026-12-17

### Added
- 마크다운을 일반 텍스트로 변환할 때 UTF-8로 읽히지 않는 파일을 한국어 Windows(CP949) 또는 서유럽 Windows(1252)로 직접 선택해 열 수 있습니다. 이전 다운로드와 원본 파일은 유지합니다.

## [0.3.417] - 2026-12-16

### Fixed
- 여러 한글 파일을 마크다운으로 변환할 때 다시 파일을 선택하거나 변환에 실패·취소해도 이전 ZIP과 개별 다운로드를 유지합니다.

## [0.3.416] - 2026-12-16

### Added
- Word→한글 변환을 파일 없이 체험할 수 있습니다. 예제 Word의 제목과 표가 담긴 편집 가능한 .hwpx를 다운로드할 수 있습니다.

## [0.3.415] - 2026-12-16

### Added
- 마크다운 표를 엑셀로 바꿀 때 칸이 적은 행의 오른쪽을 빈 셀로 채울 수 있습니다. 원문은 바뀌지 않으며 칸이 넘치는 행은 잘라내지 않습니다.

## [0.3.414] - 2026-12-16

### Fixed
- 긴 한글 PowerPoint 파일명도 마크다운 다운로드에서 슬라이드 범위와 발표자 노트 포함 표시, .md 확장자가 남도록 정리합니다.

## [0.3.413] - 2026-12-16

### Added
- PDF 일괄 변환에서 PDF 여러 개를 끌어놓은 뒤 마크다운·Word·HWPX로 변환할 수 있습니다. 폴더나 형식·용량이 맞지 않는 파일만 놓아도 이전 결과는 유지됩니다.

## [0.3.412] - 2026-12-16

### Fixed
- Word 일괄 변환과 여러 형식 혼합 변환에서 Word의 단순 숫자 목록도 시작 번호와 항목 순서를 유지합니다. ZIP에서도 부분 변환 파일이 구분되며, 한 파일로 합친 마크다운에는 부분 변환 파일이 포함되지 않습니다.

## [0.3.411] - 2026-12-16

### Fixed
- Word 파일 하나를 마크다운으로 변환할 때 단순 숫자 목록의 시작 번호와 항목 순서를 유지합니다. 중첩되거나 번호를 확실히 계산할 수 없는 목록은 기존처럼 본문 텍스트로 보존합니다.

## [0.3.410] - 2026-12-16

### Fixed
- ‘아이폰에서 HWP 열기’, ‘설치 없이 HWPX 열기’, ‘한글 문서 PDF로 저장’ 같은 검색어는 관련 없는 변환기 대신 브라우저 한글 뷰어로 안내합니다.

## [0.3.409] - 2026-12-16

### Fixed
- Writer/Web 서식 파일(.oth)은 확장자를 바꾸지 않고도 한국어·영어 단일 및 혼합 일괄 변환에서 복구 방법을 확인할 수 있습니다. 서식 파일 자체는 변환하지 않으며 이전 마크다운과 다른 문서의 ZIP은 그대로 받을 수 있습니다.

## [0.3.408] - 2026-12-16

### Fixed
- 한국어·영어 혼합 일괄 변환에서 Writer/Web 파일을 구분하고, 해당 파일만 Word 복사본으로 다시 변환할 수 있도록 안내합니다. 변환에 성공한 다른 문서의 ZIP은 그대로 받을 수 있습니다.

## [0.3.407] - 2026-12-16

### Fixed
- 한국어·영어 ODT 변환기에서 일반 .odt와 Writer/Web 서식 파일을 구분합니다. Writer/Web 파일이라면 Word 복사본으로 변환하는 방법을 안내하고, 이전 .md 다운로드는 그대로 유지합니다.

## [0.3.406] - 2026-12-16

### Added
- 한국어 도구 검색에서 ‘PDF 2~3페이지만 워드로’처럼 입력하면 페이지 범위를 지정할 수 있는 Word·한글 HWPX·마크다운 변환기로 안내합니다.

## [0.3.405] - 2026-12-16

### Fixed
- 한국어·영어 Markdown → HWPX 일괄 변환에서 새로 고른 파일이 개수나 전체 용량 제한을 넘더라도 기존 선택과 변환 결과(개별 파일·ZIP)를 유지합니다.

## [0.3.404] - 2026-12-16

### Added
- 한국어·영어 Markdown → 한글 HWPX 도구에서 붙여넣은 문서의 변환이 끝나면 주소만 즐겨찾기에 저장할 수 있습니다. 입력이나 변환 파일은 저장하지 않습니다.

## [Unreleased]

### Documentation
- Send English README visitors directly to the English HWPX, spreadsheet, mixed-file and PDF tools, and label Korean editor and guide links separately. No converter or version change.
- Link directly to the Korean and English LibreOffice/OpenOffice Writer and Calc converters from the README files. Converter behavior and version are unchanged.

## [0.3.403] - 2026-12-16

### Added
- After opening an HWP or HWPX file from the editor homepage, preview the converted Markdown text before deciding to download or save an editable copy. For long documents, the expandable preview is shortened; the download and saved copy still contain the full conversion.

## [0.3.402] - 2026-12-16

### Fixed
- Find in Markdown and Hancom previews treats composed and decomposed Korean and accented letters as the same text. Matches highlight the original characters across inline formatting without rewriting the document.

## [0.3.401] - 2026-12-16

### Added
- Try the Korean or English ODT to Markdown converter without a file using a built-in Writer sample with a heading, list and table. The sample is labeled, its source and Markdown are downloadable, and choosing your own file still uses the same local converter.

## [0.3.400] - 2026-12-16

### Fixed
- PDF to Word and PDF to HWPX now start same-file OCR at the first consecutive pages without selectable text, including within a manually selected range. Partial Markdown and earlier Office downloads are preserved.

## [0.3.399] - 2026-12-16

### Fixed
- Replacing a selection with copied spreadsheet text in CSV to Excel no longer leaves stray characters after Windows-style line breaks. The copied-cell alternative and previous download stay available.

## [0.3.398] - 2026-12-16

### Fixed
- English tool search now routes requests for selected pages of a text PDF to the single-file Markdown, Word, or HWPX converter. The page range is chosen in the converter.

## [0.3.397] - 2026-12-15

### Fixed
- When a text PDF has pages without extractable text, the same-file OCR setup starts at the first missing-text page rather than the first PDF page. The suggested range can be edited and the earlier Markdown result is unchanged.

## [0.3.396] - 2026-12-15

### Fixed
- Keep Quick Open and its “show more documents” control reachable on short screens. The results scroll within the dialog without hiding search or navigation controls.

## [0.3.395] - 2026-12-15

### Fixed
- Offer a one-click vertical-bar delimiter choice in CSV to Markdown and CSV to Excel when comma parsing fails and a vertical-bar table fits. The source preview and previous download remain available; no delimiter is selected automatically.

## [0.3.394] - 2026-12-15

### Added
- CSV, TSV, and TXT table converters to Markdown or XLSX can explicitly retry Western European Windows-1252 files after a failed UTF-8 read. Preview the decoded text before converting; no encoding is guessed.

## [0.3.393] - 2026-12-15

### Fixed
- Protect unsaved input when closing the paste-as-new-document dialog. Users can keep editing or explicitly discard the draft without changing the active document.

## [0.3.392] - 2026-12-15

### Added
- English batch PDF to Hancom HWPX: convert up to ten PDFs with selectable text locally and download individual editable files or a ZIP. Per-file failures and recovery Markdown remain separate. English search distinguishes batch, single-file, and scanned-PDF tasks.

## [0.3.391] - 2026-12-15

### Added
- Drop one Calc .ods workbook into the Korean or English ODS-to-Markdown tool. Invalid drops keep the selected sheets and earlier Markdown or ZIP downloads.

## [0.3.390] - 2026-12-15

### Fixed
- Quick Open finds canonically equivalent Korean titles (and accented Latin titles) even when an imported filename stores decomposed characters. Stored titles, document IDs, and content are unchanged.

## [0.3.389] - 2026-12-15

### Improved
- Quick Open initially displays up to 50 documents instead of rendering the entire library. Title search still scans all local documents, and the next results remain available via More and arrow keys.

## [0.3.388] - 2026-12-15

### Added
- Drop a single Markdown file directly into the Korean or English Markdown-to-TXT converter. Invalid files, multiple files, and folders leave the current input and both previous downloads intact.

## [0.3.387] - 2026-12-15

### Fixed
- English tool search now finds the local Markdown-to-text converter for explicit Windows-compatible TXT, UTF-8 BOM, and CRLF text requests without implying UTF-16 or CP949 output.

## [0.3.386] - 2026-12-15

### Fixed
- Korean conversion search now follows the direction in natural requests like “한글 파일을 PDF로 저장하기”. It stops offering reverse tools for unsupported requests such as Word to PDF.

## [0.3.385] - 2026-12-15

### Added
- The Korean and English Markdown-to-text converter now offers an optional Windows-compatible TXT download with a UTF-8 BOM and CRLF line endings. Standard TXT and copied text remain unchanged.

## [0.3.384] - 2026-12-15

### Added
- Replace a failed or partial Calc ODS or Excel XLSX workbook with one reviewed Markdown file in a Korean or English mixed conversion. The remaining file selections stay in place; an invalid replacement preserves the previous results.

## [0.3.383] - 2026-12-15

### Added
- Drop one LibreOffice Writer ODT file into the Korean or English single-file Markdown converter. Invalid drops leave the previous result available; the mobile file picker and local processing are unchanged.

## [0.3.382] - 2026-12-15

### Added
- Convert LibreOffice Calc ODS alongside other files in the Korean and English mixed Markdown tool. Visible sheets get their own headings in one Markdown file per workbook; hidden sheets are not included, and unsupported sheets are reported as partial results.

## [0.3.381] - 2026-12-15

### Added
- Save the mixed-file Markdown tool from a successful own-file conversion. Saved Korean tools open directly from the welcome screen, and saved English tools appear above search. Favorites contain tool addresses only, not converted documents.

## [0.3.380] - 2026-12-15

### Added
- Korean and English CSV-to-Excel paste can use a copied HTML table's cell structure as an explicit alternative to plain paste, preserving leading zeros, blank cells and line breaks as text without carrying over formatting or links.

## [0.3.379] - 2026-12-15

### Added
- PDF batch results distinguish PDFs that require their opening password from PDFs above the batch page limit, and link to the matching single-file converter without leaving the batch. In the mixed Markdown tool, reviewed Markdown can replace only the affected PDF.

## [0.3.378] - 2026-12-15

### Fixed
- The English mixed-file Markdown tool now writes English PowerPoint section headings and gives file-specific English notices for omitted content, including PDF pages without text and excluded slides, images and spreadsheet content.

## [0.3.377] - 2026-12-15

### Changed
- PDF to Markdown shows the original page count in the range controls after opening a readable PDF, including shorter files. The range inputs use that count and reset their bounds for a new file.

## [0.3.376] - 2026-12-15

### Fixed
- Korean and English tool searches now find the mixed Markdown converter for two supported input formats, such as HWPX and Excel, without suggesting it for an unsupported source or output.

## [0.3.375] - 2026-12-14

### Fixed
- A tap outside the home file-to-Markdown dialog no longer discards the selection or generated downloads. Close and Escape still dismiss the dialog intentionally.

## [0.3.374] - 2026-12-14

### Fixed
- Word and mixed-file batch conversions keep simple one-row Word tables in their Markdown ZIPs. Blank cells and leading zeros stay in place, while complex tables and tracked changes still report incomplete extraction.

## [0.3.373] - 2026-12-14

### Fixed
- Word to Markdown keeps simple one-row tables as tables, including blank cells and text such as 00123. A row without a Word header remains data under generated column labels.

## [0.3.372] - 2026-12-14

### Fixed
- Markdown table to Excel keeps the option to convert tables inside an AI answer’s outer code block after a rejected replacement file or oversize paste. The original draft and previous workbook stay available.

## [0.3.371] - 2026-12-14

### Added
- Drag a single Markdown file into the Korean or English PowerPoint converter. The mobile picker and paste still work, and invalid drops do not replace a draft or its previous PowerPoint download.

## [0.3.370] - 2026-12-14

### Added
- Markdown to plain text accepts UTF-16LE and UTF-16BE Markdown files with a BOM alongside UTF-8. Oversized or undecodable input does not replace the draft or previous TXT output.

## [0.3.369] - 2026-12-14

### Changed
- Korean and English image OCR distinguish preparing the language tools from reading the image. First-time users can see why the initial wait may be longer, while cancel and previous downloads still work.

## [0.3.368] - 2026-12-14

### Fixed
- The Korean tool catalog distinguishes downloadable .txt files from copy-only extracted text. Korean and English searches now surface image OCR for JPG, PNG, or screenshot-to-TXT requests without offering PDF-to-Markdown as a TXT export.

## [0.3.367] - 2026-12-14

### Fixed
- Markdown → HWPX keeps checked and unchecked Markdown task items distinct as editable [x] and [ ] text. It does not create interactive checkboxes; ordinary bullets and literal code are unchanged.

## [0.3.366] - 2026-12-14

### Added
- Markdown → plain text in Korean and English can keep HTTP(S) addresses beside link labels in copied text or .txt files. The option is off by default, never fetches addresses, and still omits image and unsupported link destinations.

## [0.3.365] - 2026-12-14

### Added
- Korean and English CSV-to-Markdown can keep quoted line breaks inside table cells as HTML line breaks in the Markdown download or clipboard. The default still uses spaces, and the editor handoff is disabled when needed to avoid losing preserved breaks.

## [0.3.364] - 2026-12-14

### Fixed
- PDF → Word and PDF → HWPX open the page range controls and show the total page count when a PDF exceeds the 200-page conversion limit. Choose pages without reopening the PDF; the previous download stays available until a new Office file is ready.

## [0.3.363] - 2026-12-14

### Added
- Image OCR in Korean and English can download recognized or corrected text as a UTF-8 .txt file, without Markdown formatting. The existing Markdown and Word options are unchanged.

## [0.3.362] - 2026-12-14

### Added
- Hancom → Word now accepts one local HWP/HWPX file dropped onto the converter in Korean and English. Selecting by drop does not start conversion; rejected drops and pending conversions leave the current selection and previous download intact.

## [0.3.361] - 2026-12-14

### Changed
- Excel → Markdown downloads identify the source workbook and the worksheet/cell range or multi-sheet scope in the filename. A previous result keeps its own filename while another file or selection is being tried.

## [0.3.360] - 2026-12-13

### Fixed
- PDF → Word and PDF → HWPX keep the last finished Office file available when another conversion offers only partial or extracted Markdown. The recovery download is labeled separately and a successful new Office conversion replaces both.

## [0.3.359] - 2026-12-13

### Added
- The Korean and English image OCR tools can preview the selected image and its rotation before recognizing text. The bounded preview runs locally without starting OCR or changing the original or previous result.

## [0.3.358] - 2026-12-13

### Changed
- The Korean homepage opens the system file picker directly for PDFs, including on mobile. Selecting a file shows its name before MDView reads it or saves a local copy; canceling leaves the workspace unchanged.

## [0.3.357] - 2026-12-13

### Added
- The Korean and English Markdown-to-PowerPoint tools open BOM-marked UTF-16LE and UTF-16BE Markdown files directly, alongside UTF-8. Invalid encodings and files that exceed the decoded text limit leave the previous draft and PPTX download intact.

## [0.3.356] - 2026-12-13

### Fixed
- The optional date conversion in Korean and English Excel-to-Markdown now formats simple year-first slash and dot dates as YYYY-MM-DD, in addition to dash dates. The default stored-value output, timestamps, formulas, and complex formats are unchanged.

## [0.3.355] - 2026-12-13

### Added
- After opening a file in the Korean or English HWP/HWPX viewer, save the viewer in this browser's tool favorites to find it again. Only the tool address is saved, not the document; the favorite controls do not appear when printing.

## [0.3.354] - 2026-12-13

### Added
- The Korean and English Markdown-to-text converters offer an explicit option to interpret Markdown inside one complete outer Markdown code fence. The source and default code handling are unchanged. Link to a separate editable HWPX workflow when a table's cells need to stay editable.

## [0.3.353] - 2026-12-13

### Added
- When pasting Markdown into the Korean or English HWPX converter, optionally interpret the text inside one complete outer Markdown code fence. This preserves editable headings and basic tables without changing the pasted text or the default conversion.

## [0.3.352] - 2026-12-13

### Fixed
- When a PDF has more than 200 pages, the Korean and English PDF-to-Markdown tools show the original page count and let you choose a range from the same file. The previous Markdown download stays available while you change the range.

## [0.3.351] - 2026-12-13

### Added
- Convert pasted Markdown or a UTF-8 Markdown file to plain text in Korean and English. Copy the result or save it as .txt without uploading. Titles, list order, code text, and tab-separated table cells stay readable.

## [0.3.350] - 2026-12-13

### Added
- Choose the vertical bar (|) explicitly when converting pasted or local table text to Excel or Markdown in Korean and English. Quoted bars remain inside their cells, and automatic separator detection is unchanged.

## [0.3.349] - 2026-12-13

### Added
- Copy the extracted text and basic tables from the Korean and English HWP/HWPX preview as Markdown, without reselecting or downloading the file. Manual copy remains available if the browser blocks clipboard access. Complex read-only previews still do not offer Markdown export.

## [0.3.348] - 2026-12-13

### Fixed
- In the Korean and English PDF-to-Markdown tools, turn off the page range and convert the whole selected PDF without choosing it again. The previous download stays available until a new result is ready.

## [0.3.347] - 2026-12-13

### Fixed
- Keep simple single-level Writer numbered lists starting at 1 when converting ODT to Markdown. Continued, nested, and unsupported numbering still fall back to visible plain text with a warning.

## [0.3.346] - 2026-12-13

### Added
- Choose how Markdown becomes PowerPoint slides: keep heading-based breaks or use standalone three-dash separators. When the whole draft is inside a tagged Markdown code fence, you can opt to convert its contents without editing the original.

## [0.3.345] - 2026-12-13

### Added
- Turn a pasted Markdown outline or a UTF-8 Markdown file into an editable 16:9 PowerPoint. Headings start slides, long sections continue on new slides, and input stays in the browser.

## [0.3.344] - 2026-12-13

### Added
- Convert supported merged PowerPoint tables to Markdown. Text appears once in each merged area’s top-left cell, with covered cells left blank and ambiguous tables still skipped.

## [0.3.343] - 2026-12-13

### Fixed
- Preserve explicit Word hyphens in identifiers and table cells, and keep adjacent runs with the same emphasis from adding stray Markdown asterisks.

## [0.3.342] - 2026-12-13

### Added
- Download the current HWP or HWPX import result as Markdown without first creating an editor document. The full extracted source and conversion warnings are preserved; editing remains an explicit separate choice.

## [0.3.341] - 2026-12-13

### Fixed
- Single-file or pasted Markdown to Word now keeps matching one-line footnotes as editable Word footnotes in Korean and English. Bare URLs in notes stay plain text. Repeated, unmatched, and multi-line notes remain visible rather than being silently removed.

## [0.3.340] - 2026-12-13

### Added
- The English scanned PDF OCR tool now exports recognized text as editable Hancom HWPX as well as Word and Markdown. English tool search directs explicit scanned-PDF-to-HWPX queries to this converter. Office exports still require usable text on every selected page.

## [0.3.339] - 2026-12-12

### Added
- Markdown tables to Excel: save only the previewed worksheet as a separate .xlsx without replacing the full workbook. The selected sheet keeps complete cells, line breaks and leading zeros.

## [0.3.338] - 2026-12-12

### Added
- Resume a scanned PDF on the same Word or HWPX conversion page without selecting the file again. Confirm OCR and a bounded page range, then download the requested editable format when all pages are ready. Previous downloads and password/copy restrictions are preserved.

## [0.3.337] - 2026-12-12

### Added
- Open a single Calc .ods from the Korean homepage's table picker or drop area. Confirm reading, then convert a sheet or download selected sheets as a Markdown ZIP without leaving the homepage.

## [0.3.336] - 2026-12-12

### Added
- Calc ODS to Markdown: choose multiple visible sheets and download a ZIP with one Markdown file per converted sheet. Unsupported sheets are listed separately; single-sheet preview and download are unchanged.

## [0.3.335] - 2026-12-12

### Added
- Optionally add original PDF page headings to direct PDF-to-Markdown conversion in Korean and English. Page ranges retain their positions in the file, and pages without extracted text remain covered by the existing warning.

## [0.3.334] - 2026-12-12

### Added
- Review Calc ODS conversion results in a read-only table in Korean and English before copying or downloading. The preview shows the first 10 data rows and 8 columns and shortens long cells only on screen. The complete Markdown output and source view remain available.

## [0.3.333] - 2026-12-12

### Added
- Optionally convert supported Excel date cells to YYYY-MM-DD when exporting one sheet, a range, or multiple sheets to Markdown in Korean and English. The workbook's 1900 or 1904 date system is respected. Numbers, times, formulas and other formats keep their stored values by default.

## [0.3.332] - 2026-12-12

### Added
- Find text in the Korean and English Markdown viewer and move between highlighted matches, including text split by inline formatting. Search stays in the browser and does not change the document, printed page or downloaded HTML.

## [0.3.331] - 2026-12-12

### Added
- Save a TXT file or pasted list as one Excel column in Korean and English. Choose “One value per line” to keep commas, tabs, quotes, leading zeros and interior blank lines as written, without adding a header or interpreting formulas. Existing CSV and TSV parsing is unchanged.

## [0.3.330] - 2026-12-12

### Improved
- Open the device file picker directly from the Korean home screen's single-file Markdown button. The existing preview and explicit save confirmation remain, including the Windows Korean text retry. Batch, sidebar, and direct-link imports are unchanged.

## [0.3.329] - 2026-12-12

### Fixed
- Keep plain `<br>` line breaks inside Markdown table cells when exporting editable Word documents, including tables converted from Excel with cell line breaks enabled. Code, escaped text, and other HTML are still literal.

## [0.3.328] - 2026-12-12

### Fixed
- Preserve the line-end hyphen in PDF text compounds such as `end-to-end` and `state-of-the-art` when the same fragment already contains a hyphen. Ordinary wrapped words such as `inter-/national` still rejoin as `international`. This applies to Markdown and other downloads that use the shared text extraction.

## [0.3.327] - 2026-12-12

### Added
- In the Korean Hancom batch converter, explicitly save an editable copy of an individual successful Markdown result without leaving the batch. Copies stay in this browser and the remaining outputs and ZIP stay available; nothing is saved automatically.

## [0.3.326] - 2026-12-12

### Added
- Include LibreOffice Writer .odt files in Korean and English mixed Markdown conversion, including the Korean home file picker. Convert with other supported files in one ordered queue, without uploading. Partial ODT results are labeled and available separately or in ZIP, not silently included in the combined Markdown.

## [0.3.325] - 2026-12-12

### Added
- Retain simple Word DOCX footnote and endnote text in Markdown. Use new reference numbers in the body and a notes section at the end, rather than preserving Word page placement or custom numbering. Complex, missing or unsupported notes still carry an omission warning. Conversion stays in the browser.

## [0.3.324] - 2026-12-12

### Fixed
- Open Calc ODS workbooks with more internal sheet data while keeping firm file, parsing and single-sheet output limits. When a workbook still exceeds the reading limit, explain how to retry with only the needed sheets instead of reporting it as unreadable.

## [0.3.323] - 2026-12-12

### Added
- Convert a visible worksheet from a LibreOffice or OpenOffice Calc .ods file to a Markdown table in Korean and English. Choose a sheet, preview, copy or download stored cell text locally without converting to Excel first. Formulas are not evaluated and hidden sheets are not listed.

## [0.3.322] - 2026-12-12

### Added
- Convert text PDFs to Word or Hancom HWPX with a known opening password in Korean and English, without uploading the password or file. Retries keep the page range and previous download. The new download does not inherit the PDF password.

### Fixed
- Respect PDF text-copy permissions in direct conversion even when the PDF opens without prompting for a password.

## [0.3.321] - 2026-12-12

### Fixed
- Preserve simple Writer ODT bullet lists, including manual line breaks, when copying or downloading Markdown in Korean and English. Numbered or nested lists still fall back to plain text with a warning.

## [0.3.320] - 2026-12-12

### Added
- Convert supported LibreOffice and OpenOffice Writer ODT documents directly to Markdown in Korean and English. Preview, copy or download body text, standard headings and simple tables in the browser without uploading the input or converting to Word first.

## [0.3.319] - 2026-12-12

### Fixed
- Open the device file picker directly from the Korean IRIS reading guide and from an existing Hancom preview in either language. Move to the new preview on success and keep the previous document on cancellation or failed replacement.

## [0.3.318] - 2026-12-12

### Added
- Optionally keep line breaks within Excel cells when exporting Markdown in Korean or English. The Markdown download preserves breaks for the viewer and Excel re-import; tabs still become spaces, and the existing editor workflow is unchanged for standard exports.

## [0.3.317] - 2026-12-12

### Added
- Open supported HWPX documents with merged table cells in a searchable read-only preview in Korean and English. Keep cell and row relationships without enabling printing or downloads for this preview; ordinary print previews are unchanged.

## [0.3.316] - 2026-12-12

### Fixed
- Display simple `<br>` line breaks within Markdown table cells in the Korean and English viewer, print preview, and standalone HTML download. Leave code, escaped tags and other source HTML as literal text.

## [0.3.315] - 2026-12-12

### Fixed
- Preserve plain HTML line breaks such as `<br>` within a cell in the Korean and English Markdown-to-Excel converter. Show them in the preview and write wrapped Excel text cells without changing the table shape, interpreting formulas, or converting literal tags in inline code.

## [0.3.314] - 2026-12-12

### Fixed
- Preserve explicit HWPX line breaks in Markdown body text instead of leaking the internal control tag. In table cells, keep both sides of the break separated by a space without splitting the table row or moving images.

## [0.3.313] - 2026-12-12

### Fixed
- Keep explicit single-level decimal lists and their starting numbers when converting supported PowerPoint text boxes to Markdown. Keep adjacent independent lists separate and leave mixed or inherited numbering as readable text.

## [0.3.312] - 2026-12-12

### Fixed
- Auto-detect tabs, commas, and semicolons for TXT files in the Korean and English CSV-to-Markdown converter, including files decoded through the legacy encoding chooser. Keep manual delimiter selection, plain-text lines mode, and existing CSV and TSV defaults.

## [0.3.311] - 2026-12-12

### Fixed
- Detect tabs, commas, or semicolons in TXT files opened in the Korean or English CSV-to-Excel converter instead of assuming tabs. Ask for a delimiter when the file is ambiguous; keep manual selection, one-column text, and the existing CSV and TSV rules.

## [0.3.310] - 2026-12-12

### Added
- Optionally leave leading YAML-style metadata, such as Obsidian properties, out of a single Markdown-to-Word export in Korean or English. The default keeps the original input, and the option never edits the source or changes batch export.

## [0.3.309] - 2026-12-12

### Fixed
- Preserve readable text from nested Word tables when converting one DOCX to Markdown in Korean or English. Nested cells are flattened in source order rather than reconstructed as tables; batch and HWPX conversion are unchanged.

## [0.3.308] - 2026-12-11

### Improved
- Convert an explicit visible cell range from one Excel worksheet even if unrelated rows or columns are hidden. Selections intersecting hidden cells, ambiguous visibility, and whole-sheet or batch conversion of affected sheets remain blocked.

## [0.3.307] - 2026-12-11

### Added
- Open local OCR for the page you are viewing in the Korean PDF reader, even when printed headings are selectable but the scanned body is not. No repeat file selection, automatic OCR, or changes to the original PDF.

## [0.3.306] - 2026-12-11

### Improved
- In the Korean PDF reader, when text extraction skips pages, choose whether to edit the extracted text or run local OCR for the first missing page of the same file. OCR results can be downloaded separately and do not overwrite the PDF or merge into the text automatically.

## [0.3.305] - 2026-12-11

### Added
- If the Korean PDF reader finds no selectable text, set up OCR for the same local PDF and page range without choosing the file again. OCR starts only on request, processes up to five pages per run, and leaves the stored original unchanged.

## [0.3.304] - 2026-12-11

### Documentation
- Explain the December 23 IRIS upload-format change in the Korean Hancom viewer. Distinguish reading a local file from preparing an official HWPX submission; no conversion or upload behavior changes.

## [0.3.303] - 2026-12-11

### Fixed
- Preserve filled plain-text Word form fields when converting one DOCX to Markdown in Korean or English, including simple fields in table cells. Blank placeholders and unsupported controls remain excluded.

## [0.3.302] - 2026-12-11

### Improved
- Find the single-file Word converter from English searches such as “Markdown to Word with clickable links”. The converter explains how to paste the original Markdown link and opt in to clickable HTTPS links.

## [0.3.301] - 2026-12-11

### Added
- Opt in to clickable HTTPS hyperlinks when converting a single Markdown document to Word in Korean or English. The default stays plain text, and relative, file, and other unsupported links are not activated.

## [0.3.300] - 2026-12-11

### Added
- Opt in to left-column-first reading order for clearly separated two-column PDFs in the Korean and English Markdown converter. Ambiguous layouts and pages with tagged tables keep the original extraction order.

## [0.3.299] - 2026-12-11

### Added
- Find text and values in HWP or HWPX previews in Korean and English, including on mobile. Search runs locally, and highlights are omitted from PDF printing and Markdown downloads.

## [0.3.298] - 2026-12-11

### Added
- Convert password-protected PDFs to Markdown in Korean and English by entering their opening password locally. The selected page range survives retries, and PDFs that disallow text copying are not converted.

## [0.3.297] - 2026-12-11

### Changed
- Open the device file picker directly from the Korean home page’s HWP/HWPX action and read standard-size selections locally. Saving an editable copy still requires confirmation, and drag-and-drop retains its explicit read step.

## [0.3.296] - 2026-12-11

### Added
- Open legacy Windows Korean (CP949) Markdown or text files in the viewer and print tool by explicitly choosing the encoding after a UTF-8 read fails. Cancel or an invalid file keeps the previous preview.

## [0.3.295] - 2026-12-11

### Fixed
- Preserve manual line breaks inside PowerPoint text boxes, bullet items, and included speaker notes in rendered Markdown, without changing slide headings or tables.

## [0.3.294] - 2026-12-11

### Fixed
- Explain how to export a single selected Excel row as data, and clearly label retained downloads from a previous conversion with their original cell range when available.

## [0.3.293] - 2026-12-11

### Added
- Export an Excel cell range such as B2:D20 to Markdown without copying the cells or converting the entire sheet. The original workbook is unchanged.

## [0.3.292] - 2026-12-11

### Added
- Convert non-consecutive PowerPoint slides to Markdown by entering numbers such as 2, 5–7. Duplicates are removed, original order is preserved, and hidden slides stay excluded.

## [0.3.291] - 2026-12-11

### Added
- Correct text recognized from a photo or screenshot before copying or downloading it. Edits stay in the browser, and low-confidence recognition still does not produce a Word file.

## [0.3.290] - 2026-12-11

### Added
- Find and use the PDF-to-HWPX converter in English. Choose a PDF with selectable text or select pages, then download editable Hancom HWPX without uploading the source.

## [0.3.289] - 2026-12-11

### Fixed
- Word-to-Markdown preserves saved field values such as dates and cross-references, including in tables. It does not evaluate field instructions or follow links.

## [0.3.288] - 2026-12-11

### Added
- Paste Markdown directly into the Korean or English HWPX converter to download one editable document without saving an input file first. File selection and batch ZIP downloads remain available.

## [0.3.287] - 2026-12-11

### Added
- Convert up to ten Markdown files to editable Hancom HWPX in English, with individual downloads or a ZIP. The converter is available from English search and keeps files in the browser.

## [0.3.286] - 2026-12-10

### Fixed
- HWPX-to-Markdown no longer repeats rows and values from a table inside another table. Inner values remain readable in their containing cell without changing outer cell spans.

## [0.3.285] - 2026-12-10

### Fixed
- HWPX-to-Markdown preserves text before, between, and after tables within the same paragraph in both single and batch conversion.

## [0.3.284] - 2026-12-10

### Fixed
- Korean tool search finds the correct batch ZIP converter for explicit multi-file requests, including natural phrases such as “PDF 여러 개를 Word로 일괄 변환”. Filters, single-file paths, and unsupported formats stay distinct.

## [0.3.283] - 2026-12-10

### Fixed
- Batch Markdown-to-HWPX accepts UTF-16 Markdown files with a byte-order mark, in either byte order, without guessing damaged or unmarked encodings. Other files still convert if one fails.

## [0.3.282] - 2026-12-10

### Added
- Convert up to ten Word DOCX files to Hancom HWPX through the English batch tool, with individual files or a ZIP. Find it through English tool search or the single-file converter.

## [0.3.281] - 2026-12-10

### Added
- Drop one Word .docx file directly into the Korean or English Word-to-HWPX converter, or use the file picker as before. Conversion still waits for confirmation, and an invalid drop or unsuccessful retry keeps the earlier download available.

## [0.3.280] - 2026-12-10

### Added
- On the Korean welcome screen, choose several Hancom, PDF, Word, or other supported documents with the native file picker and convert them to Markdown without leaving the page. Conversion waits for confirmation, stays local, and uses the same ten-file and 50 MiB batch limits.

## [0.3.279] - 2026-12-10

### Fixed
- When pasting a table to convert to Excel, detect tabs, commas, or semicolons rather than treating pasted CSV as a single column. Ask for an explicit choice when more than one separator fits, and keep previous downloads on failed retries. File uploads are unchanged.

## [0.3.278] - 2026-12-10

### Added
- Word-to-Markdown preserves confirmed flat Word bullet lists in supported single-file and batch conversions. Numbered, nested, and unconfirmed lists keep their readable text rather than guessing their structure. Word-to-HWPX behavior is unchanged.

## [0.3.277] - 2026-12-10

### Fixed
- In the Korean home page's mixed-file drop dialog, replace a scanned PDF with reviewed Markdown without reselecting the other files. Canceling the picker or choosing invalid Markdown leaves the previous ZIP available. Single-file conversion and the dedicated tool are unchanged.

## [0.3.276] - 2026-12-10

### Added
- In the Korean and English mixed-file converter, replace one PDF with reviewed OCR Markdown without reselecting the other files. A valid replacement updates only that slot and waits for explicit reconversion; a canceled or invalid selection keeps the previous results.

## [0.3.275] - 2026-12-10

### Added
- In the Korean and English Excel-to-Markdown tools, choose the visible worksheets you need and download them in one document in the workbook's original order. The existing one-sheet and all-visible-sheet modes are unchanged; selected sheets must meet the same safety and size limits.

## [0.3.274] - 2026-12-10

### Added
- Choose English-only, Korean-only, or both when extracting text from a screenshot or photo in the Korean and English tools. Single-language mode loads only its recognition data; mixed remains the default, and a failed retry keeps the previous result and its language label.

## [0.3.273] - 2026-12-10

### Fixed
- Find the pasted-table-to-Excel tool using natural Korean or English catalog searches. Exact Markdown-table tasks still go to the separate Markdown-table converter, and Korean searches now recognize that phrasing too. Search stays in the browser.

## [0.3.272] - 2026-12-10

### Fixed
- Keep the last downloadable workbook in the Korean and English Markdown-table-to-Excel tool while editing or converting new input. The previous result is labeled, can be cleared without changing the input, and is only replaced after a successful conversion.

## [0.3.271] - 2026-12-10

### Added
- Choose a PowerPoint, Excel, CSV, or TSV file from the Korean first-visit home screen without drag and drop. Confirm conversion to Markdown and download one .md file without uploading or adding a document to the editor.

## [0.3.270] - 2026-12-10

### Added
- Paste copied spreadsheet cells or CSV text directly into the Korean or English CSV-to-Excel tool and download an .xlsx without saving an intermediate file. Switching inputs or a failed conversion keeps the last download, labeled as a previous result.

## [0.3.269] - 2026-12-10

### Added
- After a successful CSV-to-Excel or Markdown-to-Word conversion, save the tool to your existing Korean or English browser favorites directly from the result. The shortcut saves only the tool link, not the file or its contents. Examples and previous results do not show the shortcut.

## [0.3.268] - 2026-12-10

### Added
- Drop one Excel (.xlsx), PowerPoint (.pptx), CSV, or TSV file onto the Korean home page to convert it to Markdown without selecting it again. Confirm the conversion, then download the individual result without a ZIP. Existing editor imports and multi-file conversion remain available.

## [0.3.267] - 2026-12-10

### Fixed
- Markdown-to-Word in Korean and English keeps the previous real Word download until a new conversion succeeds. Loading or editing input, canceling a conversion, or running the example no longer discards it. The previous download is labeled separately and can be cleared explicitly.

## [0.3.266] - 2026-12-10

### Added
- New Korean and English CSV/TSV-to-Excel tools create a local .xlsx workbook from one delimited text file. The worksheet keeps the original rows, leading zeros, blank cells, and quoted line breaks. All cells are text, including formula-like values. Explicit legacy decoding and delimiter selection are available.

## [0.3.265] - 2026-12-10

### Fixed
- The Korean and English PowerPoint-to-Markdown results identify the original, visible slides where unsupported pictures, charts, or other visual elements were detected and left out. The Markdown still contains the supported text and tables; an image OCR link helps recover text from slide screenshots.

## [0.3.264] - 2026-12-10

### Added
- The Korean and English Markdown viewers can explicitly save a separate editable copy of the Markdown source in the browser's document list. Previewing alone still saves nothing; the original file and the currently edited document are unchanged.

## [0.3.263] - 2026-12-09

### Fixed
- The Korean and English Word-to-HWPX converters keep the last usable download until the next conversion produces a result. A failed or canceled replacement no longer discards the prior HWPX or recovered Markdown, and the previous result is labeled separately from the selected file.

## [0.3.262] - 2026-12-09

### Added
- Drop multiple files such as Word, PDF, CSV, and Markdown together on the Korean welcome page to review and convert them without selecting them again. Conversion starts only when requested, stays in the browser, and supports up to 10 files and 50 MiB total. The existing Markdown-only editor import is unchanged.

## [0.3.261] - 2026-12-09

### Added
- The Korean and English Markdown-to-Word tools offer explicit Windows Korean (CP949) decoding for a single file that cannot be read as UTF-8. A canceled or unsuccessful retry keeps the previous source and download.

## [0.3.260] - 2026-12-09

### Changed
- The Korean homepage prepares visual editing while you review a valid single Markdown file, instead of waiting for confirmation to start loading the editor. The file is still saved only when you confirm.

## [0.3.259] - 2026-12-09

### Changed
- The Korean homepage loads its visual editor components only when needed, cutting the JavaScript shipped up front to first-time visitors and source-only users.

## [0.3.258] - 2026-12-09

### Added
- The Korean and English HWP/HWPX viewer now downloads extracted text and simple tables as a Markdown file without reselecting the document or opening print. A failed or canceled replacement leaves the previous preview and download available.

## [0.3.257] - 2026-12-09

### Added
- Korean and English tool discovery now offers direct local HWP/HWPX reading. Users can preview text and basic tables without printing, clear the preview from the tab, or choose PDF export on the same existing page.

## [0.3.256] - 2026-12-09

### Fixed
- The Korean and English Hancom-to-Word converters now keep the last download available if a replacement file cannot be converted or is canceled. Results are labeled with their original file so a previous Word or Markdown download is not confused with the new selection.

## [0.3.255] - 2026-12-09

### Fixed
- The Korean and English Markdown-table-to-Excel tools now open a single Markdown or text file by drag and drop as well as through the file picker. Empty or whitespace-only replacement files, including BOM-only files, leave the previous input and workbook available.

## [0.3.254] - 2026-12-09

### Fixed
- Image OCR now offers Korean and English recovery instructions for HEIC/HEIF photos. It links to on-device JPEG export beside the file picker and explains how to recover when an unsupported photo is offered, without clearing the last result or enabling HEIC/HEIF decoding.

## [0.3.253] - 2026-12-09

### Fixed
- The Korean tool finder now shows image OCR when visitors search for photo or screenshot to Word, or filter by image input and Word output. The listing explains that editable Word export is available when recognition confidence is sufficient.

## [0.3.252] - 2026-12-09

### Fixed
- The Korean and English single-file Word-to-Markdown converters now explain when detected tracked changes were omitted and how to review a copy in Word before converting again. The guidance appears even when no body text can be extracted, while earlier downloads and source files are left intact. Tracked changes themselves remain excluded.

## [0.3.251] - 2026-12-09

### Fixed
- Word-to-Markdown conversion now preserves directly applied single and double strikethrough as Markdown strikethrough, including text in simple tables. The Word-to-HWPX path keeps its previous plain-text output for strikethrough and now notes the formatting limit. Hidden text and tracked revisions stay excluded.

## [0.3.250] - 2026-12-09

### Fixed
- PowerPoint conversion preserves character bullets defined by visible text boxes or their own list styles as Markdown lists, including nested bullets. Titles, tables, and speaker notes retain their previous behavior. Numbered, picture, and slide-master-only bullets remain plain text.

## [0.3.249] - 2026-12-09

### Added
- The Korean and English CSV, TSV, and TXT table converters now accept a single local file by drag and drop as well as by the file picker. File selection appears before the paste and example controls, and rejected or empty replacements keep the prior table and download. Encoding review and conversion remain separate.

## [0.3.248] - 2026-12-09

### Added
- The English and Korean image OCR tools now accept still WebP screenshots and photos without first converting them to PNG or JPEG. Animated WebP is rejected with a still-frame suggestion. Existing size limits, local processing, and confidence checks for editable Word export are unchanged.

## [0.3.247] - 2026-12-09

### Added
- The local backup dialog can now search and select which Markdown documents and original PDFs go into a ZIP. Workspaces over 50 documents can be backed up in smaller groups, still limited to 50 documents and 32 MiB per ZIP. Unselected files are not read for the archive.

## [0.3.246] - 2026-12-09

### Added
- Mixed batch conversion in Korean and English now accepts CSV and TSV tables with office documents and existing Markdown. Leading zeros and empty cells are preserved. Files with flattened in-cell line breaks or tabs are marked partial and kept out of the combined Markdown. Files stay in the browser.

## [0.3.245] - 2026-12-09

### Fixed
- Markdown batch import now accepts BOM-marked UTF-16LE and UTF-16BE files alongside UTF-8. The per-file and batch size limits apply before and after decoding. Local saves still require confirmation and an unreadable file does not leave a partial import.

## [0.3.244] - 2026-12-09

### Added
- The English catalog now offers Word-to-Hancom HWPX conversion. Choose one .docx file to receive editable .hwpx, or download extracted Markdown if complex content prevents a complete conversion. Files stay in the browser. The existing Korean tool and conversion rules are unchanged.

## [0.3.243] - 2026-12-09

### Added
- The Korean and English PowerPoint-to-Markdown tools can include speaker notes for selected, visible slides. Notes are off by default and the option resets for each new file. Only the speaker-notes text is included, not notes-page headers, images, or speaker notes from hidden slides. Files stay in the browser.

## [0.3.242] - 2026-12-09

### Fixed
- The Korean and English Markdown viewers use the original file's base name for offline HTML downloads. A rejected or cancelled replacement keeps the last preview and download name; pasted Markdown still downloads as MDView.html.

## [0.3.241] - 2026-12-08

### Added
- The Korean home screen can open multiple Markdown files from the desktop drop area or the new file-picker shortcut. Dropped files remain unread until the user chooses to read them; saving still requires a separate confirmation and never overwrites existing documents. Batch size and UTF-8 limits are unchanged.

## [0.3.240] - 2026-12-08

### Added
- The Korean and English image OCR tools can save recognized text as an editable Word file once it clears the existing confidence threshold. Low-confidence text can still be copied or downloaded as Markdown for review. Image data stays in the browser; Word output does not recreate tables, pictures, or page layout.

## [0.3.239] - 2026-12-08

### Fixed
- Korean and English HWP-to-Markdown batch results now recognize common older HWPML 2.x files named .hwp and explain how to retry with an HWPX copy instead of suggesting a password problem. HWPML is still unsupported; other files in the batch can still convert and download.

## [0.3.238] - 2026-12-08

### Added
- The Korean and English CSV-to-Markdown tools now offer an explicit CSV mode for one-column files. Quoted commas and quotes stay in the same cell, leading zeros remain text, and in-cell line breaks are reported when converted to spaces. Existing automatic delimiter and plain-text list modes are unchanged.

## [0.3.237] - 2026-12-08

### Fixed
- The Korean and English Markdown table-to-Excel converters now open BOM-marked UTF-16 files as well as UTF-8. Unreadable or oversized replacements leave the previous Markdown and workbook download intact. Files are still read locally and leading zeros remain text.

## [0.3.236] - 2026-12-08

### Added
- Choose Korean or English as the document language for offline HTML downloads, independently of the viewer language. This sets the language read by assistive software without translating or uploading the source text. The viewer language is still the default.

## [0.3.235] - 2026-12-08

### Added
- Download a Markdown preview as one standalone HTML file from the Korean or English viewer. Headings, tables, lists and code work offline; link text and image placeholders stay inactive. The original Markdown remains unchanged.

## [0.3.234] - 2026-12-08

### Fixed
- Korean and English CSV-to-Markdown tools now honor a validated comma or semicolon `sep=` line in CSV files. The actual column headers, leading zeros and decimal commas stay intact. Pasted tables and source files are unchanged.

## [0.3.233] - 2026-12-08

### Fixed
- Markdown preview and PDF printing now respect left, center, and right alignment markers in table columns. Unmarked columns use the previous default; source text is unchanged.

## [0.3.232] - 2026-12-08

### Fixed
- Word-to-Markdown and mixed-file batches keep simple Word tables with multiple paragraphs per cell. Formatting changes are noted, while unreadable content and complex tables still get separate recovery outputs.

## [0.3.231] - 2026-12-08

### Fixed
- Word to Markdown keeps simple tables when a cell has multiple paragraphs. Cell paragraphs are joined on one line with a formatting warning, without losing rows, columns, or leading zeroes. Merged-cell fallback and Word to HWPX behavior are unchanged.

## [0.3.230] - 2026-12-08

### Added
- Open or drop one Word .docx file directly on the Korean homepage before starting an editor session. Preview and download the converted Markdown locally, or explicitly save a new editable document. A file dropped on the homepage is not read until confirmed.

## [0.3.229] - 2026-12-08

### Fixed
- Duplicating a PDF from the sidebar no longer interrupts another document or a newer navigation. The copy stays in the document list, and duplicating the still-open PDF continues to open its copy.

## [0.3.228] - 2026-12-08

### Fixed
- Korean tool search recognizes both Hancom Docs and Hancom Office Cloud as explicit sources for PDF. The result opens the local HWP/HWPX-to-PDF tool for a downloaded file, without connecting to a cloud account.

## [0.3.227] - 2026-12-08

### Added
- Print or save the current Korean or English Markdown viewer preview as a PDF without reopening the file. Only the displayed document prints; controls, the outline, and site navigation stay off the page.

## [0.3.226] - 2026-12-08

### Added
- Open UTF-8 or BOM-marked UTF-16 Markdown and text files in the Korean and English Markdown viewer and Markdown-to-PDF tool. Files are read locally within the existing size limits.

### Fixed
- An unreadable, oversized, empty, or canceled file replacement keeps the existing Markdown-to-PDF input and print preview.

## [0.3.225] - 2026-12-08

### Added
- Drop one .xlsx workbook into either Excel-to-Markdown converter (Korean or English). Failed or canceled replacement keeps the previous workbook, worksheet selection, and Markdown download. Each result identifies its original workbook even after another one opens.

## [0.3.224] - 2026-12-08

### Added
- Drop one HWP or HWPX file (up to 20 MiB) on the Korean home page to preselect it. Explicitly read it and confirm before creating an editable copy. The original remains unchanged and no document is uploaded.

## [0.3.223] - 2026-12-08

### Added
- Open one Hancom HWP or HWPX file in the English HWP-to-PDF tool, preview the text and basic tables, and save as PDF from the browser print dialog without uploading. The English tool catalog can find it by conversion task, and both localized pages link to each other.

## [0.3.222] - 2026-12-08

### Added
- Select a PowerPoint slide range in the Korean and English Markdown converters. Read up to 100 requested slides from a supported original of up to 500 slides and 16 MB, preserving original slide numbers and skipping hidden slides. The previous download stays available if a different range fails.

## [0.3.221] - 2026-12-08

### Added
- Preview one Korean HWP or HWPX document and save the extracted text and basic tables as PDF through the browser print dialog, without uploading the file or adding it to the editor. The tool states that original layout and complex tables are not preserved, and an unreadable replacement leaves the previous preview available.

## [0.3.220] - 2026-12-08

### Improved
- Drop one PDF into the Korean or English PDF-to-Word tool, or the Korean PDF-to-HWPX tool. Incorrect selections keep the current file and download. Editing the page range, replacing a file, or canceling or failing a new conversion keeps the previous download clearly labeled until another usable result is ready.

## [0.3.219] - 2026-12-08

### Improved
- Find local Obsidian note-to-Word conversion by task in the Korean and English tool catalogs. Explicit batch searches open the multiple-file converter. Both GitHub READMEs link to that entry point, and the converters explain how to select notes without uploading a vault or implying that attachments or vault links carry over.

## [0.3.218] - 2026-12-08

### Fixed
- The Korean and English Markdown-to-Word tools now read UTF-16 LE and BE text files with a byte-order mark, including in batch jobs. Invalid files do not replace existing single-file work or block the rest of a batch. Size limits and local-only conversion remain in place.

## [0.3.217] - 2026-12-07

### Added
- Convert up to ten UTF-8 Markdown files into separate editable Word documents in the Korean and English tools, with individual downloads and an optional ZIP. A failed file does not block the others. Files stay in the browser, and the original single-file and paste workflows remain available.

## [0.3.216] - 2026-12-07

### Improved
- When a pasted or opened Markdown document is wrapped in one Markdown code block, the Korean and English Markdown-to-Excel tools can convert the tables inside with one recovery action. The source text, including the outer fence, stays unchanged.

## [0.3.215] - 2026-12-07

### Fixed
- English searches for opening, reading or previewing a local Markdown file now lead directly to the Markdown viewer rather than unrelated converters. PDF, Word and other conversion searches still find their own tools.

## [0.3.214] - 2026-12-07

### Fixed
- Keep the previous text and preview in the Korean and English Markdown viewer when an opened or dropped replacement cannot be rendered, or when its preview is canceled. Replace both together only after the new preview is ready.

## [0.3.213] - 2026-12-07

### Added
- Drop a single PowerPoint .pptx directly on the Korean or English PowerPoint-to-Markdown converter. The file picker still works, and dropping the wrong type, a folder, or multiple files keeps the previous result available.

## [0.3.212] - 2026-12-07

### Added
- Find the Hancom-to-Markdown batch tool by searching for HWP or HWPX to Obsidian in English. Both languages explain how to move individual Markdown files into a vault as separate notes without giving MDView access to it.

## [0.3.211] - 2026-12-07

### Fixed
- English tool search now finds batch PDF-to-Word conversion for requests such as “PDF to separate Word files” and “PDFs into individual Word documents”, while keeping ordinary single-PDF and OCR searches distinct.

## [0.3.210] - 2026-12-07

### Added
- Convert up to ten text PDFs to editable Word on the English site, with individual and ZIP downloads and separate Markdown recovery for incomplete files. English batch queries find the tool without replacing the single-PDF or scanned-PDF paths.

## [0.3.209] - 2026-12-07

### Added
- 첫 화면에 PDF 한 개를 끌어다 놓고 확인하면 원본을 이 브라우저에 저장해 열 수 있습니다. 기존 파일 선택과 마크다운 끌어놓기도 유지합니다.

## [0.3.208] - 2026-12-07

### Fixed
- English searches such as “HWPX to multiple Word files” now find the Hancom-to-Word batch converter without changing the single-file search.
- Word files from the English Hancom batch converter now default to English spelling checks. The Korean converter keeps Korean spelling checks.

## [0.3.207] - 2026-12-07

### Added
- Open one HWP or HWPX file in the English converter and download an editable Word document without uploading the original. English tool search keeps single-file and batch conversion separate.

## [0.3.206] - 2026-12-07

### Added
- Drop one Word .docx file to convert it to Markdown on the Korean and English tools. A wrong file type or a multiple-file drop keeps the previous result available.

## [0.3.205] - 2026-12-07

### Fixed
- English searches for OCR PDF to Word or Markdown now find the scanned PDF tool. Plain PDF-to-Word and image searches still find their existing tools.

## [0.3.204] - 2026-12-07

### Added
- Export recognized text to an editable Word file from same-page OCR on the English PDF-to-Markdown tool. No need to reopen the PDF. If any selected page needs review, keep Markdown available without creating an incomplete Word file.

## [0.3.203] - 2026-12-06

### Added
- Give the English tools their own web app manifest so supported browser installs return to the English catalog, with shortcuts to PDF to Markdown and Hancom to Word. The existing Korean app is unchanged.

## [0.3.202] - 2026-12-06

### Added
- Try the English Hancom-to-Word tool with a public HWPX example and download the editable Word result without choosing a personal file. Example runs are excluded from conversion and download metrics.

## [0.3.201] - 2026-12-06

### Fixed
- Keep the PowerPoint image-text recovery path in the selected language when linking to local image OCR.

## [0.3.200] - 2026-12-06

### Fixed
- Detect a fresh delimiter when pasted spreadsheet cells replace a loaded table, without overriding a manual delimiter or a partial edit.

## [0.3.199] - 2026-12-06

### Fixed
- Route English searches for copied Excel cells or Google Sheets to the local Markdown table paste tool, while keeping whole Excel workbooks on their separate upload-free path.

## [0.3.198] - 2026-12-06

### Added
- English scanned-PDF OCR can export recognized text directly as editable Word for ranges with no pages flagged for review. English tool search supports scanned PDF to Word.

## [0.3.197] - 2026-12-06

### Fixed
- Start pasted Markdown with a fresh Word filename after clearing the editor; keep the source filename while editing an open file.

## [0.3.196] - 2026-12-06

### Added
- Markdown-to-Word accepts one local Markdown file dropped on the file picker in Korean and English. Rejected drops leave the previous input and download available.

## [0.3.195] - 2026-12-06

### Added

- 영문 변환 도구 검색 결과에서 바로 즐겨찾기에 추가하거나 삭제할 수 있습니다. 같은 브라우저의 기존 영문 즐겨찾기 목록에 반영되며 검색어는 저장하거나 전송하지 않습니다.

## [0.3.194] - 2026-12-06

### Fixed

- 변환 도구 검색에서 한컴독스·한컴오피스 클라우드에서 받은 HWP·HWPX를 Word 또는 마크다운으로 바꾸는 작업을 찾을 수 있습니다. 파일 선택과 변환은 기기에서 진행하며 클라우드 계정을 연결하지 않습니다.

## [0.3.193] - 2026-12-06

### Fixed

- 한국어·영어 PDF → 마크다운에서 빈 파일이나 크기 한도를 넘긴 파일을 선택하면, 기존 선택과 변환 결과를 그대로 보존하고 즉시 안내합니다. 파일 선택과 끌어놓기에 같은 기준을 적용합니다.

## [0.3.192] - 2026-12-06

### Changed

- 한국어와 영어 PDF → 마크다운에서 실제 파일 선택을 예제와 다른 변환 도구 안내보다 먼저 배치했습니다. 기존 페이지 범위, 예제, OCR 대안은 유지합니다.

## [0.3.191] - 2026-12-06

### Added

- 한국어·영어 CSV·붙여넣기 변환기의 ‘줄마다 값 하나’로 한 열짜리 일반 텍스트 목록을 마크다운 표로 바꿀 수 있습니다. 쉼표·따옴표·앞자리 0을 유지합니다.

## [0.3.190] - 2026-12-06

### Fixed

- 한국어·영어 변환 도구 목록에서 언어를 바꿔도 편집기가 아닌 해당 언어의 도구 목록을 엽니다. 개별 변환기의 언어 전환은 그대로 유지합니다.

## [0.3.189] - 2026-12-06

### Fixed

- 영문 변환 도구 검색에서 `online`, `in my browser`, `without uploading`을 붙여도 변환 방향과 파일 형식에 맞는 도구를 찾습니다.

## [0.3.188] - 2026-12-06

### Changed

- 한국어·영어 마크다운 → Word 변환에서 파일 선택과 붙여넣기를 예제보다 먼저 보여주고, 불러온 파일 이름을 표시합니다.

## [0.3.187] - 2026-12-06

### Fixed

- 한글 파일 열기에 여러 파일을 끌어놓아도 첫 파일만 가져오지 않습니다. 단일 파일을 다시 선택하거나 일괄 변환으로 이동할 수 있습니다.

## [0.3.186] - 2026-12-06

### Added

- 한국어·영어 PDF → 마크다운 변환기에 PDF 한 개를 끌어놓을 수 있습니다. 여러 파일·폴더·잘못된 형식이나 크기의 파일을 놓아도 이전 선택과 결과는 유지합니다.

## [0.3.185] - 2026-12-06

### Changed

- 한국어 첫 화면의 문서 변환 바로가기에 PDF → 마크다운을 올렸습니다. PDF 원본 열기와 별개로 바로 변환 화면으로 갈 수 있습니다.

## [0.3.184] - 2026-12-05

### Added

- 한국어·영어 마크다운 뷰어에서 긴 문서의 제목을 목차로 찾아 바로 이동할 수 있습니다. 본문과 목차는 현재 탭에서만 처리합니다.

## [0.3.183] - 2026-12-05

### Changed

- 영어 혼합 문서 변환 체험에 영어 회의록 HWPX와 PDF를 넣었습니다. 실제 파일 없이 영어 표와 PDF 본문이 마크다운으로 바뀌는지 확인할 수 있습니다. 기존 한국어 예제는 그대로 유지합니다.

## [0.3.182] - 2026-12-05

### Changed

- 영어 홈에서 목록을 훑어볼 때 한국어 편집기를 미리 내려받지 않습니다. 편집기 링크를 누르면 이동하고, 영어 변환기를 미리 불러오는 동작은 유지합니다.

## [0.3.181] - 2026-12-05

### Added

- 한·영 PDF → 마크다운에서 본문이 스캔 이미지라면 파일을 다시 고르지 않고 같은 화면에서 원본 페이지를 지정해 OCR로 읽을 수 있습니다. 앞선 미리보기와 다운로드는 유지합니다.

## [0.3.180] - 2026-12-05

### Added

- 한·영 마크다운 뷰어에 파일 하나를 끌어놓아 바로 열 수 있습니다. 여러 파일이나 읽을 수 없는 파일을 놓으면 기존 입력과 미리보기를 보존합니다.

## [0.3.179] - 2026-12-05

### Added

- 한·영 마크다운 뷰어에서 .md를 선택하거나 붙여넣어 업로드나 문서 저장 없이 제목·표·목록·코드를 미리 볼 수 있습니다.

## [0.3.178] - 2026-12-05

### Added

- 홈과 편집기의 붙여넣기에서 긴 마크다운을 파일로 저장하지 않고 페이지를 나눈 새 문서로 열 수 있습니다. 길이나 안전한 페이지 한도를 넘으면 기존 입력을 보존합니다.

## [0.3.177] - 2026-12-05

### Added

- Word 일괄 변환에서 일부 추출 및 실패 파일을 제외한 마크다운 묶음을 업로드나 다운로드 없이 복사할 수 있습니다.

## [0.3.176] - 2026-12-05

### Added

- 영어 Word 일괄 마크다운 변환에서 최대 10개 .docx를 브라우저에서 처리하고, 개별 .md·ZIP·일부 추출을 제외한 마크다운 묶음을 받을 수 있습니다.

## [0.3.175] - 2026-12-05

### Fixed

- 큰 문서의 페이지 저장을 다시 시도해 성공하면 첫 페이지가 아니라 방금 복구한 페이지를 다시 엽니다.

## [0.3.174] - 2026-12-05

### Fixed

- 한·영 마크다운 → PDF에서 문서 전체를 감싼 마크다운 코드 블록을 원문 수정 없이 서식으로 미리보거나 코드 그대로 인쇄할 수 있습니다.

## [0.3.173] - 2026-12-05

### Added

- 한·영 엑셀 → 마크다운에서 00000처럼 0으로만 지정된 숫자 셀의 앞자리 0을 선택적으로 유지합니다. 기본값은 원래 저장된 값이며 수식, 날짜, 복잡한 서식은 바꾸지 않습니다.

## [0.3.172] - 2026-12-05

### Fixed

- 한·영 PDF 일괄 변환에서 다운로드 전에 스캔 본문이 빠질 수 있음을 알리고 글자 인식 도구와 복구 결과를 합치는 방법을 안내합니다.

## [0.3.171] - 2026-12-05

### Added

- 영어로 글자를 선택할 수 있는 PDF를 최대 10개 한 번에 마크다운으로 변환합니다. 개별 .md와 ZIP 또는 변환 결과를 합친 .md를 파일 업로드 없이 받을 수 있습니다.

## [0.3.170] - 2026-12-05

### Fixed

- 한국어·영어 Excel → 마크다운에서 다른 파일을 열다 실패하거나 취소해도 이전 파일, 시트 선택과 결과를 유지합니다. 현재 사용 중인 파일 이름을 확인할 수 있습니다.

## [0.3.169] - 2026-12-05

### Added

- 영어 PDF → Word에서 파일을 준비하지 않고도 두 쪽짜리 예제의 2페이지만 편집 가능한 Word 파일로 변환해 받아볼 수 있습니다. 예제는 선택한 사용자 파일이나 변환 통계에 영향을 주지 않습니다.

## [0.3.168] - 2026-12-05

### Added

- 영어 PDF → Word 변환기를 추가했습니다. 글자를 선택할 수 있는 PDF에서 필요한 페이지만 골라 서버 업로드 없이 편집 가능한 .docx로 받을 수 있습니다.

## [0.3.167] - 2026-12-05

### Fixed

- 한국어·영어 마크다운 → Word에서 문서 전체가 마크다운 코드 블록 하나로 복사된 경우, 원문을 그대로 둔 채 제목·표에 서식을 적용할지 코드로 넣을지 선택할 수 있습니다.

## [0.3.166] - 2026-12-05

### Added

- 영어 홈에서 작업명이나 파일 형식으로 변환 도구를 검색할 수 있습니다. PDF → 마크다운과 마크다운 → PDF를 구분하며, 검색어를 전송하거나 저장하지 않습니다.

## [0.3.165] - 2026-12-05

### Added

- 영어 사용자가 PNG·JPG 사진이나 스크린샷에서 한글·영어 텍스트를 추출하고, 복사하거나 마크다운으로 다운로드할 수 있는 페이지를 추가했습니다. 이미지와 결과는 서버에 보내지 않습니다.

## [0.3.164] - 2026-12-05

### Fixed

- 붙여넣은 마크다운 전체가 하나의 마크다운 코드 블록으로 감싸져 Excel 변환이 실패하면, 바깥 표시만 직접 제거하고 다시 변환할 수 있습니다. 문서 본문의 다른 코드 블록이나 표는 자동으로 바꾸지 않습니다.

## [0.3.163] - 2026-12-05

### Added

- 영어에서 마크다운 표를 Excel로 변환할 수 있습니다. 표를 붙여넣거나 UTF-8 파일을 열면 표마다 별도 시트가 생기며, 앞자리 0과 날짜 문자열을 그대로 유지합니다.

## [0.3.162] - 2026-12-05

### Added

- 영어 Word → 마크다운 변환기에 공개 Word 예제를 추가했습니다. 자신의 파일 없이 제목·표의 변환 결과를 확인하고 복사하거나 다운로드할 수 있으며, 실제 파일 변환과는 별도로 동작합니다.

## [0.3.161] - 2026-12-05

### Added

- 한국어 변환 도구 목록과 영어 홈에서 자주 쓰는 도구를 각각 최대 8개까지 즐겨찾기에 추가할 수 있습니다. 파일이나 검색어는 저장하지 않으며, 선택한 링크만 현재 주소의 브라우저에 보관합니다.

## [0.3.160] - 2026-12-04

### Added

- 한국어·영어 HWP·HWPX 일괄 변환에서 개별 결과와 본문 묶음을 다운로드 전에 미리 보고 마크다운 전체를 복사할 수 있습니다. 2 MiB를 넘는 개별 결과는 기존처럼 파일로 받을 수 있습니다.

## [0.3.159] - 2026-12-04

### Added

- 영어 HWP·HWPX → 마크다운 전용 페이지를 추가합니다. 한글 문서를 최대 10개까지 브라우저에서 변환하고, 개별 .md·ZIP 또는 원본별로 구분한 본문 묶음을 받을 수 있습니다.

## [0.3.158] - 2026-12-04

### Fixed

- 한국어·영어 혼합 변환에서 결과가 생성됐다고 PDF 전체가 추출된 것은 아님을 묶음 다운로드 전에 알립니다. OCR로 복구한 마크다운을 원본과 비교한 뒤, 중복 없이 원래 PDF 대신 다시 묶는 방법을 안내합니다.

## [0.3.157] - 2026-12-04

### Added

- 영어 PDF→마크다운에서 공개 PDF 예제의 2페이지만 변환하고 직접 다운로드할 수 있습니다. 내 파일·페이지 선택·결과는 그대로 유지되며 예제는 실제 변환 통계에 포함되지 않습니다.

## [0.3.156] - 2026-12-04

### Added

- 한국어·영어 혼합 변환에 이미 작성한 UTF-8 마크다운 메모를 추가할 수 있습니다. ZIP과 개별 파일은 원본 내용을 그대로 보존하며, 메모만 묶는 작업은 새 변환으로 집계하지 않습니다.

## [0.3.155] - 2026-12-04

### Added

- 영어 스캔 PDF OCR 도구에서 페이지를 지정하고 인식 결과를 확인한 뒤 마크다운을 복사하거나 내려받을 수 있습니다. 영어 PDF 변환·혼합 변환에서 바로 이어지며 원본을 업로드하지 않습니다.

## [0.3.154] - 2026-12-04

### Fixed

- 한국어·영어 혼합 변환에서 스캔 PDF의 본문이 누락됐거나 글자를 찾지 못했을 때 원본을 다시 선택해 전체 페이지 OCR로 복구하는 방법을 안내합니다. 기존 변환 결과는 유지합니다.

## [0.3.153] - 2026-12-04

### Added

- 한국어·영어 혼합 변환에서 다른 폴더의 파일을 기존 선택에 더할 수 있습니다. 합계 한도를 넘거나 파일 선택을 취소하면 이전 선택과 결과를 유지합니다.

## [0.3.152] - 2026-12-04

### Fixed

- 한국어 PDF→마크다운 결과에 머리말이나 페이지 번호만 남는 경우에도 빠진 스캔 본문을 전체 페이지 OCR로 다시 읽는 방법을 안내합니다.

## [0.3.151] - 2026-12-04

### Added

- 지원 브라우저에서 앱으로 추가한 MDView 아이콘 메뉴에서 문서 변환 도구 및 혼합 일괄 변환을 바로 열 수 있습니다.

### Fixed

- 웹앱 설치 정보가 실제 192×192 및 512×512 아이콘을 사용하도록 맞췄습니다. 홈 주소와 기존 iOS 아이콘은 변경하지 않았습니다.

## [0.3.150] - 2026-12-04

### Added

- 한국어·영어 CSV 변환기에 파일 없이 쉼표가 든 셀과 앞자리 0을 확인할 수 있는 공개 예제를 추가했습니다. 예제는 내 변환 결과나 통계에 포함되지 않습니다.

## [0.3.149] - 2026-12-04

### Added

- 혼합 문서 변환 결과에서 변환 도구 주소만 복사해 공유할 수 있습니다. 파일, 결과, 주소의 검색 매개변수는 포함하지 않습니다.

## [0.3.148] - 2026-12-04

### Added

- 회의 자료 가이드에 한글(HWP·HWPX)을 파일별 마크다운으로 변환하고 Gemini Notebook에 각각 소스로 추가하는 방법을 안내합니다.

## [0.3.147] - 2026-12-04

### Added

- CSV·TSV·TXT 변환에서 UTF-8로 읽지 못한 파일을 일본어 Shift_JIS / Windows-31J 또는 한국어 CP949로 직접 다시 읽고 결과를 확인할 수 있습니다. 파일은 브라우저에서만 처리합니다.

## [0.3.146] - 2026-12-04

### Fixed

- 변환 도구 검색에서 “PDF에서 글자 추출”로 텍스트 PDF와 스캔 PDF에 맞는 도구를 찾을 수 있습니다. “복사할 텍스트” 결과 필터에도 마크다운을 바로 복사할 수 있는 PDF 도구를 표시합니다.

## [0.3.145] - 2026-12-04

### Added

- PowerPoint 슬라이드의 글자와 병합 없는 표를 업로드 없이 복사하거나 마크다운 파일로 내려받는 영어 변환기를 추가했습니다.

## [0.3.144] - 2026-12-04

### Fixed

- 영어 PDF 변환 결과에 페이지 번호나 머리말만 나오는 경우에도 스캔 본문을 읽는 전체 페이지 OCR 방법을 안내합니다.

## [0.3.143] - 2026-12-04

### Changed

- 영어 홈의 변환 도구를 원하는 결과별로 정리하고, 파일 없이 써 볼 수 있는 혼합 파일 예제로 연결했습니다.

## [0.3.142] - 2026-12-04

### Added

- 텍스트 PDF의 특정 페이지를 브라우저에서 마크다운으로 변환하고 복사하거나 다운로드하는 영어 도구를 추가했습니다.

## [0.3.141] - 2026-12-04

### Fixed

- PDF 파일이나 페이지 범위를 바꾸면 이전 결과를 구분해 표시하고, 새 변환이 끝나기 전에는 편집기로 보내지 않도록 했습니다. 현재 결과만 전체 복사할 수 있습니다.

## [0.3.140] - 2026-12-04

### Added

- 문서를 편집하는 중에도 사이드바에서 변환 도구를 새 탭으로 열 수 있습니다. 현재 문서나 선택한 내용은 전달하지 않습니다.

## [0.3.139] - 2026-12-04

### Added

- 첫 방문 화면에서 마크다운 파일 하나를 끌어다 놓고 미리 확인한 뒤 새 문서로 열 수 있습니다. 확인하기 전에는 저장하지 않습니다.

## [0.3.138] - 2026-12-04

### Added

- 마크다운 파일이나 붙여넣은 텍스트를 업로드 없이 미리 보고 브라우저에서 PDF로 저장하는 영문 도구를 추가했습니다.

## [0.3.137] - 2026-12-04

### Added

- 영문 CSV·TSV·스프레드시트 붙여넣기 변환과 .md 복사·다운로드를 추가했습니다. 영문 Excel 변환에서 화면에 보인 값이 필요한 경우 이 경로로 이동할 수 있습니다.

## [0.3.136] - 2026-12-04

### Fixed

- CSV·복사한 셀 변환에서 새 입력이 반영되지 않았을 때 이전 표를 실수로 복사하지 않도록 했습니다. 현재 표의 자동 복사가 실패해도 전체 텍스트를 선택할 수 있습니다.

## [0.3.135] - 2026-12-03

### Added

- 영어 Word → Markdown 변환을 추가했습니다. 파일을 업로드하지 않고 .docx를 확인·복사·다운로드할 수 있으며, 영어 Markdown → Word 도구와 서로 이동할 수 있습니다.

## [0.3.134] - 2026-12-03

### Improved

- 한·영 한글 → Word 일괄 변환 화면에서 한컴 저장소 ZIP을 풀고 원본을 선택하는 방법을 안내합니다. ZIP만 잘못 선택하면 기존 파일과 결과를 그대로 유지합니다.

## [0.3.133] - 2026-12-03

### Fixed

- 영문 Markdown → Word 변환 결과가 영문 맞춤법 검사를 기본으로 사용하도록 DOCX 언어를 바로잡았습니다. 한글 변환과 문서 내용은 그대로입니다.

## [0.3.132] - 2026-12-03

### Added

- 영어로 한글 HWP·HWPX 문서를 최대 10개씩 Word로 변환합니다. 파일별 성공·실패와 복구용 마크다운을 확인하고 .docx 또는 ZIP으로 받을 수 있습니다. 파일은 브라우저에서 처리합니다.

## [0.3.131] - 2026-12-03

### Added

- 엑셀 셀이나 CSV를 붙여넣을 때 탭·쉼표·세미콜론을 자동으로 구분합니다. 두 가지 이상으로 읽히면 기존 결과와 입력을 유지하고 구분 기호를 직접 선택하도록 안내합니다.

## [0.3.130] - 2026-12-03

### Added

- 문서 변환 도구 목록에서 PDF → Word, 엑셀 마크다운, OCR처럼 작업 이름을 검색할 수 있습니다. 검색어는 브라우저 안에서만 처리하며, 기존 형식 필터와 함께 쓸 수 있습니다.

## [0.3.129] - 2026-12-03

### Added

- 한글·PDF·Word·PowerPoint·엑셀 혼합 변환을 영어로 제공하고, 공개 한글·PDF 예제와 파일별 누락 안내, ZIP 및 완료 결과 묶음 .md 다운로드를 지원합니다. 파일은 브라우저에서만 처리합니다.

## [0.3.128] - 2026-12-03

### Added

- 한국어·영어 Excel → Markdown 변환에서 파일 없이 두 시트의 공개 예제를 변환하고 복사하거나 내려받을 수 있습니다. 내 파일과 결과는 그대로 유지하며 예제는 실제 사용 통계에 포함하지 않습니다.

## [0.3.127] - 2026-12-03

### Added

- Excel → Markdown 영어 경로를 추가했습니다. 시트 선택, 통합 문서 변환, 오류 안내, 복사와 다운로드를 영어로 이용할 수 있습니다. 원본 시트 이름과 셀 값은 번역하지 않습니다.

## [0.3.126] - 2026-12-03

### Added

- 영어 안내 페이지와 마크다운 → Word 영어 변환을 추가했습니다. 영어 예제, 파일 선택, 오류, 다운로드까지 사용하고 한국어 버전으로 전환할 수 있습니다. 기존 한국어 URL은 그대로입니다.

## [0.3.125] - 2026-12-03

### Added

- 한글·PDF·Word·PowerPoint 혼합 마크다운 변환에 엑셀 .xlsx를 추가했습니다. 표시된 워크시트의 셀 값을 순서대로 읽으며, 숨긴 시트는 내보내지 않습니다. 병합이나 수식 값 누락 등이 발견되면 일부 추출로 표시합니다.

## [0.3.124] - 2026-12-03

### Added

- 마크다운 → Word 변환에서 원본 입력 없이 가상 회의록을 실제 Word 파일로 받아 제목, 목록, 표를 체험할 수 있습니다.

### Fixed

- 마크다운 → Word 변환에서 잘못된 새 파일을 고르거나 읽기를 취소해도 이전 변환 결과를 다시 받을 수 있습니다.

## [0.3.123] - 2026-12-03

### Added

- 같은 스캔 PDF의 연속 범위를 탭 안에 보관하고, 확인이 끝난 연속 페이지를 기존 페이지 번호 그대로 마크다운 한 파일로 받을 수 있습니다. 범위별 다운로드도 유지합니다.

## [0.3.122] - 2026-12-03

### Added

- 스캔 PDF의 인식 결과를 다운로드 없이 마크다운으로 복사할 수 있습니다. 자동 복사가 막히면 전체 내용을 직접 선택할 수 있습니다.

### Fixed

- 내 PDF 결과가 있는 상태에서 공개 예제를 새 탭에서 열어 기존 결과를 유지합니다.

## [0.3.121] - 2026-12-03

### Added

- 한글·PDF·Word·PowerPoint 회의 자료를 함께 변환하는 가이드와 공개 예제 진입점을 추가했습니다. 완료 결과와 일부 추출의 차이, 복사·다운로드·편집의 선택 기준을 안내합니다.

## [0.3.120] - 2026-12-03

### Added

- 혼합 변환에서 완료 결과 묶음을 다운로드하거나 다시 가져오지 않고 이 브라우저의 문서 목록에 한 문서로 추가할 수 있습니다. 현재 문서와 개별 결과는 바뀌지 않습니다.

## [0.3.119] - 2026-12-03

### Fixed

- 혼합 변환에서 글자를 읽지 못한 PDF에만 스캔 PDF 글자 인식을 안내합니다. 글자 인식은 새 탭에서 열려 기존 ZIP과 개별 결과를 그대로 받을 수 있습니다.

### Changed

- 한글·PDF·Word 전용 도구에서 파일을 고르기 전에 혼합 변환으로 이동할 수 있습니다. 한국어·영어 README에서도 지원 형식과 혼합 변환 링크를 안내합니다.

## [0.3.118] - 2026-12-03

### Added

- 혼합 일괄 변환에서 PowerPoint(.pptx)를 한글·PDF·Word와 함께 마크다운으로 바꿀 수 있습니다. 보이는 슬라이드의 제목·본문·기본 표를 옮기고, 확인된 누락은 일부 추출로 표시합니다.

- 혼합 변환에서 완료된 마크다운 묶음을 파일로 받지 않고 복사할 수 있습니다. 자동 복사가 막히면 내용을 직접 선택할 수 있고, 일부 추출·실패 파일은 묶음에서 제외합니다.

## [0.3.117] - 2026-12-03

### Added

- 한글·PDF·Word 혼합 일괄 변환에 파일 끌어놓기를 추가했습니다. 폴더나 지원하지 않는 파일만 놓아도 기존 선택과 결과가 유지됩니다.

## [0.3.116] - 2026-12-02

### Added

- 내 파일을 선택하지 않아도 공개 한글·PDF 두 문서로 혼합 일괄 변환과 마크다운 다운로드를 체험할 수 있습니다. 예제는 문서 목록에 저장하거나 실제 변환 완료에 집계하지 않습니다.

## [0.3.115] - 2026-12-02

### Changed

- 홈 첫 화면에서 한글·PDF·Word 일괄 변환으로 바로 이동할 수 있습니다. 기존 열기·붙여넣기·글자 추출과 전체 변환 도구는 그대로 제공됩니다.

## [0.3.114] - 2026-12-02

### Added

- 혼합 마크다운 변환에서 한글(.hwp·.hwpx), 텍스트 PDF, Word(.docx)를 한 번에 선택할 수 있습니다. 일부 추출 파일은 따로 표시하고 본문 묶음과 편집기 문서 목록 추가 대상에서 제외합니다.

## [0.3.113] - 2026-12-02

### Fixed

- HWP·HWPX 일괄 변환에서 본문 그림을 제외한 파일을 결과 목록에 표시합니다. 본문 다운로드는 그대로 유지하며, 그림은 원본에서 확인할 수 있습니다.

## [0.3.112] - 2026-12-02

### Added

- PDF·Word 마크다운 일괄 변환에서 완료 결과를 원본 파일 이름과 함께 하나의 .md로 받을 수 있습니다. 일부 추출과 실패는 제외하며 기존 ZIP·개별 다운로드도 유지합니다.

## [0.3.111] - 2026-12-02

### Added

- 텍스트 PDF와 Word(.docx)를 한 번에 선택해 마크다운으로 변환할 수 있습니다. 같은 이름은 분리하고, 일부 추출·실패는 파일별로 표시합니다. ZIP을 받거나 변환 완료 파일만 브라우저 문서 목록에 추가할 수 있습니다.

## [0.3.110] - 2026-12-02

### Added

- 변환 도구 목록에서 가지고 있는 파일과 원하는 결과 형식을 각각 또는 함께 선택할 수 있습니다. 단일·일괄 변환과 스캔에서 받을 수 있는 여러 형식을 함께 찾을 수 있습니다.

## [0.3.109] - 2026-12-02

### Fixed

- PDF·Word 일괄 변환 후 ‘편집기 문서 목록 열기’를 누르면 모바일이나 사이드바가 닫힌 상태에서도 문서 목록이 바로 열립니다. 다시 불러와도 목록이 자동으로 반복해서 열리지 않습니다.

## [0.3.108] - 2026-12-02

### Added

- **PDF·Word 일괄 변환에서 편집기로 이어가기:** 정상 변환된 마크다운을 ZIP으로 받은 뒤 다시 가져오지 않아도 문서 목록에 한 번에 추가할 수 있습니다. 클릭한 경우에만 브라우저에 저장하며 기존 문서는 바뀌지 않습니다. 일부 추출 파일은 기존처럼 다운로드할 수 있습니다.

## [0.3.107] - 2026-12-02

### Added

- **여러 Word 문서를 마크다운으로 일괄 변환:** .docx 최대 10개에서 본문과 단순 표를 읽고 파일별 .md 또는 ZIP으로 받습니다. 복잡한 표나 옮기지 못한 본문 요소는 일부 추출로 구분하며, 손상된 파일은 건너뜁니다. 브라우저 밖으로 원본을 보내지 않습니다.

## [0.3.106] - 2026-12-02

### Added

- **여러 PDF를 마크다운으로 일괄 변환:** 텍스트 PDF 최대 10개의 본문과 지원되는 표를 파일별 .md 혹은 ZIP으로 받습니다. 일부만 읽힌 파일은 페이지 안내와 -partial 파일명으로 구분하며, 다른 파일이 실패해도 변환을 계속합니다. 파일은 브라우저에서만 처리합니다.

## [0.3.105] - 2026-12-02

### Added

- **여러 Markdown 파일 바로 열기:** 사용 가이드의 전용 링크로 다중 파일 선택 화면을 바로 엽니다. 지원 범위와 백업 ZIP에서 .md만 꺼내 가져오는 방법을 안내합니다. 저장 완료는 목록 전체가 브라우저에 저장됐을 때만 한 번 집계하며, 파일명·본문·파일 수는 보내지 않습니다.

## [0.3.104] - 2026-12-02

### Added

- **Markdown 여러 파일 가져오기:** 편집기의 Markdown 가져오기에서 UTF-8 `.md`·`.markdown` 파일을 최대 50개(파일당 1 MB, 전체 8 MB) 선택해 브라우저에 한 번에 추가할 수 있습니다. 파일을 업로드하지 않으며, 같은 이름도 별도 문서로 저장합니다. 저장 실패 시 일부 문서만 남지 않고 현재 편집은 그대로 유지됩니다.

## [0.3.103] - 2026-12-02

### Added

- 사이드바의 문서 백업에서 이 브라우저에 저장된 마크다운과 PDF 원본을 ZIP으로 내보낼 수 있습니다. 원본을 수정하거나 서버로 보내지 않습니다.

## [0.3.102] - 2026-12-02

### Added

- 저장한 PDF를 읽는 화면에서 필요한 페이지만 새 마크다운 문서로 옮길 수 있습니다. 추출은 취소할 수 있고, 선택한 범위에 글자 층이 없으면 스캔 PDF 글자 인식으로 이동할 수 있습니다.

## [0.3.101] - 2026-12-02

### Added

- 텍스트 PDF를 최대 10개 골라 편집 가능한 Word 파일로 변환하고 ZIP으로 받습니다. 스캔 등으로 본문을 일부만 읽은 파일은 별도 복구 마크다운으로 구분합니다.

## [0.3.100] - 2026-12-02

### Added

- 글자를 선택할 수 있는 PDF를 최대 10개까지 편집 가능한 한글 HWPX로 변환하고 ZIP으로 받습니다. 읽지 못한 페이지가 섞인 파일은 별도 복구 마크다운으로 구분합니다.

## [0.3.99] - 2026-12-02

### Added

- 스캔 PDF에서 읽지 못했거나 확인이 필요한 페이지만 다시 인식할 수 있습니다. 이미 읽은 페이지와 이전에 확보한 글자는 불필요하게 다시 처리하거나 버리지 않습니다.

## [0.3.98] - 2026-12-02

### Added

- 스캔 PDF 글자 인식 결과에 실제 원본 페이지 수와 현재 범위를 표시합니다. 범위를 다시 입력하지 않고 바로 다음 페이지를 인식할 수 있으며, 파일은 범위별로 받습니다.

## [0.3.97] - 2026-12-02

### Added

- 내 스캔 PDF에 선택한 모든 페이지의 글자를 읽으면 마크다운·Word 외에 한컴오피스 한글에서 편집할 수 있는 HWPX로도 바로 받을 수 있습니다.

## [0.3.96] - 2026-12-02

### Added

- 내 스캔 PDF의 모든 선택 페이지에서 글자를 읽으면 기존 마크다운 결과 옆에서 편집 가능한 Word 파일도 만들 수 있습니다. 확인이 필요한 페이지는 마크다운으로 검토하거나 다시 인식할 수 있습니다.

## [0.3.95] - 2026-12-02

### Fixed

- 페이지 번호나 머리말만 텍스트로 선택되는 스캔 PDF에서 페이지 전체 OCR을 선택해 이미지 본문을 읽을 수 있습니다. 인식하지 못해 기존 PDF 글자만 남긴 페이지는 별도로 표시합니다.

## [0.3.94] - 2026-12-02

### Added

- 텍스트 PDF의 본문과 지원되는 표를 선택한 페이지 범위에서 편집 가능한 한글 HWPX로 바로 변환합니다. 스캔 페이지가 섞여 있으면 Word와 마찬가지로 일부 마크다운과 OCR 안내만 제공합니다.

## [0.3.93] - 2026-12-02

### Added

- 텍스트 PDF의 본문과 지원되는 표를 페이지 전체 또는 지정 범위에서 편집 가능한 Word로 변환합니다. 추출할 글자가 없는 페이지가 있으면 Word 대신 일부 마크다운과 OCR 안내를 제공합니다.

## [0.3.92] - 2026-12-02

### Added

- Word 문서를 최대 10개까지 편집 가능한 한글 HWPX로 변환해 ZIP이나 개별 파일로 받습니다. 다른 파일을 계속 변환하면서 실패와 읽어낸 마크다운 복구를 구분합니다.

## [0.3.91] - 2026-12-01

### Added

- Word를 한글 HWPX로 바꿀 때 일반적인 가로·세로 병합 셀이 있는 표를 편집 가능한 표로 유지합니다. 병합 구조나 내용이 불명확한 문서는 마크다운으로 읽어낸 내용을 제공합니다.

## [0.3.90] - 2026-12-01

### Added

- 한글 HWP·HWPX를 최대 10개까지 편집 가능한 Word 문서로 일괄 변환합니다. 성공한 결과는 개별 파일이나 ZIP으로 받고, 실패한 파일과 Word로 옮기지 못해 마크다운으로 복구한 파일은 따로 표시합니다.

## [0.3.89] - 2026-12-01

### Added

- Word·PowerPoint·Excel을 변환한 뒤 미리보기에 생략된 부분까지 마크다운 전체를 바로 복사할 수 있습니다. 클립보드 권한이 없으면 직접 선택하거나 기존 .md 다운로드를 이용할 수 있습니다.

### Fixed

- Word에서 새 파일 변환에 실패하거나 취소해도 이전 결과가 새 결과로 오인되지 않도록 표시하고, 이전 결과의 편집기 열기를 막았습니다.

## [0.3.88] - 2026-12-01

### Added

- 홈에서 문서 변환 도구를 바로 열고, 가지고 있는 파일 형식으로 가능한 변환을 찾을 수 있습니다. 텍스트 PDF와 스캔 PDF의 경로를 구분했습니다.

## [0.3.87] - 2026-12-01

### Added

- Word .docx의 본문과 기본 표를 설치나 업로드 없이 편집 가능한 한글 .hwpx로 변환합니다. 원본의 첫 데이터 행을 그대로 두고, 복잡한 표나 그림은 읽어낸 마크다운을 제공합니다.

### Fixed

- HWPX 내보내기에서 문서에 포함된 문자 표기(예: `&lt;`)가 다른 문자로 바뀌지 않도록 수정했습니다.

## [0.3.86] - 2026-12-01

### Added

- 한글을 Word로 변환할 때 가로·세로로 병합된 표의 셀도 편집 가능한 Word 표로 유지합니다. 중첩 표 등 지원하지 않는 표는 읽어낸 마크다운으로 받을 수 있습니다.

## [0.3.85] - 2026-12-01

### Added

- 한글 .hwp·.hwpx의 본문과 병합 없는 기본 표를 브라우저에서 편집 가능한 Word(.docx)로 직접 변환합니다. 병합·중첩 표는 Word로 옮기지 않고 읽어낸 마크다운을 제공합니다.

## [0.3.84] - 2026-12-01

### Fixed

- 마크다운 문서를 열거나 페이지에 커서를 놓기만 했을 때 원본 서식이 자동으로 다시 저장되지 않도록 수정했습니다. 실제 편집 내용은 기존처럼 자동 저장됩니다.

## [0.3.83] - 2026-12-01

### Changed

- 문서 편집기 라이브러리(Tiptap)를 3.35.0으로 업데이트했습니다.

## [0.3.82] - 2026-12-01

### Fixed

- 편집 화면에서 마크다운을 내려받을 때 기본 폭의 단순 텍스트 표는 마크다운 표로 저장합니다. 셀을 병합하거나 열 너비 또는 셀 서식을 바꾼 표는 기존 HTML 형식으로 유지합니다.

## [0.3.81] - 2026-12-01

### Changed

- 편집기와 메뉴에서 사용하는 Lucide 아이콘 라이브러리를 1.81.0으로 업데이트합니다. 기존 도구 이름과 동작은 그대로입니다.

## [0.3.80] - 2026-12-01

### Added

- .pptx에서 병합하지 않은 표를 행·열 순서대로 마크다운에 포함합니다. 병합 또는 크기 제한 등으로 건너뛴 표 개수를 보여 줍니다. 이미지로만 된 슬라이드는 이미지 글자 추출 방법을 안내합니다.

## [0.3.79] - 2026-12-01

### Added

- 한글 일괄 변환 화면에 여러 HWP·HWPX 파일을 끌어놓을 수 있습니다. 변환은 버튼을 눌러 시작합니다.

### Fixed

- 일괄 변환 화면에서 잘못된 파일, 폴더, 또는 한도를 넘는 파일을 놓아도 기존에 고른 목록과 다운로드 결과를 지우지 않습니다.

## [0.3.78] - 2026-12-01

### Added

- 파워포인트 .pptx 슬라이드의 제목과 텍스트 상자를 슬라이드 순서대로 마크다운으로 변환합니다. 설치·파일 전송 없이 미리 보거나 다운로드하고, 원할 때만 편집기에 저장할 수 있습니다. 표, 그림, 숨긴 슬라이드와 발표자 노트는 제외합니다.

## [0.3.77] - 2026-12-01

### Fixed

- 엑셀에서 만든 마크다운을 다시 엑셀로 바꿀 수 없는 크기나 행·셀 수일 때, 전체 다운로드는 그대로 두고 결과에서 나눌 방법을 안내합니다. 반대 변환에서는 파일 형식과 용량 오류를 구분하고 붙여넣기 용량을 실제 UTF-8 바이트로 확인합니다.

## [0.3.76] - 2026-12-01

### Added

- 엑셀 통합 문서의 표시된 여러 시트를 원래 순서대로 하나의 마크다운 문서로 변환할 수 있습니다. 빈 시트는 제외하고 숨긴 행이나 열이 있는 시트가 있으면 전체 변환을 중단합니다. 기존 단일 시트 변환도 그대로 사용할 수 있습니다.

## [0.3.75] - 2026-12-01

### Added

- 마크다운 문서에 있는 여러 표를 하나의 엑셀 파일로 받을 수 있습니다. 최대 12개 표를 원래 순서대로 별도 시트에 저장하고, 내려받기 전에 시트별로 확인할 수 있습니다.

## [0.3.74] - 2026-12-01

### Changed

- React와 React DOM을 19.3.1로 함께 업데이트했습니다. 문서 저장 형식은 변경하지 않았습니다.

## [0.3.73] - 2026-12-01

### Fixed

- Word 파일의 제목 행이 지정되지 않은 단순 표도 마크다운 표로 옮깁니다. 열 이름을 자동으로 붙이고 원래 첫 행은 데이터로 보존합니다.

## [0.3.72] - 2026-12-01

### Added

- 엑셀의 지역 설정에 따라 세미콜론으로 저장된 CSV도 변환할 수 있습니다. 파일을 열면 명확한 경우에만 구분 기호를 자동 선택하고 수동으로도 바꿀 수 있습니다.

## [0.3.71] - 2026-12-01

### Changed

- 홈에서 사진·스크린샷 및 스캔 PDF의 글자 추출을 바로 열 수 있습니다. 마크다운 붙여넣기도 주요 시작 버튼 아래로 옮겼습니다.

## [0.3.70] - 2026-12-01

### Changed

- 편집기 UI 상태와 환경설정에 사용하는 Zustand를 5.1.0으로 올렸습니다. 기존 테마·편집 모드 설정과 문서 저장 형식은 그대로 유지합니다.

## [0.3.69] - 2026-12-01

### Added

- 이미지 글자 추출에서 캡처를 클립보드에서 바로 붙여넣거나 PNG·JPG 한 장을 끌어다 놓을 수 있습니다.

## [0.3.68] - 2026-11-30

### Added

- PNG·JPG 사진과 스크린샷에서 한글·영어를 인식해 복사하거나 마크다운으로 받을 수 있습니다. 원본과 결과는 브라우저에서만 처리합니다.

## [0.3.67] - 2026-11-30

### Added

- 스캔 PDF 글자 인식을 내 파일 없이 가상 회의록 예제로 바로 체험할 수 있습니다. 예제 사용은 실제 문서 변환 집계와 구분합니다.

## [0.3.66] - 2026-11-30

### Fixed

- 일반 PDF 변환에서 글자가 없는 페이지를 발견하면 스캔 PDF 글자 인식으로 이어갈 수 있습니다. 이전 다운로드 또는 이번에 추출한 페이지는 그대로 유지됩니다.

## [0.3.65] - 2026-11-30

### Added

- 이미지로 저장된 스캔 PDF에서 한국어·영어 글자를 인식해 마크다운으로 받을 수 있습니다. 원본을 서버에 보내지 않으며 한 번에 최대 5페이지를 처리합니다.

## [0.3.64] - 2026-11-30

### Added

- 마크다운을 붙여넣거나 파일을 열어 편집기에 저장하지 않고 인쇄용 문서를 만들 수 있습니다. 브라우저의 인쇄 창에서 PDF로 저장합니다.

## [0.3.63] - 2026-11-30

### Fixed

- 대용량 페이지 문서를 복제할 때 아직 저장 중인 편집 내용을 먼저 확인합니다. 저장에 실패하면 이전 내용으로 복제하지 않고 원본에 머뭅니다.

## [0.3.62] - 2026-11-30

### Added

- PDF 바로 변환에서 필요한 페이지 범위만 브라우저에서 마크다운으로 변환할 수 있습니다. 추출할 글자가 없는 페이지는 원본 PDF의 페이지 번호로 안내합니다.

## [0.3.61] - 2026-11-30

### Added

- 한글 문서 일괄 변환에서 성공한 본문을 원본 파일명과 함께 하나의 마크다운으로 받을 수 있습니다. ZIP과 개별 다운로드도 그대로 유지합니다.

## [0.3.60] - 2026-11-30

### Added

- CSV·TSV 파일이나 엑셀·Google Sheets에서 붙여넣은 표를 변환한 뒤 파일을 다시 가져오지 않고 편집기에서 새 문서로 열 수 있습니다.

## [0.3.59] - 2026-11-30

### Fixed

- 짧은 텍스트가 들어 있는 501행·50열 엑셀 시트를 크기 제한 안에서도 열지 못하던 문제를 고쳤습니다. 기존 파일 용량과 표 크기 제한은 유지합니다.

## [0.3.58] - 2026-11-30

### Changed

- 마크다운 파서 Marked를 18.3.0으로 업데이트했습니다. 표의 특수문자가 단순 텍스트로 유지되고, 엑셀로 내보낼 수 없는 문자는 기존과 같이 안내합니다.

## [0.3.57] - 2026-11-30

### Added

- 엑셀 시트를 변환한 뒤 다운로드와 재가져오기 없이 현재 브라우저의 새 문서로 바로 열고 편집할 수 있습니다.

### Fixed

- 데이터가 한 열뿐인 엑셀 시트도 마크다운 표로 변환됩니다.

## [0.3.56] - 2026-11-30

### Added

- GitHub나 ChatGPT에서 가져온 마크다운 표 하나를 브라우저에서 엑셀 .xlsx 파일로 만들 수 있습니다. 셀은 텍스트로 저장해 코드의 앞자리 0을 유지하며 파일을 서버에 보내지 않습니다.

### Changed

- 엑셀에서 마크다운으로 변환한 결과에 날짜·백분율·앞자리 0이 저장값과 다를 수 있음을 안내합니다.

## [0.3.55] - 2026-11-30

### Fixed

- 엑셀 표가 시트 중간에서 시작해도 표 바깥의 빈 행·열이 제목으로 들어가지 않습니다. 변환 범위를 표시하고 표 내부의 빈 칸은 유지합니다.

### Changed

- 한글 파일 및 일괄 ZIP 처리에 쓰는 JSZip을 3.10.2로 업데이트했습니다.

## [0.3.54] - 2026-11-30

### Added

- 엑셀 .xlsx 통합 문서에서 시트를 골라 브라우저에서 마크다운 표로 변환할 수 있습니다. 원본은 서버로 전송하지 않으며 수식을 다시 계산하지 않습니다.

## [0.3.53] - 2026-11-30

### Fixed

- PDF 변환 결과를 편집기에서 바로 열었을 때 일부 페이지의 텍스트를 읽지 못했다는 안내를 정상적으로 닫을 수 있습니다.

## [0.3.52] - 2026-11-30

### Added

- PDF 변환 도구에서 마크다운 결과를 내려받아 다시 가져오지 않고 편집기에 바로 열 수 있습니다. 텍스트를 읽지 못한 페이지가 있으면 편집 화면에서도 안내합니다.

## [0.3.51] - 2026-11-30

### Added

- Word에서 마크다운으로 변환한 결과를 다운로드한 뒤 다시 가져오지 않고 편집기에서 바로 열 수 있습니다. 직접 열기를 선택한 경우에만 현재 브라우저에 새 문서로 저장합니다.

## [0.3.50] - 2026-11-30

### Added

- 표 변환에서 탭으로 구분된 TXT와 BOM이 있는 UTF-16 파일을 열 수 있습니다. UTF-8로 읽히지 않는 파일은 한글 Windows 인코딩(CP949)으로 다시 읽을 수 있습니다.

## [0.3.49] - 2026-11-30

### Added

- 엑셀·스프레드시트에서 복사한 셀이나 UTF-8 CSV·TSV를 브라우저에서 마크다운 표로 변환해 복사하거나 .md로 받을 수 있습니다. 원본 파일이나 표 데이터는 서버로 보내지 않습니다.

## [0.3.48] - 2026-11-30

### Fixed

- 문서 목록이나 빠른 열기에서 다른 문서로 이동하기 전에 일반 마크다운의 최신 입력을 저장합니다. 저장하지 못한 경우 원본 편집을 유지합니다.

## [0.3.47] - 2026-11-30

### Fixed

- 일반 마크다운 문서를 복제하기 전에 최신 편집 내용을 저장합니다. 저장에 실패하면 이전 내용의 복사본을 만들지 않고 원본 편집을 유지합니다.

## [0.3.46] - 2026-11-30

### Added

- Word(.docx) 문서를 브라우저에서 마크다운으로 바꾸고 .md로 내려받을 수 있습니다. 본문과 기본 제목·강조, 제목 행이 명시된 단순 표를 옮기며, 파일을 서버에 업로드하지 않습니다.

## [0.3.45] - 2026-11-29

### Added

- PDF를 선택하면 편집기나 문서 목록을 거치지 않고 마크다운으로 변환해 다운로드할 수 있습니다. 모든 처리는 브라우저 안에서 이루어집니다.

## [0.3.44] - 2026-11-29

### Added

- 제목 행과 셀 구조가 있는 PDF의 단순 표를 편집 가능한 마크다운 표로 변환합니다. 구조가 명확하지 않은 경우에는 기존 텍스트 변환을 유지합니다.

## [0.3.43] - 2026-11-29

### Added

- 마크다운을 붙여넣거나 .md 파일을 열어, 제목·목록·표를 편집할 수 있는 Word(.docx)로 다운로드할 수 있습니다. 원문을 서버에 업로드하지 않습니다.

## [0.3.42] - 2026-11-29

### Fixed

- 대용량 문서의 페이지를 시각 또는 분할 보기에서 편집할 때, 다른 탭의 저장본을 덮어쓰지 않습니다. 충돌 시 그 페이지의 초안을 복사하거나 내려받을 수 있습니다.

## [0.3.41] - 2026-11-29

### Added

- 한글과 마크다운 일괄 변환 결과에서 필요한 파일만 개별 다운로드할 수 있습니다. ZIP을 만들지 못해도 성공한 파일은 각각 받을 수 있습니다.

## [0.3.40] - 2026-11-29

### Fixed

- PDF 일부 페이지에서 텍스트를 추출하지 못했을 때 변환한 편집 화면에 해당 페이지를 알려 줍니다. 저장한 마크다운에는 안내문을 추가하지 않습니다.

## [0.3.39] - 2026-11-29

### Fixed

- 큰 문서의 전체 마크다운 소스를 여러 탭에서 편집할 때 다른 탭에서 저장한 페이지를 덮어쓰지 않습니다. 충돌한 소스는 복사하거나 마크다운 초안으로 내려받을 수 있습니다.

### Changed

- 한글·마크다운 양방향 일괄 변환을 한국어·영어 README의 빠른 사용 메뉴에서 바로 열 수 있습니다.

## [0.3.38] - 2026-11-29

### Added

- 마크다운 파일 여러 개를 설치나 가입 없이 브라우저에서 한글 HWPX로 변환하고 ZIP으로 받을 수 있습니다. 파일별 실패를 별도로 표시하고, 원본은 서버에 전송하지 않습니다.

## [0.3.37] - 2026-11-29

### Added

- 여러 HWP·HWPX 문서의 본문과 표를 브라우저에서 마크다운으로 변환해 ZIP으로 내려받을 수 있습니다. 변환하지 못한 파일은 따로 표시하며, 편집기 목록에는 추가하지 않습니다.

## [0.3.36] - 2026-11-29

### Fixed

- 같은 일반 문서를 여러 탭에서 편집할 때 먼저 저장된 내용을 다른 탭의 이전 버전으로 덮어쓰지 않습니다. 충돌한 편집 원문을 현재 탭에서 복사하거나 마크다운으로 내려받을 수 있습니다.

## [0.3.35] - 2026-11-29

### Changed

- 한글 HWPX 가이드에서 복사한 답변의 붙여넣기를 먼저 안내합니다. 마크다운 파일을 여는 방법도 같은 위치에서 계속 사용할 수 있습니다.

## [0.3.34] - 2026-11-29

### Fixed

- 홈에서 한글 문서를 PDF로 저장하는 안내에 바로 갈 수 있습니다. 한글·마크다운 PDF 가이드에서 일반 문서를 가져오면 인쇄를 사용할 수 있는 시각 편집 화면으로 엽니다.

## [0.3.33] - 2026-11-29

### Fixed

- HWPX에 명시된 개요 수준 1~6을 마크다운 제목으로 가져옵니다. 번호 문단, 글머리표와 이름만 제목인 스타일은 이 규칙으로 바꾸지 않습니다. 제목 끝의 해시 기호도 마크다운으로 내보낼 때 보존합니다.

## [0.3.32] - 2026-11-29

### Fixed

- PDF를 읽거나 저장하지 못했을 때 키보드 초점이 파일 선택으로 돌아가 탭을 다시 찾지 않고 재시도할 수 있습니다. 읽기와 저장 중인 상태도 보조기기에 알립니다.

## [0.3.31] - 2026-11-29

### Fixed

- 한글 파일을 읽은 뒤 키보드 초점이 사라지지 않도록 하고, 편집 가능한 새 문서를 여는 버튼과 실패 시 다시 선택하는 안내를 명확하게 표시합니다.

## [0.3.30] - 2026-11-29

### Fixed

- 대용량 문서의 소스 보기에서 수정한 원문과 새 페이지를 함께 저장합니다. 저장이 중단되어도 기존 저장본을 보존하고, 현재 탭에서 수정한 원문을 다시 저장하거나 복사할 수 있습니다.

## [0.3.29] - 2026-11-29

### Fixed
- 예전 버전에서 저장한 큰 문서를 처음 다시 열 때 자동 페이지 분할이 실패해도 원문과 페이지가 서로 다른 상태로 남지 않도록 수정했습니다. 저장된 페이지가 원문과 다르면 덮어쓰지 않고 원문을 복사할 수 있게 안내합니다.

## [0.3.28] - 2026-11-29

### Added
- 한글 파일을 마크다운으로 바꾸는 가이드에 회의록의 실제 변환 전후 예시를 넣었습니다. 표가 유지되는 모습과 제목 서식을 다시 지정해야 하는 경우를 파일을 열기 전에 확인할 수 있습니다.

## [0.3.27] - 2026-11-29

### Fixed
- 예전 한글 Windows에서 만든 CP949 텍스트를 가져올 때 글자가 깨진 채로 저장되는 일을 막았습니다. UTF-8로 읽을 수 없으면 한글 인코딩을 직접 선택하고 미리보기에서 글자를 확인할 수 있습니다.

## [0.3.26] - 2026-11-29

### Fixed
- 한글 HWPX 표를 내보내고 다시 열 때, 백슬래시와 세로줄이 붙은 셀에서 문자가 바뀌거나 옆 셀의 수치가 빠지지 않도록 수정했습니다.

## [0.3.25] - 2026-11-29

### Added
- 한글(HWP·HWPX) 내용을 편집해 PDF로 저장하는 가이드를 추가했습니다. 원본 쪽 모양을 보존해야 할 때는 한글에서 PDF로 저장하는 방법을 안내합니다.

### Fixed
- PDF 인쇄 시 짧은 문서 끝에 빈 페이지가 붙는 문제와, 모바일 인쇄 미리보기가 화면 너비를 바꾸면서 제목이나 최신 편집 내용이 빠질 수 있는 문제를 수정했습니다.

## [0.3.24] - 2026-11-29

### Fixed
- 대용량 마크다운·한글 가져오기와 PDF에서 변환한 문서를 저장할 때, 중간에 저장이 실패해도 문서 목록에 빈 페이지가 남지 않습니다. 다시 시도하면 문서와 모든 페이지가 함께 저장됩니다.

## [0.3.23] - 2026-11-29

### Fixed
- 마크다운을 한글 HWPX로 내보낼 때 표 셀에 들어 있는 지원 형식의 작은 그림을 같은 셀에 저장합니다. 병합 셀과 그림 앞뒤 설명을 유지합니다.

## [0.3.22] - 2026-11-28

### Fixed
- HWPX 표 안의 지원 형식 그림을 같은 셀에 표시하고, 표 병합과 그림 주변 설명을 유지합니다. 시각 편집·자동저장·마크다운 내보내기 후에도 그림이 남습니다.

## [0.3.21] - 2026-11-28

### Fixed
- 한글 파일에서 가져온 지원 형식의 작은 그림이 시각 편집기에서도 표시되고, 다른 내용을 수정하거나 마크다운을 내려받을 때 원본 이미지가 함께 저장됩니다.

## [0.3.20] - 2026-11-28

### Fixed
- 마크다운에서 가져오거나 붙여넣은 글머리표 체크리스트를 화면에서 확인하고 상태를 바꿀 수 있습니다. 일반 목록과 섞지 않은 체크리스트는 수정·자동저장·마크다운 내보내기 후에도 체크 상태를 유지합니다.

## [0.3.19] - 2026-11-28

### Added
- 문서 작업 중에도 사이드바에서 마크다운을 붙여넣어 별도의 새 문서를 만들 수 있습니다. 현재 문서에는 덮어쓰지 않습니다.

### Fixed
- 마크다운 붙여넣기 창에서 문서 단축키를 눌러도 창 뒤에 빈 문서가 생기지 않습니다.

## [0.3.18] - 2026-11-28

### Fixed
- 좁은 편집기에서 도구 모음이 줄바꿈되어 문서를 내보낼 수 있습니다. 아이콘 옆에 ‘내보내기’를 표시해 처음 방문해도 마크다운·한글·PDF 저장 메뉴를 찾을 수 있습니다. (#152)

## [0.3.17] - 2026-11-28

### Fixed
- PDF·한글(HWP/HWPX)·마크다운 파일 열기 창에서 키보드로 파일 선택을 바로 시작할 수 있습니다. Tab이 배경으로 빠지거나 창 뒤의 문서 단축키가 실행되던 문제를 수정했습니다. (#150)

### Changed
- 홈페이지에 검색 결과용 사이트 이름 MDView와 대체 이름 mdview.kr을 명시했습니다. (#149)

## [0.3.16] - 2026-11-28

### Added
- 복사한 답변에 제목 행이 있는 단순 표가 들어 있다면 붙여넣기 창에서 ‘복사한 표 살리기’를 선택할 수 있습니다. 일반 텍스트 붙여넣기는 그대로이며, 병합 셀이나 이미 마크다운으로 작성된 표는 자동으로 바꾸지 않습니다. (#147)

## [0.3.15] - 2026-11-28

### Fixed
- HWPX로 내보낸 파일이 일부 뷰어에서 빈 페이지로 열리던 문제를 수정했습니다. 본문, 여러 페이지에 걸친 표, 삽입 그림, 가로 용지를 독립 뷰어에서 검증했고 가이드 예제도 교체했습니다. (#145)

## [0.3.14] - 2026-11-28

### Fixed
- HWPX로 내보낼 때 표의 각 셀이 올바른 행과 열에 기록됩니다. 병합된 셀이 차지하는 칸도 반영하며, 가이드에서 내려받는 예제 파일에도 같은 수정을 적용했습니다. (#143)

## [0.3.13] - 2026-11-28

### Changed
- GitHub 소개의 첫 화면에서 편집기, PDF 변환 예제, 한글 예제 파일을 더 쉽게 찾을 수 있습니다. (#139)

### Fixed
- 새 문서와 샘플을 저장하지 못하면 다시 시도할 수 있도록 안내합니다. 저장 요청이 진행되는 동안 같은 동작을 반복해도 문서를 중복 생성하지 않습니다. (#140)
- PDF를 확인하는 동안에는 취소할 수 있습니다. 실제로 브라우저에 저장되는 동안에는 상태를 보여 주며, 저장에 실패하면 같은 파일을 다시 열 수 있습니다. (#141)

## [0.3.12] - 2026-11-28

### Added
- PDF 변환 가이드에서 내 파일 없이도 예제 PDF를 브라우저에서 변환해 결과를 확인할 수 있습니다. 예제는 개인 파일 변환과 별도로 집계합니다. (#135)
- ChatGPT 답변을 한글로 옮기는 가이드에 편집 가능한 HWPX 예제 파일을 추가했습니다. 예제 바로 아래에서 내 마크다운을 붙여넣을 수 있습니다. (#136)

### Fixed
- 대용량 마크다운의 ‘저장된 페이지 복제’가 초기 원문 대신 저장된 각 페이지를 모두 복사합니다. 복제에 실패해도 일부만 남지 않고, 편집 중인 원본은 그대로 열려 있습니다. 아직 저장되지 않은 변경은 복제에 포함되지 않습니다. (#137)

## [0.3.11] - 2026-11-28

### Changed
- PDF 변환 가이드에서 변환 전후 예시를 바로 비교할 수 있습니다. (#133)

### Fixed
- PDF를 마크다운으로 변환할 때 페이지 위아래의 숫자만 있는 줄도 남깁니다. 합계나 문서번호를 페이지 번호로 간주해 버리지 않습니다. (#132)
- 대용량 마크다운에서 읽기만 하며 페이지를 넘겨도 저장 원문이 바뀌지 않고, 수정하지 않은 문서는 불필요한 줄바꿈 없이 내보냅니다. (#102)
- 긴 백틱이나 물결표로 감싼 코드 블록 안의 짧거나 혼합된 기호를 종료로 오인해 코드 중간에서 페이지를 나누지 않습니다. 기존 문서는 자동으로 다시 나누지 않습니다. (#101)
- 키보드로 빠른 문서 열기를 실행하면 문서 영역으로 포커스가 이어집니다. (#105)

## [0.3.10] - 2026-11-27

### Changed
- 마크다운 에디터 가이드에서 README.md 등 기존 .md 파일을 바로 열 수 있습니다. 새 문서 작성과 붙여넣기는 그대로 이용할 수 있습니다. (#128)
- 모바일 PDF 뷰어 첫 줄에 ‘마크다운으로 변환’을 표시하고 페이지 이동·확대 도구는 둘째 줄로 분리했습니다. (#129)

### Fixed
- 모바일에서 대용량 마크다운을 열었을 때 성공 알림이 페이지 이동 버튼을 가리지 않습니다. (#127)
- 압축된 기존 .hwp 파일의 본문과 이미지를 읽는 동작을 유지하며 pako를 3.0.3으로 업데이트했습니다. (#109, #130)

## [0.3.9] - 2026-11-27

### Changed
- 마크다운 → HWPX 가이드에서 복사한 AI 답변을 바로 붙여넣어 편집하고 한글 문서로 저장할 수 있습니다. 표가 필요하면 화면에 보이는 표가 아니라 마크다운 원문을 사용하세요. (#124, #125)
- HWP·HWPX와 마크다운 가져오기가 완료되면 미리 정한 진입 경로만 집계합니다. 파일명이나 본문은 기록하지 않습니다. (#125)

### Fixed
- 한글·마크다운 가져오기에서 저장에 실패하면 복사할 수 있게 원문을 남기고, 같은 확인에서 중복 저장을 막습니다. HWP/HWPX 파일을 키보드로 선택할 수 있고, 닫은 Markdown 창으로 오래된 읽기 결과가 돌아오지 않습니다. (#98, #99, #100)
- PDF 파일을 저장할 공간이 부족할 때 사이트 데이터 삭제 대신 백업을 먼저 안내합니다. PDF 텍스트 추출이 실패하거나 중단되어도 작업 중인 페이지의 리소스를 정리합니다. (#96, #97)

## [0.3.8] - 2026-11-27

### Added
- 첫 화면에서 마크다운 텍스트를 붙여넣어 파일 없이 편집 문서를 만들 수 있습니다. (#121)

### Changed
- 마크다운 에디터 가이드에서 새로 쓰거나 기존 마크다운을 붙여넣어 편집할 수 있습니다. 저장된 기존 문서는 바꾸지 않습니다. (#122)
- Tailwind Merge를 3.7.1로 업데이트했습니다. (#112)

## [0.3.7] - 2026-11-27

### Changed
- 한글 변환 가이드에 HWPX 지원과 휴대폰에서 파일을 고르는 방법을 더 명확히 안내합니다. (#119)

### Fixed
- 모바일 사이드바가 HWP·HWPX 및 마크다운 파일 선택을 가리지 않도록 수정했습니다. (#119)
- PDF 변환이나 문서 분할 결과를 화면 읽기 도구가 인식할 수 있게 알립니다. (#106)

## [0.3.6] - 2026-11-27

### Added
- 문서명과 내용 없이, PDF 가져오기·변환 완료에 들어온 경로만 집계합니다. 다시 연 PDF의 진입 경로는 추정하지 않습니다. (#117)

### Changed
- 첫 화면에서 PDF를 편집 가능한 마크다운으로 변환하는 사용법을 바로 열 수 있습니다. (#116)

### Fixed
- 모바일 사이드바에서 PDF 가져오기를 열면 파일 선택창을 가리지 않도록 사이드바를 닫습니다. (#117)

## [0.3.5] - 2026-11-27

### Added
- PDF를 마크다운으로 변환하는 가이드를 추가했습니다. 원본 열기, 변환, 대조와 백업 순서 및 OCR 제한을 안내합니다. (#95)

### Changed
- 한국어·영어 README의 설치 방법을 CI와 일치하도록 수정했습니다. (#104)
- HTML을 마크다운으로 바꾸는 Turndown을 7.2.5로 갱신했습니다. (#110)

### Fixed
- 목차에서 현재 읽고 있는 제목을 보조기술에 전달합니다. (#107)
- PDF 가져오기 대화상자를 닫거나 화면에서 제거할 때 진행 중인 PDF 작업을 종료하고, 늦게 생성된 작업과 파일 읽기 결과도 정리합니다.
- PDF에서 마크다운으로 변환할 때 `&lt;`, `&#65;`처럼 보이는 원문을 엔티티로 해석하지 않고 문자 그대로 유지합니다.
- 한글·일본어·중국어 조합 중 Enter를 누를 때 문서 제목에서 포커스가 이동하거나 폴더 이름·링크가 미리 확정되는 문제 수정
- 빠른 문서 열기에서 조합 중 방향키·Enter·Escape가 문서 선택·닫기를 실행하지 않도록 보호
- 대화상자와 전역 단축키도 조합 중 Escape를 가로채지 않도록 처리하고, 조합 종료 키의 keyCode 229 호환 처리 추가

- 수식 렌더러가 예외로 종료될 때도 원문의 HTML처럼 보이는 문자를 실행 가능한 마크업이 아닌 문자로 보존합니다.
- 빠른 문서 열기에서 Tab으로 이동한 결과에 Enter를 누르면 강조된 다른 문서가 아니라 초점이 있는 문서를 열도록 수정합니다. 검색창의 방향키·Enter 탐색과 결과 버튼의 Space 동작은 유지합니다.
- 데스크톱에서 닫힌 사이드바와 집중 모드에 숨은 사이드바의 컨트롤을 키보드 탐색 및 보조기술에서 제외합니다. 다시 열면 기존 검색·폴더 상태를 유지한 채 접근할 수 있습니다.
- 사이드바 검색 중 일치하지 않는 폴더 문서와 중복 결과를 숨기고, 검색을 지우면 기존 폴더 펼침 상태를 복원합니다. 검색어 양끝 공백은 무시합니다.
- 소스·분할·페이지 분할 편집창에서 Esc 다음 Tab 또는 Shift+Tab으로 초점을 이동할 수 있도록 하고 키보드 사용법을 안내합니다. 기존 들여쓰기와 저장 동작은 유지합니다.
- 문서 목록의 제목 영역을 키보드로 선택해 열 수 있도록 하고 현재 문서와 PDF 종류를 보조기술에 전달합니다. 기존 메뉴 동작과 문서 드래그는 유지합니다.
- 닫힌 목차 패널의 보이지 않는 버튼으로 키보드 초점이 이동하거나 보조기술에 노출되지 않도록 합니다. 열린 목차의 이동 동작은 유지합니다.
- 밝은·어두운 테마에서 상태바의 글자 수, 커서 위치와 저장 상태 문구를 더 선명하게 표시합니다. 상태별 아이콘 색상과 저장 동작은 유지합니다.

### IME 검증 범위
- 표준 조합 플래그와 229 이벤트, 다음 정상 키 동작은 자동 회귀검사로 확인했습니다. 실제 OS·브라우저별 IME 조합 입력은 별도 검증이 필요합니다.

### Tests
- 취소·늦은 작업 생성·읽기 중 닫기·정상 완료와 실제 Markdown 렌더러를 거치는 엔티티 보존 회귀검사를 추가했습니다. 합성 콜백 검사는 실제 브라우저 PDF 작업 검증을 대신하지 않습니다.

## [0.3.4] - 2026-11-14

### Fixed
- 문서 삭제 시 청크의 최신 편집 내용, 문서 정보, 원본 PDF를 하나의 트랜잭션에서 삭제합니다. 어느 단계든 실패하면 전체 삭제를 되돌려 부분 데이터 손실을 방지합니다.

### Tests
- 각 삭제 단계 실패와 재시도, 다른 문서 보호, 일반 문서 및 반복 삭제를 검증하는 회귀 테스트를 추가했습니다.

## [0.3.3] - 2026-11-14

### Changed
- 기여자 설치 과정을 잠금 파일 기반 `npm ci`로 맞추고, 문서 저장·가져오기 QA 및 테스트 데이터 보호 지침을 보강했습니다.

### Fixed
- Google Analytics 초기화를 HTTPS 운영 도메인(`mdview.kr`, `www.mdview.kr`)으로 한정해 로컬·미리보기 테스트가 운영 통계에 포함되지 않도록 합니다. 운영 도메인에서 수행한 QA 접속은 여전히 집계될 수 있으며 과거 통계는 변경하지 않습니다.

## [0.3.2] - 2026-11-13

### Added
- 제목·목록·표·코드 등 8개 예제와 문법 오류 점검을 담은 마크다운 문법 참고 가이드를 추가했습니다. 기존 가이드·사이트맵에서 연결하고 예제별 접근성 이름과 스크롤 영역 역할을 제공합니다.

### Notes
- 현재 체크리스트의 소스 → WYSIWYG 변환 제한과 원문 백업 방법을 안내합니다. 편집기·저장·변환 동작을 바꾸거나 모든 예제의 편집·내보내기 보존을 보증하는 릴리즈가 아닙니다.

## [0.3.1] - 2026-11-13

### Fixed
- 잘못된 주소에서 한국어 404 안내와 사용 가이드·에디터 복귀 링크를 제공합니다. 현재 사이트 주소를 유지하고 자동 이동이나 문서 작업은 실행하지 않습니다.
- 없는 일반·가이드 주소의 HTTP 404와 검색 제외(noindex)를 유지하고, 한국어 제목과 키보드 포커스 표시·스크롤 가능한 안내를 제공합니다.

### Notes
- 기존 PDF·문서 저장·편집 기능이나 도메인 설정은 변경하지 않습니다.

## [0.3.0] - 2026-11-13

### Added
- PDF 열기: 사이드바와 시작 화면의 `PDF` 버튼으로 PDF를 원본 레이아웃 그대로 읽기 전용으로 엽니다. 페이지 이동, 확대·축소, 폭 맞춤, 글자 선택·복사, 원본 다운로드를 지원하고, 화면 근처 페이지만 그려 페이지가 많은 문서도 열 수 있습니다. 글꼴이 포함되지 않은 한글 PDF는 CMap으로 표시합니다.
- PDF → 마크다운 변환: 글자 크기와 줄 간격으로 제목·문단·글머리 목록을 추정해 편집 가능한 새 문서를 같은 폴더에 만듭니다. 스캔한 이미지 PDF는 글자를 추출하지 못하며, 표와 여러 단 배치는 원본과 비교해 확인해야 합니다.
- PDF 원본은 브라우저 IndexedDB(DB 버전 3, `files` 테이블)에 보관되고 문서를 복제하면 함께 복사, 삭제하면 함께 지워집니다. 파일은 서버로 전송되지 않습니다. 최대 100 MB까지 열 수 있고 암호로 보호된 PDF는 아직 열 수 없습니다.

### Changed
- `pdfjs-dist` 6.5 의존성을 추가했습니다. `npm run dev`·`npm run build` 직전에 pdf.js 실행 파일(Worker, CMap, 표준 글꼴, 이미지 디코더)을 `public/pdfjs`로 복사합니다. 이 폴더는 git과 ESLint 검사 대상에서 제외합니다.
- HWP·마크다운 가져오기에서 중복되던 문서 생성 코드를 공통 함수로 합쳤습니다. 동작은 바뀌지 않습니다.

### Tests
- PDF 글자 → 마크다운 조립(문단·제목·목록·쪽 번호 제거·이스케이프), 페이지 배치·배율·위치 유지, PDF 파일 검사 회귀 테스트 19개를 추가했습니다.

### Notes
- 데스크톱 Chromium에서 한글 CID 글꼴 PDF 표시, 페이지 이동, 배율 변경, 글자 선택, 변환, 복제·삭제, 손상·암호 PDF 오류 안내, 390px 화면 폭과 다크 모드를 확인했습니다. Safari·Firefox, 모바일 실기기, 수백 쪽 이상의 실제 PDF는 검증하지 않았습니다.
- PDF 안의 링크는 눌러도 이동하지 않습니다. PDF 전체에서 글자를 찾는 기능은 아직 없으며, 브라우저의 찾기 기능은 화면 근처에 그려진 페이지에서만 글자를 찾습니다.

## [0.2.19] - 2026-11-13

### Fixed
- 웹 앱 manifest의 없는 아이콘 참조를 기존 로고로 교체하고, 아이콘 크기 선언을 실제 PNG 크기에 맞췄습니다.
- 사이트맵·canonical·공유 이미지·가이드 구조화 데이터와 manifest 자산의 회귀검사를 추가했습니다. 저장 방식과 오프라인 지원 범위는 변경하지 않습니다.

### Notes
- 기존 180×180·1024×1024 PNG 자산을 재사용하는 참조 수정입니다. 모든 브라우저의 홈 화면 설치 호환성을 보증하거나 새 PWA 설치 지원을 추가하는 릴리즈가 아닙니다.

## [0.2.18] - 2026-11-12

### Fixed
- 사이드바 검색과 빠른 문서 열기 검색창에 명시적인 접근성 이름을 추가해 입력 중에도 검색 목적을 전달합니다.
- 기본 이름·호출자 지정 이름·빈 입력·한글 입력·빠른 문서 열기 렌더링 회귀검사를 추가했습니다. 키보드 처리와 문서 저장 동작은 변경하지 않습니다.

## [0.2.17] - 2026-11-12

### Fixed
- 릴리즈 노트 생성 시 날짜 형식과 실제 달력 날짜를 확인하고, 제목·주석·구분선만 있는 빈 변경 기록은 게시 전에 차단합니다.
- 윤년, CRLF 줄바꿈, 한글 본문 및 잘못된 날짜·빈 기록 회귀검사를 추가했습니다. 앱 런타임과 문서 저장 동작은 변경하지 않습니다.

## [0.2.16] - 2026-11-12

### Fixed
- 선택적 분석 도구가 오류를 내거나 사용할 수 없을 때 문서·폴더 작업의 후속 처리를 중단하지 않도록 격리
- 정상 이벤트 형식은 유지하며 저장 오류는 숨기지 않음

### Tests
- 분석 오류·비활성화·복구와 실제 폴더 생성 콜백에 대한 회귀 테스트 7개 추가

## [0.2.15] - 2026-11-12

### Added
- 문서가 보이지 않을 때 기기·브라우저 프로필·사이트 주소를 확인하는 저장 위치 안내 추가
- mdview.kr과 www.mdview.kr의 문서 목록을 새 탭에서 확인하는 링크, 안전한 백업 절차 및 앱 정보·README 진입 링크 추가

### Notes
- 문서 저장 방식이나 사이트 주소를 변경하지 않습니다. 자동 이동·동기화·삭제 데이터 복원 기능이 아니며 기존 문서는 그대로 유지됩니다.

## [0.2.14] - 2026-11-12

### Maintenance
- tailwind-merge를 3.5.0에서 3.6.0으로 갱신하고 기존 의존성 PR #14의 변경 이력을 보존
- 실제 `cn` 헬퍼의 조건부 입력, 스타일 충돌, 테마·반응형 변형, slash 문법 및 named container 처리를 검사하는 회귀 테스트 5개 추가

### Notes
- 문서 데이터와 설정 저장 형식, 편집 기능은 변경하지 않습니다. 새 사용자 기능이나 보안 수정으로 소개하지 않는 의존성 유지보수 릴리즈입니다.

## [0.2.13] - 2026-11-12

### Fixed
- 저장한 다크·라이트 모드가 새로고침 직후와 화면 복원 후에도 유지되도록 초기화와 UI 저장소의 테마 설정을 통일
- 시스템 테마 사용 중 운영체제 색상 변경을 반영하고 테마 전환 버튼이 실제 화면과 같은 상태를 표시하도록 수정
- 정보 대화상자가 고정된 이전 버전 대신 현재 패키지 버전을 표시하도록 수정

### Tests
- 명시적 테마와 시스템 설정의 우선순위, 반복 전환·새로고침, 저장소 오류·잘못된 JSON, 구독 정리 회귀검사 추가

### Notes
- 문서 내용과 데이터베이스 구조, 기존 UI 설정 저장 형식은 변경하지 않습니다.
- 한글 입력 보호(#49), PDF 가져오기(#30) 및 별도 검증 중인 문서 편집 개선은 포함하지 않습니다.

## [0.2.12] - 2026-11-12

### Maintenance
- Zustand를 5.0.11에서 5.0.14로 갱신하고 기존 의존성 PR #12의 충돌을 현재 main 기준으로 정리
- 실제 UI store의 설정 복원·저장·구독과 잘못된 저장 JSON 처리 회귀검사 추가

### Notes
- 화면 설정 저장 형식과 문서 데이터베이스 구조는 변경하지 않습니다. 보안 수정이나 새 편집 기능을 주장하지 않는 유지보수 릴리즈입니다.
- 새로고침 시 다크 모드가 실제 화면에 반영되지 않는 기존 문제는 별도 수정 대상입니다.
- 한글 입력 보호(#49), PDF 가져오기(#30) 및 별도 검증 중인 문서 편집 개선은 포함하지 않습니다.

## [0.2.11] - 2026-11-12

### Fixed
- 새로 만드는 샘플 문서의 MDView 링크가 현재 사이트 주소를 유지하도록 수정
- 샘플의 HWPX·PDF 내보내기 범위와 외부 이미지 제한을 실제 동작에 맞춰 안내
- 오프라인 재실행을 보장하는 문구를 제거하고 브라우저별 로컬 저장·동기화 제한·파일 백업 안내 추가

### Notes
- 새로 생성하는 샘플 안내만 바뀌며 이미 저장한 문서와 샘플은 수정하지 않습니다.
- 한글 입력 보호(#49), PDF 가져오기(#30) 및 별도 검증 중인 문서 편집 개선은 포함하지 않습니다.

## [0.2.10] - 2026-11-12

### Maintenance
- CI·CodeQL·Release의 `actions/checkout`을 v7로 갱신 (#18)
- CI·Release의 `actions/setup-node`를 v7로 갱신하고 프로젝트 Node.js 20 설정 유지 (#19)
- CodeQL의 init/analyze 액션을 v4.37.3으로 함께 갱신하고 `security-extended` 분석, 권한 및 주간 일정 유지 (#20)

### Notes
- 애플리케이션 기능과 의존성은 변경하지 않은 자동화 유지보수 릴리즈입니다.
- 한글 입력 보호(#49), PDF 가져오기(#30) 및 별도 검증 중인 문서 편집 개선은 포함하지 않습니다.
- 기존 lint 경고 11개와 v0.2.9에서 기록한 개발 의존성의 moderate 경고 7개는 이 변경의 수정 범위에 포함되지 않습니다.

## [0.2.9] - 2026-11-10

### Security
- 개발·CI 도구의 전이 의존성을 호환 범위 내에서 갱신하여 npm audit high 7건을 해소하고 전체 결과를 26건에서 moderate 7건으로 축소
- 파일 패턴·설정·캐시 처리에 쓰이는 brace-expansion, flatted, js-yaml, picomatch, humanfs의 알려진 취약점 패치 반영

### Notes
- 애플리케이션 소스와 production 의존성은 변경하지 않았으며 production audit 결과는 0건입니다.
- TypeScript ESLint가 사용하는 minimatch의 moderate 경고 7건은 남아 있습니다. 상위 도구의 호환 업데이트가 필요하며 강제 major override는 적용하지 않았습니다.
- IME 입력 보호(#49)와 PDF 가져오기(#30)는 이번 릴리즈에 포함되지 않습니다.

## [0.2.8] - 2026-11-09

### Fixed
- 제목 입력 직후 문서나 보기 모드를 전환하면 저장 대기 타이머가 취소되어 제목이 사라지는 문제 수정
- 문서 제목을 읽기 전 편집을 잠그고, 빠른 문서 재선택과 늦은 읽기 결과로 이전 제목이 덮어쓰이지 않도록 보호
- 제목 읽기·저장 실패를 안내하고 제목 저장 결과가 본문 저장 오류를 가리지 않도록 유지

### Notes
- 이미 저장되지 않고 사라진 제목은 자동 복원되지 않습니다. 브라우저 강제 종료나 저장소 실패까지 저장을 보장하지는 않습니다.

## [0.2.7] - 2026-11-09

### Fixed
- 소스·분할·대용량 분할 보기에서 선택 영역에 Tab을 누르면 본문이 공백으로 덮어써지는 문제 수정
- 선택한 모든 줄의 들여쓰기와 Shift+Tab 내어쓰기를 통일하고 선택 방향·스크롤 위치·선택하지 않은 다음 줄 보존
- 한글·이모지·빈 줄·큰 선택 영역·반복 실행 및 세 편집 경로의 저장 콜백 회귀검사 추가

### Notes
- 이미 덮어써서 저장된 내용은 이 수정으로 자동 복구되지 않습니다.

## [0.2.6] - 2026-11-09

### Fixed
- WYSIWYG에서 새 문서·저장된 문서를 열 때 글자·단어 수가 이전 문서 값으로 남는 문제 수정
- 편집기 초기화와 조용한 콘텐츠 교체에도 통계를 갱신하고, 선택 이동에서는 불필요한 재계산 방지
- 문서 전환 및 마지막 문서 삭제 시 이전 문서 통계 초기화
- 통계 갱신은 문서 편집이나 자동저장을 발생시키지 않으며 소스 보기 원문 계산 방식은 유지

## [0.2.5] - 2026-11-09

### Fixed
- 소스 및 일반 분할 보기에서 글자·단어 수가 0 또는 이전 문서 값으로 남는 문제 수정
- 현재 Markdown 원문을 기준으로 글자(Unicode 코드 포인트, 공백 포함)와 공백 구분 단어 수를 계산하고 원문 기준 표시 추가
- 저장·변환 완료 여부와 무관하게 입력·문서 전환·새로고침 후 원문 통계 표시

## [0.2.4] - 2026-11-09

### Fixed
- 소스/분할 보기 원문을 미리보기 변환보다 먼저 저장하여 느린 Worker나 문서·보기 전환으로 입력이 저장되지 않는 문제 수정
- 문서별 저장 순서를 보장하고, 문서를 다시 열 때 진행 중인 저장을 기다리며 이전 문서 상태가 새 문서로 저장되지 않도록 보호
- 변환 중 오래된 시각 편집과 내보내기를 잠그고 Ctrl+S가 최신 Markdown 원문을 저장하도록 수정
- HTML만 변경되었을 때 취소되던 자동 저장을 편집 이벤트 기반 저장으로 교체

### Notes
- 저장 오류는 상태 표시로 안내합니다. 브라우저 강제 종료나 저장소 접근 실패까지 저장을 보장하지는 않습니다.

## [0.2.3] - 2026-11-09

### Fixed
- Webpack으로 Worker를 실행 가능한 JavaScript로 빌드하여 HWP/HWPX 변환 및 대용량 Markdown 처리를 복구하고 원본 TypeScript 산출물을 차단하는 빌드 검사 추가
- Markdown Worker 생성·실행·응답·시간 초과 오류 시 동기 변환으로 복구해 저장 흐름이 무한 대기하지 않도록 수정
- 분할 보기의 오래된 비동기 변환 결과가 새 입력이나 다른 문서에 적용되지 않도록 보호

### Notes
- 이미 저장되지 않은 변경은 자동 복구되지 않습니다. Worker 실패 시 동기 변환은 큰 문서에서 잠시 화면을 지연시킬 수 있습니다.

## [0.2.2] - 2026-11-09

### Fixed
- WYSIWYG 편집기에서 인라인·블록 수식의 LaTeX 원문을 별도 노드 속성으로 보존해 모드 전환·저장·다시 열기 시 일반 텍스트로 바뀌는 문제 수정
- 실제 편집기 스키마와 Markdown 변환을 통과하는 반복 저장·복원 회귀 테스트 추가

### Notes
- 수식 내용 수정은 소스 모드에서 가능합니다. 이미 일반 텍스트로 저장된 과거 수식은 이 수정으로 자동 복구되지 않습니다.

## [0.2.1] - 2026-11-09

### Security
- 수식 렌더링 라이브러리를 KaTeX 0.18.2 수정판으로 업데이트
- 에디터 확장 및 ProseMirror를 호환 수정판으로 갱신하고 더 이상 사용되지 않는 Markdown 전이 의존성 제거
- 문서 ID 생성 및 소스맵 처리 의존성의 보안 수정판 반영

### Notes
- 프로덕션 의존성 감사 0건은 검사 시점 기준이며 개발 도구 및 모든 보안 위험의 해소를 뜻하지 않습니다.
- PDF 가져오기는 이 버전에 포함되지 않습니다.

## [0.2.0] - 2026-11-09

### Added
- HWP·HWPX → 마크다운, 마크다운 → HWPX/PDF 및 에디터 사용 가이드 4개와 가이드 모음
- 첫 방문 화면에 파일 가져오기, 새 문서, 샘플 체험과 작업별 가이드 진입점
- 문서 내용·파일명 없는 고정값 GA4 시작 이벤트와 진입 테스트

### Changed
- 좁은 화면에서 툴바 줄바꿈·44px 터치 영역과 가져오기/내보내기 모달의 본문 스크롤 제공
- 한·영 README 상단에 실제 서비스·작업별 가이드를 연결하고 HWPX 출력 및 오프라인 지원 범위를 명확히 설명
- 가이드별 검색 메타데이터, canonical, 내부 링크와 사이트맵 추가
- 모바일 확대 기능 허용 및 PDF 인쇄 시 편집 영역 스크롤 제한 해제

### Deprecated
- _아직 항목 없음_

### Removed
- _아직 항목 없음_

### Fixed
- 모바일 툴바 상위 컨테이너의 44px 높이 제한을 제거하고 집중 모드에서 숨긴 컨트롤의 키보드 접근 차단
- HWPX 10개 이상 섹션의 본문 순서와 병합 셀 XML 문자 이중 표시 수정
- HWP 가져오기 파일 읽기·Worker 실패 시 진행 상태 정리, 닫기/교체/언마운트 시 취소와 늦은 결과 무시
- 가져오기 실패 후 같은 파일을 다시 선택할 수 있도록 파일 입력 초기화
- 연결되지 않았던 HWPX·PDF 내보내기를 툴바 메뉴에서 실행할 수 있도록 복구
- 소스 모드의 최신 마크다운 내보내기와 부분 출력 위험이 있는 PDF 모드 제한
- PDF 인쇄 종료 후 제목·임시 요소 정리와 반복 실행 처리
- 기존 React 상태·ref 처리 및 슬래시 명령 타입의 lint 오류

### Maintenance
- 릴리즈 전 lint·타입 검사·회귀 테스트·빌드 검증 필수화
- 기여 문서와 공개 신고·PR 양식에 검증 범위 및 개인정보 보호 안내 추가

### Notes
- PDF 가져오기와 추가 의존성 보안 수정은 아직 포함하지 않음 (#29, #30 미병합)
- 자동 검사와 운영 HTTP 검증은 통과했으나 실제 모바일 기기·한글 앱·PDF 인쇄 결과는 미검증
- 알려진 의존성 감사 항목이 남아 있으며 보안 업데이트를 계속 검토 중

### Security
- Next.js 및 해당 ESLint 설정을 16.4.5 수정판으로 업데이트하고 관련 전이 의존성 보안 패치 반영

---

## [0.1.0] - 2026-05-28

초기 공개 코드의 당시 변경 기록입니다. v0.1.0 Git 태그와 GitHub Release는 게시되지 않았습니다. 아래 기능 목록은 당시 기록이며 현재 검증 범위와는 구분합니다.

### Added

#### 편집 코어
- TipTap 3 기반 블록 기반 WYSIWYG 마크다운 에디터
- 슬래시(`/`) 명령어로 블록 타입 전환·삽입
- 드래그 앤 드롭 블록 재배치
- 버블 메뉴(인라인 서식)
- 헤딩, 리스트, 코드 블록, 인용문, 체크리스트, 테이블, 이미지, 수평선
- 마크다운 ↔ HTML 양방향 변환

#### HWP 브릿지
- HWP/HWPX 파일 임포트 → 마크다운 변환 (Web Worker)
- 마크다운 → HWPX 내보내기
- 테이블 변환 (병합셀, HTML 폴백)
- 이미지 추출·임베딩 (BinData ↔ Base64)

#### 데이터 레이어
- IndexedDB 기반 로컬 저장 (Dexie.js)
- 자동저장
- 폴더·즐겨찾기·태그로 문서 조직화
- FlexSearch 기반 전문 검색 (Web Worker 실행)

#### 사용자 경험
- 다크/라이트 테마 (시스템 설정 연동)
- 키보드 단축키 (서식·네비게이션·블록 조작)
- 빠른 열기 (Cmd+P)
- 파일 드롭 (전체 화면 드롭존)
- 빈 상태 디자인 + 샘플 문서 생성 버튼
- 토스트 알림 (Sonner)
- 반응형 디자인 (데스크톱·태블릿·모바일)

#### 고급 렌더링
- 코드 블록 구문 강조 (Shiki)
- 수식 렌더링 (KaTeX, 블록·인라인)
- 각주 표시
- 목차(TOC) 자동 생성
- Split View / Source View 전환

#### 입출력
- 마크다운(`.md`) 파일 임포트·내보내기
- PDF 내보내기 (인쇄용 스타일)
- HWP/HWPX 파일 임포트·내보내기

#### 성능 최적화
- 대용량 HWP(1000+ 페이지) 임포트 페이지 프리즈 방지
  - Worker 이미지 200KB/30개 제한
  - 2MB 콘텐츠 가드
  - htmlToMarkdown 300ms 디바운스
  - 300KB+ 자동 소스 뷰 전환
- 대규모 문서 WYSIWYG 페이지네이션 (청크 분할 편집)
- Web Worker 기반 파싱·검색

#### PWA / SEO
- PWA 지원 (Service Worker, manifest, offline)
- SEO 메타태그, JSON-LD 구조화 데이터
- sitemap.xml, robots.txt 동적 생성

### Notes
- `private: true` (npm 미공개), 코드만 GitHub 공개
- 라이선스: Apache-2.0

---

[Unreleased]: https://github.com/revfactory/mdview/compare/v0.3.136...HEAD
[0.3.136]: https://github.com/revfactory/mdview/compare/v0.3.135...v0.3.136
[0.3.135]: https://github.com/revfactory/mdview/compare/v0.3.134...v0.3.135
[0.3.134]: https://github.com/revfactory/mdview/compare/v0.3.133...v0.3.134
[0.3.133]: https://github.com/revfactory/mdview/compare/v0.3.132...v0.3.133
[0.3.132]: https://github.com/revfactory/mdview/compare/v0.3.131...v0.3.132
[0.3.131]: https://github.com/revfactory/mdview/compare/v0.3.130...v0.3.131
[0.3.130]: https://github.com/revfactory/mdview/compare/v0.3.129...v0.3.130
[0.3.129]: https://github.com/revfactory/mdview/compare/v0.3.128...v0.3.129
[0.3.128]: https://github.com/revfactory/mdview/compare/v0.3.127...v0.3.128
[0.3.127]: https://github.com/revfactory/mdview/compare/v0.3.126...v0.3.127
[0.3.126]: https://github.com/revfactory/mdview/compare/v0.3.125...v0.3.126
[0.3.125]: https://github.com/revfactory/mdview/compare/v0.3.124...v0.3.125
[0.3.124]: https://github.com/revfactory/mdview/compare/v0.3.123...v0.3.124
[0.3.123]: https://github.com/revfactory/mdview/compare/v0.3.122...v0.3.123
[0.3.122]: https://github.com/revfactory/mdview/compare/v0.3.121...v0.3.122
[0.3.75]: https://github.com/revfactory/mdview/compare/v0.3.74...v0.3.75
[0.3.74]: https://github.com/revfactory/mdview/compare/v0.3.73...v0.3.74
[0.3.73]: https://github.com/revfactory/mdview/compare/v0.3.72...v0.3.73
[0.3.64]: https://github.com/revfactory/mdview/compare/v0.3.63...v0.3.64
[0.3.63]: https://github.com/revfactory/mdview/compare/v0.3.62...v0.3.63
[0.3.62]: https://github.com/revfactory/mdview/compare/v0.3.61...v0.3.62
[0.3.61]: https://github.com/revfactory/mdview/compare/v0.3.60...v0.3.61
[0.3.60]: https://github.com/revfactory/mdview/compare/v0.3.59...v0.3.60
[0.3.59]: https://github.com/revfactory/mdview/compare/v0.3.58...v0.3.59
[0.3.58]: https://github.com/revfactory/mdview/compare/v0.3.57...v0.3.58
[0.3.57]: https://github.com/revfactory/mdview/compare/v0.3.56...v0.3.57
[0.3.56]: https://github.com/revfactory/mdview/compare/v0.3.55...v0.3.56
[0.3.29]: https://github.com/revfactory/mdview/compare/v0.3.28...v0.3.29
[0.3.28]: https://github.com/revfactory/mdview/compare/v0.3.27...v0.3.28
[0.3.27]: https://github.com/revfactory/mdview/compare/v0.3.26...v0.3.27
[0.3.26]: https://github.com/revfactory/mdview/compare/v0.3.25...v0.3.26
[0.3.25]: https://github.com/revfactory/mdview/compare/v0.3.24...v0.3.25
[0.3.24]: https://github.com/revfactory/mdview/compare/v0.3.23...v0.3.24
[0.3.23]: https://github.com/revfactory/mdview/compare/v0.3.22...v0.3.23
[0.3.22]: https://github.com/revfactory/mdview/compare/v0.3.21...v0.3.22
[0.3.21]: https://github.com/revfactory/mdview/compare/v0.3.20...v0.3.21
[0.3.20]: https://github.com/revfactory/mdview/compare/v0.3.19...v0.3.20
[0.3.19]: https://github.com/revfactory/mdview/compare/v0.3.18...v0.3.19
[0.3.18]: https://github.com/revfactory/mdview/compare/v0.3.17...v0.3.18
[0.3.17]: https://github.com/revfactory/mdview/compare/v0.3.16...v0.3.17
[0.3.16]: https://github.com/revfactory/mdview/compare/v0.3.15...v0.3.16
[0.3.15]: https://github.com/revfactory/mdview/compare/v0.3.14...v0.3.15
[0.3.14]: https://github.com/revfactory/mdview/compare/v0.3.13...v0.3.14
[0.3.13]: https://github.com/revfactory/mdview/compare/v0.3.12...v0.3.13
[0.3.12]: https://github.com/revfactory/mdview/compare/v0.3.11...v0.3.12
[0.3.11]: https://github.com/revfactory/mdview/compare/v0.3.10...v0.3.11
[0.3.10]: https://github.com/revfactory/mdview/compare/v0.3.9...v0.3.10
[0.3.9]: https://github.com/revfactory/mdview/compare/v0.3.8...v0.3.9
[0.3.8]: https://github.com/revfactory/mdview/compare/v0.3.7...v0.3.8
[0.3.7]: https://github.com/revfactory/mdview/compare/v0.3.6...v0.3.7
[0.3.6]: https://github.com/revfactory/mdview/compare/v0.3.5...v0.3.6
[0.2.13]: https://github.com/revfactory/mdview/compare/v0.2.12...v0.2.13
[0.2.12]: https://github.com/revfactory/mdview/compare/v0.2.11...v0.2.12
[0.2.11]: https://github.com/revfactory/mdview/compare/v0.2.10...v0.2.11
[0.2.10]: https://github.com/revfactory/mdview/compare/v0.2.9...v0.2.10
[0.2.9]: https://github.com/revfactory/mdview/releases/tag/v0.2.9
[0.2.8]: https://github.com/revfactory/mdview/releases/tag/v0.2.8
[0.2.0]: https://github.com/revfactory/mdview/releases/tag/v0.2.0
[0.1.0]: https://github.com/revfactory/mdview/tree/5718680
