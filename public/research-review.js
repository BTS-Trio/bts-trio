/* News titles enter human review without importing article bodies. */
(() => {
  const section = document.createElement('section');
  section.className = 'card';
  section.innerHTML = `<h2>자동 수집 기사로 검토 시작하기</h2>
    <p>저장된 기사 제목·매체·게시일을 고릅니다. 기사 본문을 읽거나 사실 확인을 끝낸 결과가 아닙니다.</p>
    <button id="loadSavedNews" type="button">저장 기사 목록 불러오기</button>
    <label for="savedNews">검토할 기사<select id="savedNews" disabled></select></label>
    <button id="createNewsDraft" type="button" disabled>선택 기사로 검토용 초안 만들기</button>
    <p id="newsState" role="status"></p>`;
  $('searchForm').closest('section').before(section);
  const checklist = document.createElement('div');
  checklist.innerHTML = '<h3>내보내기 전 확인</h3><div id="draftChecklist" role="status">아직 초안이 없습니다.</div><button type="button" id="refreshDraftReview">검토 상태 다시 확인</button>';
  $('draftText').closest('section').append(checklist);
  const labels = {pending:'검토 전',approved:'승인',rejected:'반려',correction_requested:'수정 요청',stale_review:'자료 변경으로 재검토 필요'};
  const oldMakeDraft = makeDraft;
  makeDraft = async record => { await oldMakeDraft(record); await refreshPacket(); };

  async function refreshPacket() {
    $('export').disabled = true;
    if (!draft) return;
    try {
      const packet = await api('drafts/' + encodeURIComponent(draft.id) + '/review');
      draft = packet.draft; draftHash = packet.entity_hash;
      $('draftText').textContent = draft.text;
      if ($('editTitle')) { $('editTitle').value = draft.title; $('editText').value = draft.text; $('saveCorrection').disabled = false; }
      const box = $('draftChecklist');
      box.replaceChildren();
      const summary = document.createElement('p');
      summary.textContent = '초안 검토: ' + (labels[packet.review.decision] || '확인 필요');
      box.append(summary);
      for (const source of packet.sources) {
        recordHashes[source.record.id] = source.entity_hash;
        const row = document.createElement('div');
        row.className = 'record';
        const info = document.createElement('p');
        info.textContent = source.record.title + ' / 원문 검토: ' + (labels[source.review.decision] || '확인 필요')
          + (source.matches_draft ? '' : ' / 초안 생성 후 자료가 바뀌었습니다.');
        const link = document.createElement('a');
        const url = new URL(source.record.url);
        if (!['http:', 'https:'].includes(url.protocol)) throw Error('원문 주소를 확인해 주세요.');
        link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.textContent = '등록 원문 열기';
        row.append(info, link, button('이 원문을 검토 대상으로 선택', async () => select(source.record)));
        box.append(row);
      }
      for (const message of packet.blockers) {
        const line = document.createElement('p'); line.textContent = message; box.append(line);
      }
      const notice = document.createElement('p'); notice.className = 'small'; notice.textContent = packet.notice; box.append(notice);
      $('draftInfo').textContent = '초안 번호: ' + draft.id + ' / 정해진 문장 틀 / 사람의 원문 확인과 초안 승인은 별도입니다.';
      $('export').disabled = !packet.ready_to_export;
    } catch (error) {
      $('draftChecklist').textContent = '검토 상태를 확인하지 못했습니다. 내보내기를 보류합니다. ' + error.message;
      throw error;
    }
  }
  $('loadSavedNews').onclick = async () => {
    $('loadSavedNews').disabled = true;
    $('createNewsDraft').disabled = true;
    $('savedNews').disabled = true;
    $('savedNews').replaceChildren();
    try {
      const data = await api('news');
      for (const row of data.records) {
        const option = document.createElement('option'); option.value = row.id;
        option.textContent = row.title + ' / ' + row.source; $('savedNews').append(option);
      }
      $('savedNews').disabled = $('createNewsDraft').disabled = data.records.length === 0;
      $('newsState').textContent = '저장 기사 ' + data.records.length + '건. 수집한 시점의 목록이며, 원문 검토는 아직 하지 않았습니다.';
    } catch (error) { $('newsState').textContent = '기사 목록을 불러오지 못했습니다. ' + error.message; }
    finally { $('loadSavedNews').disabled = false; }
  };
  $('createNewsDraft').onclick = async () => {
    if (!$('savedNews').value) return;
    $('createNewsDraft').disabled = true;
    $('export').disabled = true;
    try {
      const packet = await api('news/' + encodeURIComponent($('savedNews').value) + '/draft', {});
      draft = packet.draft;
      $('draftText').textContent = draft.text;
      $('selectDraft').disabled = $('downloadDraft').disabled = false;
      select(packet.sources[0].record);
      await refreshPacket(); await refresh();
      $('newsState').textContent = '검토용 초안을 만들었습니다. 아래 원문 검토와 초안 검토를 각각 진행하세요.';
    } catch (error) { $('newsState').textContent = '초안을 만들지 못했습니다. ' + error.message; }
    finally { $('createNewsDraft').disabled = false; }
  };
  $('reviewForm').onsubmit = async event => {
    event.preventDefault();
    try {
      const result = await api('reviews', {entity_type:$('reviewType').value,entity_id:$('reviewId').value,
        decision:$('decision').value,reviewer:$('reviewer').value,note:$('note').value,
        source_url:$('sourceUrl').value,source_quote:$('sourceQuote').value,
        expected_hash:$('reviewType').value==='draft'?draftHash:recordHashes[$('reviewId').value]});
      $('reviewState').textContent = '검토 기록 저장: ' + labels[result.decision] + ' / ' + result.at;
      await refreshPacket(); await refresh();
    } catch (error) { $('reviewState').textContent = '검토 저장 또는 상태 확인 실패: ' + error.message; }
  };
  const edit = document.createElement('form');
  edit.id = 'draftEdit';
  edit.innerHTML = `<h3>기사 문장 정정</h3>
    <p class="small">정정하면 기존 초안 승인이 해제됩니다. 원문과 문장을 다시 확인하고 승인하세요.</p>
    <label>기사 제목<input id="editTitle" maxlength="300" required></label>
    <label>기사 본문<textarea id="editText" maxlength="20000" required></textarea></label>
    <label>정정한 사람<input id="editEditor" maxlength="80" required></label>
    <label>정정 이유<textarea id="editReason" maxlength="2000" required></textarea></label>
    <button id="saveCorrection" disabled>정정본 저장 · 재검토 필요</button><p id="editState" role="status"></p>`;
  $('draftText').closest('section').append(edit);
  edit.onsubmit = async event => {
    event.preventDefault();
    if (!draft) return;
    $('saveCorrection').disabled = true; $('export').disabled = true;
    try {
      const packet = await api('drafts/' + encodeURIComponent(draft.id) + '/edit', {
        title:$('editTitle').value,text:$('editText').value,editor:$('editEditor').value,
        note:$('editReason').value,expected_hash:draftHash});
      draft = packet.draft;
      await refreshPacket();
      $('editState').textContent = '정정본을 저장했습니다. 이전 승인은 유효하지 않으며 다시 검토해야 합니다.';
    } catch (error) {
      $('editState').textContent = '정정 실패: ' + error.message;
      $('saveCorrection').disabled = false;
    }
  };
  $('refreshDraftReview').onclick = () => refreshPacket().catch(error => state(error.message, true));
})();
