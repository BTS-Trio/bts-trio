# ERA WINDOW 공식 표지 대조 및 풍경 교체

확인일: 2026-12-03 (KST)

대상은 현재 ERA WINDOW에 연결된 앨범·디지털 싱글 5개 전체다. BTS의 전체 음반 목록이나 멤버 솔로 전체를 검수했다는 뜻은 아니다.

공식 BIGHIT MUSIC 페이지에 표시되는 표지를 직접 확인하고 원본을 내려받았다. 아래 색감은 표지를 보고 정한 디자인 참고값이며, 공식 브랜드 색상 규정이나 정밀 추출 결과가 아니다.

| 등록 음반 | 공식 표지에서 확인한 특징 | 새 AI 풍경 |
| --- | --- | --- |
| 화양연화 pt.2 | 하늘색·흰색, 푸른 나비 | 밝은 하늘색 호수와 나비 |
| LOVE YOURSELF 承 Her | 흰 바탕, 파랑·보라·분홍·복숭아색 꽃선 | 흰 꽃과 파스텔빛 들판 |
| MAP OF THE SOUL : 7 | 흰 바탕, 겹겹의 파랑·청록, 노랑 | 푸른 호수와 흰 설산, 노란 햇살 |
| BE | 흰 바탕, 검정 문자, 회색 필기 | 밝은 은빛 안개와 흑백 호수 |
| Butter | 선명한 노랑, 검정 문자·외곽선 | 버터색 햇살과 황금빛 해변 |

## 공식 출처와 로컬 파일

공식 정보 페이지:

- https://ibighit.com/ko/bts/discography/detail/hwayangyeonhwa-pt2
- https://ibighit.com/ko/bts/discography/detail/love_yourself-her
- https://ibighit.com/ko/bts/discography/detail/map_of_the_soul-7
- https://ibighit.com/ko/bts/discography/detail/be
- https://ibighit.com/ko/bts/discography/detail/butter

표지 원본 이미지:

- 화양연화 pt.2: https://ibighit.com/public/bts/images/bts/discography/hwayangyeonhwa-pt2/album-cover.jpg
- Her: https://ibighit.com/public/bts/images/bts/discography/love_yourself-her/album-cover.jpg
- 7: https://ibighit.com/public/bts/images/bts/discography/map_of_the_soul-7/img01.jpg
- BE: https://ibighit.com/public/bts/images/bts/discography/be/rwXJxHlQ87gEiJJynB1pmScl.jpg
- Butter: https://ibighit.com/public%2FalbumThumbnail%2F2026-01-16_229_butter-cover%2520%281%29.jpg

Butter는 2021-05-21 디지털 싱글에 맞춰 공식 디스코그래피 목록의 노란 표지를 사용했다. 주황색 Butter 싱글 CD 표지와 혼동하지 않는다.

`public/era-window/covers/<앨범 ID>.jpg`는 위 공식 표지 원본을 보존한 파일이다. 저작권은 원 권리자에게 있으며, 앱의 작은 표지와 공식 출처 링크에 사용한다. `public/era-window/landscapes/<앨범 ID>.webp`는 해당 표지의 색감에서 착안해 새로 생성한 AI 풍경이다. 공식 이미지·공식 촬영 장소·실제 장소 사진으로 표시하지 않는다. 화면의 안내와 이미지 대체 텍스트에도 AI 창작임을 표기한다. 폴더의 README에 파일별 용도와 관리 방법을 기록했다.

## 구현 및 검수

- 창 안의 정보 패널, 공통 은하 배경, 별·달·산·꽃 CSS 장식과 어두운 색상 덮개를 제거했다.
- 앨범명·발매일·선택 곡명·공식 표지를 창 아래로 옮겼다.
- 앨범별 독립 풍경 5장과 참고 색감을 연결했다. 원본 표지는 변경하지 않았다.
- 곡 ID, 동영상 ID, 발매일, RAG 자료와 홈의 기존 동작은 보존했다. Butterfly의 채널 표시만 실제 임베드에 표시된 BTS - Topic으로 바로잡았다.
- `npm run build`, 수집 자료 검색 검사, 등록 곡 ID·이미지 파일 연결 검사를 진행한다. 검수 결과는 PR에 기록한다.
- 로컬 8766 화면에서 5개 앨범을 모두 전환해 표지·풍경 로딩을 확인했다. PC와 모바일 폭 390px에서 가로 넘침이 없고, 앨범 정보가 창 아래에 있는 것을 확인했다.
- 무작위 앨범 전환, 닫기, 홈 복귀, 진입 버튼으로 포커스 복귀, 스크롤 잠금 해제를 확인했다. 브라우저 오류 로그는 없었다. 모든 영상의 실제 음향 재생 검수는 이번 변경 범위가 아니다.
- 작업 브랜치: `yoon/home-search-timeline`. 다른 채팅에서 남긴 미반영 수정은 이번 커밋과 구분해서 보존한다.
- GitHub 반영은 사용자 요청에 따라 기존 작업 브랜치의 커밋과 main 대상 PR로 진행한다. 직접 Git 네트워크 통신이 제한되는 경우 연결된 GitHub 기능으로 객체와 브랜치를 동기화하며, 원격 SHA와 로컬 SHA를 대조한다.
