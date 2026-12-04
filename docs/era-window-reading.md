# ERA WINDOW 읽기 영역

앨범 정보 오른쪽에는 AI 요약, 그 아래에는 선택한 곡의 가사 영역을 둡니다. 풍경 위에는 패널을 추가하지 않습니다. 앨범 검색·곡 선택·재생·음량·다른 시간 이동은 풍경 아래 가로 조작부에 모읍니다. 앨범 자료 출처는 하단 탐색 복귀 버튼 왼쪽에 둡니다.

## 자료 범위

`public/data/era-window-reading.json`은 **저장형 AI 해석** 자료입니다. 2026-12-04부터 AI 요약 영역은 가사의 이야기·감정·메시지를 짧게 설명하는 용도로 사용합니다. 현재 공식 재생이 연결된 8곡(RUN, Butterfly, Intro: Serendipity, DNA, Black Swan, ON, Dynamite, Butter)의 설명을 제공합니다. 벅스·멜론에 게시된 가사 또는 기획사 곡 해설을 근거로 작성했으며, 각각 `basis`와 출처를 기록했습니다. 실시간 AI 호출 결과가 아닙니다. AI의 해석이 포함되므로 화면에 검토 전 상태를 표시합니다.

앨범은 MusicBrainz release-group ID로 구분하고, 수록곡 자료는 해당 앨범 내부의 `catalogSongId`, `id`, `recording_id`로만 찾습니다. `summary_kind: lyrics-meaning` 및 확인 가능한 근거 종류가 있는 곡 요약만 표시합니다. 곡 설명이 없으면 준비 상태를 표시합니다. 기존 앨범 소개 7건은 보관하되 곡의 가사 요약으로 대신 표시하지 않습니다. 제목이 비슷한 다른 곡이나 리믹스의 내용을 대신 보여주지 않습니다. 전체 83개 연결 곡이나 211개 앨범의 해설이 모두 준비된 것은 아닙니다.

## 가사 연결

현재 가사 원문 데이터는 없습니다. 가사 영역은 곡명과 미연결 상태를 표시합니다. 사용자가 제공하거나 표시 권한이 확인된 가사를 추가할 때는 아래 구조를 사용합니다. `display_allowed`, 권리 표기와 HTTPS 출처를 모두 갖춘 항목만 화면에 표시합니다. 허가 확인은 입력 담당자가 수행해야 합니다.

```json
{
  "lyrics": {
    "ALBUM_RELEASE_GROUP_ID": {
      "SONG_ID": {
        "text": "표시가 허용된 원문",
        "display_allowed": true,
        "rights": "권리자 및 이용 근거",
        "source": { "label": "원문 출처", "url": "https://example.com/source" }
      }
    }
  }
}
```

요약은 130px, 가사는 140px 높이를 넘으면 각 영역 안에서 스크롤할 수 있습니다. 두 영역은 키보드로도 접근할 수 있습니다. 휴대폰에서는 풍경 아래 검색·재생 조작부, 앨범 정보, 요약, 가사, 플레이어 순서로 표시됩니다.

## 확인

`node --test experiments/era-window-reading.test.mjs experiments/music-catalog.test.mjs`와 `npm run build`를 실행합니다. 이 변경에 포함된 자동 검사는 15개입니다. 브라우저에서는 앨범·곡 전환 후 해설이 해당 곡의 내용으로 바뀌는지, 설명이 없는 곡에서 앨범 소개가 대신 나오지 않는지, 버튼과 플레이어가 정렬되는지, 휴대폰에서 가로 넘침이 없는지 확인합니다.

2026-12-03 로컬 확인 결과: 음악·요약 검사 14개와 별도 홈 검사 5개를 합친 총 19개, 프로덕션 빌드, `git diff --check`가 통과했습니다. 이후 PC 브라우저 제어 연결이 끊겨 이번 배치의 데스크톱·모바일 렌더링 검수는 완료하지 못했습니다. 로컬 서버 상태 확인에서도 소켓 접근 오류가 발생했습니다. 코드 저장 및 빌드 성공을 실제 화면 검수 완료로 간주하지 않습니다.

2026-12-04 재개 결과: 최신 main `7e7ba63`의 팀 자료 메뉴를 유지하면서 음악 자료실 공급자를 통합했습니다. 공통 홈 파일 충돌은 양쪽 기능을 모두 유지해 해결했고, 나머지 기존 로컬 파일 27개는 내용이 보존됐음을 확인했습니다. 이 변경의 자동 검사 14개와 별도 로컬 홈 회귀 검사 5개, 빌드 및 공백 검사가 통과했습니다. PC 브라우저 제어 도구가 제공되지 않았으며, 별도 Chrome·Edge 검수 실행도 화면과 DOM을 반환하지 않아 실제 화면 검수는 여전히 미완료입니다. 플레이어의 실제 재생과 음량 동작도 이번 재개 작업에서 확인하지 못했습니다.

최신 main에 추가된 `TeamCatalog`의 곡 190건은 앨범 식별자가 없는 별도 검토 대기 자료입니다. 해당 메뉴는 보존했으며 제목·발매일만으로 ERA WINDOW의 앨범에 임의 연결하지 않았습니다. 전체 곡의 재생·가사·요약 연결을 완료했다는 의미가 아닙니다.

2026-12-04 감상 조작부 검수: 앨범 검색과 선택, 곡 전환, 다른 앨범 이동, 검색 결과 없음 및 Esc로 목록만 닫기를 브라우저에서 확인했습니다. 390px 화면의 가로 넘침을 검사했습니다. 글자 크기는 기존 스타일로 복원했고 재생 가능·불가 상태의 대비를 구분했습니다. 최종 변경은 자동 검사 15개와 프로덕션 빌드를 통과했습니다. YouTube가 오류 150으로 제한하는 영상은 그대로 비활성화되며, 전체 영상 재생을 보장하지 않습니다.

## 2026-12-04 순차 마무리 검수 (최신)

아래는 GitHub 반영 전 완료한 로컬 검수 기록입니다. 위의 83곡 수치는 보완 이전 기록입니다. 현재 음악 자료실 211개 항목은 유지하고, 감상용 5개 앨범의 표시 목록을 48곡으로 보완하여 전체 연결 항목은 123곡입니다. 수집 원본 `bts_music.json`, SQLite, RAG 근거와 TeamCatalog는 수정하지 않았습니다.

| 앨범 | 표시 트랙 수 | 목록 기준·출처 |
|---|---:|---|
| 화양연화 pt.2 | 9 | [Weverse Shop](https://shop.weverse.io/ko/shop/KRW/artists/2/sales/7) |
| LOVE YOURSELF 承 ‘Her’ | 9 | [Weverse Shop](https://shop.weverse.io/ko/shop/CNY/artists/2/sales/5), 히든 트랙 2곡 제외 |
| MAP OF THE SOUL : 7 | 20 | [Weverse Shop](https://shop.weverse.io/ko/shop/USD/artists/2/sales/3398), 디지털 전용 ON (Feat. Sia) 포함 |
| BE | 8 | [BIGHIT 보관 페이지](https://ibighit.com/legacy/bts/be-en.html) |
| Butter | 2 | [멜론 디지털 싱글](https://www.melon.com/album/detail.htm?albumId=10612483), 2021.05.21 버전. 원본 페이지는 이번 조회 환경에서 읽을 수 없었으며 접근 재확인 필요. 7월 CD 트랙과 혼합하지 않음 |

보완 목록은 `src/era-window-tracklists.js`에서 관리합니다. 새 ID는 앨범 ID와 트랙 번호로 범위를 한정한 표시용 ID이며, MusicBrainz recording ID나 RAG 근거 ID를 새로 만든 것이 아닙니다. 기존 공식 미디어 8곡의 BTS ID와 요약 연결은 보존했습니다. 영상·해설이 없는 곡은 다른 곡의 자료로 대체하지 않고 준비 상태를 표시합니다.

### 실제 재생 확인

로컬 `http://127.0.0.1:8766/#home`의 브라우저에서 확인한 결과입니다. 전곡 완주·음질·모든 브라우저 및 지역에서의 재생을 보증하는 검사는 아닙니다.

| 곡 | 확인 결과 |
|---|---|
| RUN | 원본 `wKysONrSmew`, 대체 공식 음원 `LYUCYSszl7w` 모두 오류 150 |
| Butterfly | 재생 중 이벤트 확인 |
| Intro: Serendipity | 재생 중 이벤트 확인 |
| DNA | 재생 중 이벤트 확인 |
| Black Swan | 재생 중 이벤트 확인 |
| ON | 원본 `gwMa6gpoE9I`, 대체 공식 MV `mPVDGOVjRQ0` 모두 오류 150 |
| Dynamite | 재생 중 이벤트 확인 |
| Butter | 재생 중 이벤트 확인 |

YouTube 공식 오류 정의: https://developers.google.com/youtube/iframe_api_reference#onError
대체 영상 출처: https://www.youtube.com/watch?v=LYUCYSszl7w 및 https://www.youtube.com/watch?v=mPVDGOVjRQ0

같은 곡·앨범 재선택 시 준비 상태만 초기화되는 문제를 수정했습니다. 오류 뒤 늦게 도착한 상태 이벤트가 실패 사유를 덮어쓰지 않게 했고, 오류 원인별 안내와 다시 연결 버튼을 추가했습니다. RUN·ON은 사용자가 대체 공식 영상 연결을 선택할 수 있지만, 검수 환경에서는 대체 영상 역시 제한됐습니다. 첫 진입 및 화양연화 앨범 선택 시에는 재생을 확인한 Butterfly를 선택하며, RUN을 직접 지정하는 기존 진입은 유지합니다.

브라우저에서 음량 슬라이더 0 변경, 같은 곡 재선택 후 버튼 활성 유지, 곡 전환과 닫기 후 iframe 제거, 미연결 곡의 버튼 비활성화 및 요약 준비 표시를 확인했습니다. 음량의 실제 청감은 측정하지 않았습니다.

### 반응형·회귀 검수

실제 앱을 iframe 안에 표시해 **320·360·390·768·1024·1100·1280·1440px**에서 검사했습니다. 각 너비의 앱 대화상자에서 scrollWidth가 clientWidth를 넘지 않았고 조작부 사이의 겹침을 확인하지 못했습니다. 390px에서 긴 곡명과 앨범 검색, 검색 결과 없음, Esc로 검색 목록만 닫히는 동작을 확인했습니다. 이는 브라우저 너비 검사이며 실제 휴대폰 터치·운영체제 검수와 구분합니다. 임시 검수 HTML은 dist에만 생성했으며 최종 빌드 때 제거됩니다.

`node --test experiments/era-window-reading.test.mjs experiments/music-catalog.test.mjs experiments/era-window-playback.test.mjs experiments/home-service-checks.test.mjs`: **26개 통과**. `npm run build` 및 `git diff --check` 통과.

남은 콘텐츠 범위: 40개 보완 트랙의 영상·해설, 전곡 가사 원문, 나머지 206개 항목의 전용 풍경. 이번 변경에서 임의의 영상·가사·해설은 생성하거나 연결하지 않았습니다.
