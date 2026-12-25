# 작업 증빙자료 목록_2026-12-25_박찬흠

자료 번호는 찾기 위한 이름이다. 번호 자체가 사실 검증 완료나 사람 승인을 뜻하지 않는다.

## E-01 오늘 수집·저장 검사

오늘14:47:03 최신 수집51734395767의 실행 전체는 성공이다. 자료 저장소(DB)671개=신규10+변경29+동일632의 저장·재조회가 일치했다. 후보24개·출처49개도 일치, 사람 원문 검토는 대기다. 전체 DB 크기·사실 승인 수가 아니다.

최신 실행에서 뉴스·음악은 정상(ok), 영상·활동은 일부 실패(partial)다. 음악9개 식별명은 모두 정상·상세 오류0이다. 활동 전체26개·신규0·변경0이다. 실행 성공이 모든 출처 성공은 아니다. 오늘01:22:40 앞선 수집51623938763도 실행 성공, DB671개=신규18+변경35+동일618 재조회 일치다. 음악 일부 실패·BTS 상세 오류1, 활동26개·신규3·변경4였다. 뉴스250개·활동26개·DB671개와 두 실행을 구분한다.

[실행 원문](https://github.com/BTS-Trio/bts-trio/actions/runs/51734395767)

## E-02 영향력 실패 검사

오늘 영향력 실행51647055046(03:48:59),51686501713(08:29:23),51737288073(15:10:04)은 모두 실패다. 최신 상세 로그의9파일 복원·변화254개/새 실행9개 비교는 통과했다. 해당 단계 DB 쓰기0 뒤 잘못된 값 오류(ValueError)가 났다. 정확한 원인·전체 실행 쓰기는 미확인이다.

[실행 원문](https://github.com/BTS-Trio/bts-trio/actions/runs/51737288073)

## E-03 업무 자료 폴더

오늘 실제 수집·오류 기록을 읽고 성공한 부분과 남은 부분을 구분했다. MBC·제출 폴더 목록에서 오늘 새 업무 자료 수정은 확인되지 않았다. 새 회의·사용자 개발·PPT 변경 근거는 접근한 자료에 없었다. 기존 PPT와 과거 검사를 오늘 새 작업으로 반복하지 않았다. 자동 문서 작성 자체도 새 개발로 세지 않았다.

[MBC 업무 자료 폴더](https://drive.google.com/drive/folders/1__JikIdGIgcDmg5727izdSDPMqg43hOo)

## E-04 업무분담표

원본 ID 1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv, 이름 BTS_TRIO_프로젝트2_업무분담.xlsm. 수정일 12월 17일. 오늘 흠 12개·공동 9개 기본행 상태를 읽고 만든 부분·검사한 부분·남은 부분을 정리했다. 표는 수정하지 않았다.

[업무표 원본](https://docs.google.com/spreadsheets/d/1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv/edit)

## E-05 오늘 인계 결과와 고정 ID

오늘 인계 보고서를 먼저 다시 읽었다. Word 3쪽과 ZIP 97개 파일의 Drive 재다운로드·원본 바이트·파일 지문(SHA-256) 일치 결과를 확인했다. 다음 ID는 오늘 날짜 재실행에 재사용한다.

인계 Word ID: 1MicHGfNFEav_BFSe42URwJ6qdFCzuM1D
40,759바이트
SHA-256 1d56e5e93db1956f64591023694c17b48b6660dce9666d6dda752233f4c98d63

[인계 Word 다운로드](https://drive.google.com/uc?export=download&id=1MicHGfNFEav_BFSe42URwJ6qdFCzuM1D)

ZIP ID: 17l3JeLo_JG-x67TG3H_pCjTkLyFhTrvI
234,024바이트
SHA-256 4483cc5d616f3649dda5374370cf5a81c7c2ad7626146c31af6be94eca160d53

[안전한 ZIP 다운로드](https://drive.google.com/uc?export=download&id=17l3JeLo_JG-x67TG3H_pCjTkLyFhTrvI)

[인계 결과보고서](https://docs.google.com/document/d/1mB1msBcnbPq7swRftshQpFbYlIFM0_6JfjavRMVoYHI/edit)

## E-06 현재 코드와 공개 연결

고정 main 01e4dc8c와 오늘 읽은 안내문 기준을 사용했다. 오늘 작성 전 main은12월24일 PR122 병합 커밋이다. PR122 병합과 자동 검사51549058723 성공은12월24일 결과다. 오늘 결과로 반복하지 않는다. 현재 GCP 공개 상태 응답만 확인했다. 검색 2,697개와 수집 저장 대상 671개는 집계 범위가 다르다. 원문 검토 필요 표시는 참(true)이다.

[고정 README](https://github.com/BTS-Trio/bts-trio/blob/01e4dc8cbed6d547d6b428700b5f43809cc85dac/README.md)

## 미확인과 예시

회의 원문·발언·회의 시각은 미확인이다. 오늘 영상 내용·개인정보를 새로 검사하지 않았으며 새 캡처는 없다. 운영 DB 전체 표·팀 로그인·전체 화면·새 AI 호출·BERT 평가·새 사람 승인은 확인하지 않았다.

가정한 예시: 영상 파일이 있더라도 모든 기능이 정상이라고 쓰지 않는다. 이는 기록 원칙의 예시이며 실제 영상 검수 결과가 아니다.

지정 편집 원본 폴더가 오늘도 404(찾을 수 없음)로 응답했다. 구글 편집 원본 작성·읽기 검수·Word 내보내기는 수행하지 못했다. 이 파일은 직접 작성한 Word 대체본이다. 현재 Linux에 허용된 Windows PC 연결 수단이 없어 PC 저장도 미완료다. 이전 날짜 완료 기록은 보존한다.

[오늘 최종 단계별 결과](https://docs.google.com/document/d/1G5Ku2AkWal_TWGzg3HHoGzO_ez8inwnAn0ccC5yiMd8/edit)

[업무 자료 폴더(오늘 변경 미확인)](https://drive.google.com/drive/folders/1__JikIdGIgcDmg5727izdSDPMqg43hOo)
