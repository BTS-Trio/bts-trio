# 작업 증빙자료 목록_2026-12-16_박찬흠

자료 번호는 찾기 위한 이름이다. 번호 자체가 사실 검증 완료나 사람 승인을 뜻하지 않는다.

## E-01 오늘 수집·저장 검사

한국 13:16:29 시작한 뉴스·영상·음악 실행은 전체 성공이다. 자료 저장소(DB)에 655개를 저장하고 다시 읽어 일치를 확인했다. 신규 58+변경 24+동일 573이다. 후보 24개와 후보 출처 49개도 다시 읽어 일치했다. 사람 검토는 대기다. 이 수는 이번 저장 대상이며 전체 DB 크기나 사실 승인 수가 아니다.

음악 9개 식별명은 모두 정상이고 상세 오류는 0이다. 다만 수집 출력에는 일부 실패(partial) 상태의 자료 묶음 전체 18개(신규 1·변경 1)가 있다. 18개 전부가 실패했다는 뜻으로 쓰지 않는다. 원인과 이전 자료 보존은 추가 확인이 필요하다.

[실행 원문](https://github.com/BTS-Trio/bts-trio/actions/runs/49716892277)

## E-02 영향력 실패 검사

한국 12:45:45 시작한 영향력 처리는 실패다. 파일 9개 복원과 변화 비교는 통과했고 해당 단계 DB 쓰기는 0이다. 신규·변경 246개, 새 실행 9개 출력 뒤 잘못된 값 오류(ValueError)가 났다. 원인은 미확인이다. 이 숫자는 전체 DB 크기·사람 승인 수가 아니며 두 단계 쓰기 0을 전체 실행 쓰기 0으로 확대하지 않는다.

[실행 원문](https://github.com/BTS-Trio/bts-trio/actions/runs/49712688221)

## E-03 오늘 보완 제출자료

오늘 보완 제출 폴더의 요구사항 정의서, 시스템 구조 설명, 소스 버전 안내를 읽었다. 문서 보완은 전체 운영 기능 재시험 완료와 다르다. 시연 영상, 업무 일정표(WBS), 자료 표 연결 그림(ERD), 저장소 안내, 저널 PDF, 소스 ZIP의 파일 존재도 확인했다. 영상 내용·개인정보·전체 ZIP 안전성·팀 최종 승인·제출 수령은 미확인이다.

[보완 제출 폴더](https://drive.google.com/drive/folders/1uaGabLUgjUpKSB7n9W8N8EHCN2fVsg-r)

## E-04 업무분담표

원본 ID 1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv, 이름 BTS_TRIO_프로젝트2_업무분담.xlsm. 수정일 12월 14일. 오늘 흠 12개·공동 9개 기본행 상태를 읽고 만든 부분·검사한 부분·남은 부분을 정리했다. 표는 수정하지 않았다.

[업무표 원본](https://docs.google.com/spreadsheets/d/1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv/edit)

## E-05 오늘 인계 결과와 고정 ID

오늘 인계 보고서를 먼저 읽었다. Word 3쪽과 ZIP 97개 파일의 Drive 재다운로드·원본 바이트·SHA-256(파일 지문) 일치 결과를 확인했다. 다음 ID는 오늘 날짜 재실행에 재사용한다.

인계 Word ID: 1_-dzbjwLw2mbRzG-y9FKwoqlqoQtQWKk
40,563바이트
SHA-256 d57afdce6e44916b2ff0f79f6aec5bf851de3a1b5a0100d6f9778b0aa8e5a408

[인계 Word 다운로드](https://drive.google.com/uc?export=download&id=1_-dzbjwLw2mbRzG-y9FKwoqlqoQtQWKk)

ZIP ID: 12cvosfHcJU4yzGBkfR2jLhQqsILtmy4g
234,339바이트
SHA-256 b217043ce5a4bef79fcfd35f6c890ae88a9a8c88f7cb8bb58b25a4c00764ebb5

[안전한 ZIP 다운로드](https://drive.google.com/uc?export=download&id=12cvosfHcJU4yzGBkfR2jLhQqsILtmy4g)

[인계 결과보고서](https://docs.google.com/document/d/1SJLZkST8jMluqYbqxCJ0jUqa38Q-SzvgMocqn6ek6pg/edit)

## E-06 현재 코드와 공개 연결

고정 main 64f0b9b와 오늘 읽은 안내문 기준을 사용했다. 오늘 main 새 커밋 조회 0건이며 최근 합치기 요청(PR) 112~115는 12월 14일 병합 기록이다. 현재 GCP 공개 상태 응답만 확인했다. 검색 2,375개와 수집 저장 대상 655개는 집계 범위가 다르다. 원문 검토 필요 표시는 참(true)이다.

[고정 README](https://github.com/BTS-Trio/bts-trio/blob/64f0b9b6ce06ec2efb7e9541ca8db7fecc2455fc/README.md)

## 미확인과 예시

회의 원문·발언·회의 시각은 미확인이다. 시연 영상 내용과 개인정보는 검사하지 않았으며 새 캡처는 없다. 운영 DB 전체 표·팀 로그인·전체 화면·새 AI 호출·BERT 평가·새 사람 승인은 확인하지 않았다.

가정한 예시: 영상 파일이 있더라도 모든 기능이 정상이라고 쓰지 않는다. 이는 기록 원칙의 예시이며 실제 영상 검수 결과가 아니다.

지정 편집 원본 폴더가 오늘도 404(찾을 수 없음)로 응답했다. Google 원본 작성·읽기 검수·Word 내보내기는 실패했다. 이 파일은 직접 작성한 Word 대체본이다. 현재 Linux에 허용된 Windows PC 연결 수단이 없어 PC 저장도 미완료다. 이전 날짜 완료 기록은 보존한다.

[오늘 최종 단계별 결과](https://docs.google.com/document/d/1mjpTjCg8m95OBJz9H4ymrNNgfcxIA6DxQHn_JSipE-c/edit)
