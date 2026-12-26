# 작업 증빙자료 목록_2026-12-26_박찬흠

자료 번호는 찾기 위한 이름이다. 번호 자체가 사실 검증 완료나 사람 승인을 뜻하지 않는다.

## E-01 오늘 수집·저장 검사

오늘14:40:37 최신 수집51904287495의 실행 전체는 성공이다. 자료 저장소(DB)683개=신규15+변경22+동일646의 저장·재조회가 일치했다. 후보24개·출처49개도 일치, 사람 원문 검토는 대기다. 전체 DB 크기·사실 승인 수가 아니다.

최신 실행에서 뉴스는 정상(ok), 영상·음악·활동은 일부 실패(partial)다. 음악의 BTS 식별명 수집 오류가 있고 다른8개 식별명은 정상이다. 활동32개·신규0·변경0이다. 오늘01:28:15 앞선 수집51814571965도 실행 성공, DB683개=신규21+변경36+동일626 재조회 일치였다. 뉴스·영상·음악·활동 모두 정상, 음악9개 식별명 상세 오류0, 활동32개·신규6·변경3이었다. 뉴스250개·활동32개·DB683개와 두 실행을 구분한다. 실행 성공은 모든 출처·사람 검토 완료를 뜻하지 않는다.

[실행 원문](https://github.com/BTS-Trio/bts-trio/actions/runs/51904287495)

## E-02 영향력 실패 검사

오늘 영향력 실행51839432928(04:53:17),51868364999(09:05:20),51906152794(14:59:01)은 모두 실패다. 최신 상세 로그의9파일 복원·변화256개/새 실행9개 비교는 통과했다. 해당 단계 DB 쓰기0 뒤 잘못된 값 오류(ValueError)가 났다. 정확한 원인·전체 실행 쓰기는 미확인이다.

[실행 원문](https://github.com/BTS-Trio/bts-trio/actions/runs/51906152794)

## E-03 업무 자료 폴더

오늘 실제 수집·오류 기록을 읽고 성공한 부분과 남은 부분을 구분했다. MBC·제출 폴더 목록에서 오늘 새 업무 자료 수정은 확인되지 않았다. 새 회의·사용자 개발·PPT 변경 근거는 접근한 자료에 없었다. 기존 PPT와 과거 검사를 오늘 새 작업으로 반복하지 않았다. 자동 문서 작성 자체도 새 개발로 세지 않았다.

[MBC 업무 자료 폴더](https://drive.google.com/drive/folders/1__JikIdGIgcDmg5727izdSDPMqg43hOo)

## E-04 업무분담표

원본 ID 1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv, 이름 BTS_TRIO_프로젝트2_업무분담.xlsm. 수정일 12월 17일. 오늘 흠 12개·공동 9개 기본행 상태를 읽고 만든 부분·검사한 부분·남은 부분을 정리했다. 표는 수정하지 않았다.

[업무표 원본](https://docs.google.com/spreadsheets/d/1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv/edit)

## E-05 오늘 인계 결과와 고정 ID

오늘 인계 보고서를 먼저 다시 읽었다. Word 3쪽과 ZIP 97개 파일의 Drive 재다운로드·원본 바이트·파일 지문(SHA-256) 일치 결과를 확인했다. 다음 ID는 오늘 날짜 재실행에 재사용한다.

인계 Word ID: 1Adj-YDCV8mz46zsLsI3xqdTsFcPtstRg
40,768바이트
SHA-256 2e3267e8820afa9130da487f53623a5c467cc17c19f4cbae5a25fe61f5af63b3

[인계 Word 다운로드](https://drive.google.com/uc?export=download&id=1Adj-YDCV8mz46zsLsI3xqdTsFcPtstRg)

ZIP ID: 15r837Meg9-i9AMY82m7CCSx1ujVbQ1nf
233,993바이트
SHA-256 afcd01558c703cf4ac3a158294728e2f63a80ee2e9930cadbc075ce2fe097da6

[안전한 ZIP 다운로드](https://drive.google.com/uc?export=download&id=15r837Meg9-i9AMY82m7CCSx1ujVbQ1nf)

[인계 결과보고서](https://docs.google.com/document/d/1ULy-9x_I0f9PpsdnbGFPdjX-eFPpSaFqHVQ6aITtdxk/edit)

## E-06 현재 코드와 공개 연결

고정 main f3b59d51와 오늘 읽은 안내문 기준을 사용했다. 오늘 작성 전 main은12월25일 PR123 병합 커밋이다. PR123 병합과 자동 검사51757630067 성공은12월25일 결과다. 오늘 결과로 반복하지 않는다. 현재 GCP 공개 상태 응답만 확인했다. 검색 2,733개와 수집 저장 대상 683개는 집계 범위가 다르다. 원문 검토 필요 표시는 참(true)이다.

[고정 README](https://github.com/BTS-Trio/bts-trio/blob/f3b59d51f10fa97444c73b482b561091cedfe300/README.md)

## 미확인과 예시

회의 원문·발언·회의 시각은 미확인이다. 오늘 영상 내용·개인정보를 새로 검사하지 않았으며 새 캡처는 없다. 운영 DB 전체 표·팀 로그인·전체 화면·새 AI 호출·BERT 평가·새 사람 승인은 확인하지 않았다.

가정한 예시: 영상 파일이 있더라도 모든 기능이 정상이라고 쓰지 않는다. 이는 기록 원칙의 예시이며 실제 영상 검수 결과가 아니다.

지정 편집 원본 폴더가 오늘도 404(찾을 수 없음)로 응답했다. 구글 편집 원본 작성·읽기 검수·Word 내보내기는 수행하지 못했다. 이 파일은 직접 작성한 Word 대체본이다. 현재 Linux에 허용된 Windows PC 연결 수단이 없어 PC 저장도 미완료다. 이전 날짜 완료 기록은 보존한다.

[오늘 최종 단계별 결과](https://docs.google.com/document/d/1e9cH987mGUd7MZtY-PUBgGkpbuwr773zd0Qp4VIJo6Y/edit)

[업무 자료 폴더(오늘 변경 미확인)](https://drive.google.com/drive/folders/1__JikIdGIgcDmg5727izdSDPMqg43hOo)
