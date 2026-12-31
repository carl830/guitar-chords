/* =====================================================================
   ギター弾き語り練習帳 - js/editor.js
   Modals:
   - Reusable Modal & Confirm dialog
   - Song Builder (chord button pad, key palette, rest/empty/cont,
     2-beat split, section duplicate / transpose duplicate, stroke preset apply)
   - Stroke Editor (8/16 beat toggle, brush palette, built-in & My Presets,
     range apply, 2-bar alternating apply)
   - 2-Pane Lyric Editor (1 char=1 beat, space=blank, /=half head,
     auto bracket/punct grouping, bidirectional scroll sync, overflow sender,
     unified clear — NO special Intro protection)
   - Custom Chord Registrar / Song Override & Chord Dictionary Manager
   - Measure Quick Detail Modal (touch-friendly for narrow iPhone screens)
   ===================================================================== */
window.GC = window.GC || {};

(function () {
  var u = window.GC.utils;
  var store = window.GC.store;
  var svg = window.GC.svg;

  function $(id) { return document.getElementById(id); }

  // ===== Toast =====
  function toast(msg) {
    var box = $("toast-container");
    if (!box) return;
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    window.setTimeout(function () {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s";
      window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, 2000);
  }

  // 端末への保存が成功しているときだけ完了メッセージを出す
  function savedToast(msg) {
    if (store.retryFailedSaves()) toast(msg);
  }

  // ===== Generic Modal =====
  var onModalCloseCb = null;
  var modalDirtyCheck = null; // 未保存の変更があれば true を返す関数
  function openModal(title, bodyHtmlOrEl, footerButtons, sizeClass, onClose, isDirty) {
    var bd = $("modal-backdrop");
    var dlg = $("modal-dialog");
    dlg.className = "modal-dialog " + (sizeClass || "");
    $("modal-title").textContent = title || "";

    var body = $("modal-body");
    body.innerHTML = "";
    if (typeof bodyHtmlOrEl === "string") body.innerHTML = bodyHtmlOrEl;
    else if (bodyHtmlOrEl) body.appendChild(bodyHtmlOrEl);

    var footer = $("modal-footer");
    footer.innerHTML = "";
    (footerButtons || []).forEach(function (b) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn " + (b.cls || "btn-outline btn-sm");
      btn.textContent = b.label;
      if (b.onClick) btn.addEventListener("click", b.onClick);
      footer.appendChild(btn);
    });

    onModalCloseCb = onClose || null;
    modalDirtyCheck = isDirty || null;
    bd.hidden = false;
  }

  // ✕・背景タップ・Esc・キャンセル用: 未保存の変更があれば確認してから閉じる
  function requestCloseModal() {
    if (!modalDirtyCheck || !modalDirtyCheck()) { closeModal(); return; }
    confirmDialog("変更を破棄しますか？", "保存していない変更があります。\n閉じると変更内容は失われます。", "破棄して閉じる", "btn-danger").then(function (ok) {
      if (ok) closeModal();
    });
  }

  function closeModal() {
    $("modal-backdrop").hidden = true;
    $("modal-body").innerHTML = "";
    $("modal-footer").innerHTML = "";
    modalDirtyCheck = null;
    if (onModalCloseCb) {
      var cb = onModalCloseCb;
      onModalCloseCb = null;
      cb();
    }
  }

  // ===== Confirm Dialog =====
  function confirmDialog(title, message, okLabel, okCls, extraEl) {
    return new Promise(function (resolve) {
      var bd = $("confirm-backdrop");
      $("confirm-title").textContent = title || "確認";
      $("confirm-message").textContent = message || "";
      var extra = $("confirm-extra");
      extra.innerHTML = "";
      if (extraEl) extra.appendChild(extraEl);

      var okBtn = $("btn-confirm-ok");
      var cancelBtn = $("btn-confirm-cancel");
      okBtn.textContent = okLabel || "OK";
      okBtn.className = "btn btn-sm " + (okCls || "btn-primary");

      function cleanup(result) {
        bd.hidden = true;
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        resolve(result);
      }
      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }
      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      bd.hidden = false;
    });
  }

  function makeMeasure(chords, preset) {
    var pat = (preset && preset.pattern) ? preset.pattern.slice() : ["D",".","D","U",".","U","D","U"];
    return {
      id: u.uid("m"),
      chords: chords ? chords.slice() : [u.EMPTY],
      stroke: pat,
      lyrics: ["", "", "", "", "", "", "", ""]
    };
  }

  function applyPresetToSection(sec, preset, twoBarAlt) {
    if (!sec || !preset) return;
    for (var i = 0; i < sec.measures.length; i++) {
      if (twoBarAlt && preset.pattern2 && i % 2 === 1) {
        sec.measures[i].stroke = preset.pattern2.slice();
      } else {
        sec.measures[i].stroke = preset.pattern.slice();
      }
    }
  }

  function countSplitChangesToSingle(songOrItems, curMode) {
    var count = 0;
    function slotsDiffer(a, b) {
      for (var k = 0; k < 8; k++) {
        if ((a[k] || "") !== (b[k] || "")) return true;
      }
      return false;
    }
    if (Array.isArray(songOrItems)) {
      songOrItems.forEach(function (it) {
        var parsedCur = u.tokenizeLyrics(it.raw, curMode);
        var rtText = u.slotsToEditableText(parsedCur.slots, "single");
        var parsedSingle = u.tokenizeLyrics(rtText, "single");
        if (slotsDiffer(parsedCur.slots, parsedSingle.slots)) count++;
      });
    } else if (songOrItems && Array.isArray(songOrItems.sections)) {
      songOrItems.sections.forEach(function (sec) {
        (sec.measures || []).forEach(function (m) {
          var origSlots = m.lyrics || [];
          var rtText = u.slotsToEditableText(origSlots, "single");
          var parsedSingle = u.tokenizeLyrics(rtText, "single");
          if (slotsDiffer(origSlots, parsedSingle.slots)) count++;
        });
      });
    }
    return count;
  }

  function getLyricRuleHintHtml(mode) {
    var m = u.normalizeLyricMode(mode);
    if (m === "multi") {
      return 'ルール: <strong>スペース区切り=1拍</strong> ／ <strong>_ = 空拍</strong> ／ <strong>[a b] = 空白込みで1拍</strong> ／ <strong>/ = 後半頭(5マス目)</strong> ／ 「」・ー等もスペースで区切る';
    }
    if (m === "english") {
      return 'ルール: <strong>スペース区切り=1語</strong> ／ <strong>_ = 空拍</strong> ／ <strong>[in the] = 複数語を1拍</strong> ／ <strong>語中 - = 音節分割</strong>（表示除去・\\-で保持）／ <strong>/ = 後半頭</strong>';
    }
    return 'ルール: <strong>1文字=1拍</strong> ／ <strong>スペース=1拍空白</strong> ／ <strong>/ = 後半頭(5マス目)</strong> ／ 「」""、。等は自動で1マス収納';
  }

  function getLyricPlaceholder(mode) {
    var m = u.normalizeLyricMode(mode);
    if (m === "multi") return "例: きみ の _ うえ / [in the] あー";
    if (m === "english") return "例: I'm gonna be-lieve / [in the] night";
    return "そのまま入力…";
  }

  // =====================================================================
  // 1. CHORD REGISTRAR / SONG OVERRIDE MODAL
  // =====================================================================
  function openChordModal(initialName, targetSong, onSaved, opts) {
    opts = opts || {}; // { skipPersist: boolean, onCancel: function, defaultSaveTarget: "song"|"global" }
    var handled = false;
    var normName = u.normalizeChordName(initialName || "");
    var existing = normName ? store.resolveChord(normName, targetSong) : null;
    var builtIn = normName && window.GC_DEFAULT_CHORDS ? window.GC_DEFAULT_CHORDS[normName] : null;
    var defaultSaveTarget = targetSong
      ? ((opts.defaultSaveTarget === "global" || opts.defaultSaveTarget === "song") ? opts.defaultSaveTarget : "song")
      : "global";

    var draft = {
      name: normName,
      frets: (existing && Array.isArray(existing.frets)) ? existing.frets.slice() : [-1, 0, 0, 0, 0, 0],
      baseFret: (existing && existing.baseFret) ? existing.baseFret : 1,
      label: (existing && existing.label) ? existing.label : "",
      barre: (existing && existing.barre) ? u.deepClone(existing.barre) : null,
      saveTarget: defaultSaveTarget
    };
    var barreUI = draft.barre
      ? { fret: draft.barre.fret, fromString: draft.barre.fromString, toString: draft.barre.toString }
      : { fret: draft.baseFret, fromString: 6, toString: 1 };

    var wrap = document.createElement("div");

    function render() {
      var altsHtml = "";
      if (builtIn) {
        var formList = [{ frets: builtIn.frets, baseFret: builtIn.baseFret || 1, barre: builtIn.barre || null, label: builtIn.label || "標準" }];
        if (Array.isArray(builtIn.alts)) formList = formList.concat(builtIn.alts);
        if (formList.length > 1) {
          altsHtml = '<div style="margin-bottom:8px;"><div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">内蔵の別フォームから選ぶ：</div><div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            formList.map(function (fl, idx) {
              return '<button type="button" class="btn btn-outline btn-xs" data-alt-idx="' + idx + '">' + u.esc(fl.label || ("フォーム" + (idx + 1))) + '</button>';
            }).join("") + '</div></div>';
        }
      }

      var targetHtml = targetSong ? (
        '<div class="field"><label>保存先</label>' +
        '<select id="cr-target" class="select">' +
        '<option value="song"' + (draft.saveTarget === "song" ? " selected" : "") + '>この曲だけ上書き（他の曲は変えない）</option>' +
        '<option value="global"' + (draft.saveTarget === "global" ? " selected" : "") + '>全曲共通の辞書に登録・上書き</option>' +
        '</select></div>'
      ) : '';

      var rowsHtml = "";
      // row 0 = 1弦e (frets[5]) .. row 5 = 6弦E (frets[0])
      for (var row = 0; row < 6; row++) {
        var sIdx = 5 - row;
        var sLabel = (row + 1) + "弦(" + svg.STRING_NAMES[row] + ")";
        var fv = draft.frets[sIdx];
        var oxTxt = fv === 0 ? "◯" : (fv === -1 ? "×" : "押");
        var oxCls = fv === 0 ? "open" : (fv === -1 ? "mute" : "");
        var fretBtns = "";
        for (var c = 0; c < 4; c++) {
          var absFret = draft.baseFret + c;
          var isOn = fv === absFret;
          fretBtns += '<button type="button" class="cr-fret-btn' + (isOn ? " on" : "") + '" data-sidx="' + sIdx + '" data-fret="' + absFret + '">' + absFret + '</button>';
        }
        rowsHtml += '<div class="cr-row">' +
          '<div class="cr-string-lbl">' + sLabel + '</div>' +
          '<button type="button" class="cr-ox-btn ' + oxCls + '" data-ox="' + sIdx + '">' + oxTxt + '</button>' +
          fretBtns + '</div>';
      }

      var barreChecked = !!draft.barre;
      var barreFret = barreUI.fret;
      var barreFrom = barreUI.fromString;
      var barreTo = barreUI.toString;

      wrap.innerHTML =
        '<div class="chord-reg-preview" id="cr-preview">' +
        svg.renderChordSVG(draft.name || "?", draft, { showFretNums: true, showStringNames: true }) +
        '</div>' +
        altsHtml +
        '<div class="form-grid">' +
        '<div class="field"><label>コード名</label><input id="cr-name" class="input" value="' + u.esc(draft.name) + '" placeholder="例: B7 / Dadd9 / F#m"></div>' +
        '<div class="field"><label>開始フレット</label><select id="cr-base" class="select">' +
        [1,2,3,4,5,6,7,8,9,10].map(function (n) {
          return '<option value="' + n + '"' + (draft.baseFret === n ? " selected" : "") + '>' + n + 'fr〜</option>';
        }).join("") +
        '</select></div>' +
        '<div class="field"><label>メモ（任意）</label><input id="cr-label" class="input" value="' + u.esc(draft.label) + '" placeholder="例: 簡単形"></div>' +
        targetHtml +
        '</div>' +
        '<div class="chord-reg-grid">' + rowsHtml + '</div>' +
        '<div style="margin-top:8px;padding:8px;border:1px solid var(--border);border-radius:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;">' +
        '<label style="display:flex;align-items:center;gap:4px;font-weight:700;"><input type="checkbox" id="cr-barre-on"' + (barreChecked ? " checked" : "") + '> バレーを描画</label>' +
        '<select id="cr-barre-fret" class="select select-sm">' +
        [0,1,2,3].map(function (c) { var f = draft.baseFret + c; return '<option value="' + f + '"' + (barreFret === f ? " selected" : "") + '>' + f + 'fr</option>'; }).join("") +
        '</select>' +
        '<span>6弦側→</span>' +
        '<select id="cr-barre-from" class="select select-sm">' + [6,5,4,3,2].map(function (s) { return '<option value="' + s + '"' + (barreFrom === s ? " selected" : "") + '>' + s + '弦</option>'; }).join("") + '</select>' +
        '<span>〜</span>' +
        '<select id="cr-barre-to" class="select select-sm">' + [5,4,3,2,1].map(function (s) { return '<option value="' + s + '"' + (barreTo === s ? " selected" : "") + '>' + s + '弦</option>'; }).join("") + '</select>' +
        '</div>';

      // Events
      wrap.querySelector("#cr-name").addEventListener("input", function (e) {
        draft.name = e.target.value.trim();
        updatePreview();
      });
      wrap.querySelector("#cr-base").addEventListener("change", function (e) {
        draft.baseFret = parseInt(e.target.value, 10) || 1;
        if (barreUI.fret < draft.baseFret || barreUI.fret > draft.baseFret + 3) {
          barreUI.fret = draft.baseFret;
        }
        if (draft.barre && (draft.barre.fret < draft.baseFret || draft.barre.fret > draft.baseFret + 3)) {
          draft.barre.fret = draft.baseFret;
        }
        render();
      });
      wrap.querySelector("#cr-label").addEventListener("input", function (e) {
        draft.label = e.target.value;
      });
      var tgtSel = wrap.querySelector("#cr-target");
      if (tgtSel) {
        tgtSel.addEventListener("change", function (e) { draft.saveTarget = e.target.value; });
      }
      wrap.querySelectorAll("[data-alt-idx]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var idx = parseInt(btn.getAttribute("data-alt-idx"), 10);
          var fl = idx === 0 ? builtIn : builtIn.alts[idx - 1];
          draft.frets = fl.frets.slice();
          draft.baseFret = fl.baseFret || 1;
          draft.barre = fl.barre ? u.deepClone(fl.barre) : null;
          draft.label = fl.label || "";
          render();
        });
      });
      wrap.querySelectorAll("[data-ox]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var sIdx = parseInt(btn.getAttribute("data-ox"), 10);
          draft.frets[sIdx] = draft.frets[sIdx] === 0 ? -1 : 0;
          render();
        });
      });
      wrap.querySelectorAll("[data-fret]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var sIdx = parseInt(btn.getAttribute("data-sidx"), 10);
          var fret = parseInt(btn.getAttribute("data-fret"), 10);
          draft.frets[sIdx] = draft.frets[sIdx] === fret ? -1 : fret;
          render();
        });
      });
      var bOn = wrap.querySelector("#cr-barre-on");
      var bF = wrap.querySelector("#cr-barre-fret");
      var bFrom = wrap.querySelector("#cr-barre-from");
      var bTo = wrap.querySelector("#cr-barre-to");
      function syncBarre() {
        var bFret = parseInt(bF.value, 10) || draft.baseFret;
        var sFrom = parseInt(bFrom.value, 10) || 6;
        var sTo = parseInt(bTo.value, 10) || 1;
        barreUI = { fret: bFret, fromString: sFrom, toString: sTo };

        if (!bOn.checked) {
          var prev = draft.barre;
          draft.barre = null;
          if (prev) {
            var pMinS = Math.min(prev.fromString, prev.toString);
            var pMaxS = Math.max(prev.fromString, prev.toString);
            for (var ps = pMinS; ps <= pMaxS; ps++) {
              var pIdx = 6 - ps; // 6弦=0 .. 1弦=5
              if (draft.frets[pIdx] === prev.fret) {
                draft.frets[pIdx] = -1;
              }
            }
            render();
          }
          return;
        }

        draft.barre = { fret: bFret, fromString: sFrom, toString: sTo };
        var minS = Math.min(sFrom, sTo);
        var maxS = Math.max(sFrom, sTo);
        for (var s = minS; s <= maxS; s++) {
          var sIdx = 6 - s; // 6弦=0 .. 1弦=5
          if (draft.frets[sIdx] <= 0 || draft.frets[sIdx] < bFret) {
            draft.frets[sIdx] = bFret;
          }
        }
        render();
      }
      bOn.addEventListener("change", syncBarre);
      bF.addEventListener("change", syncBarre);
      bFrom.addEventListener("change", syncBarre);
      bTo.addEventListener("change", syncBarre);
    }

    function updatePreview() {
      var prev = wrap.querySelector("#cr-preview");
      if (prev) prev.innerHTML = svg.renderChordSVG(draft.name || "?", draft, { showFretNums: true, showStringNames: true });
    }

    render();
    var initialDraft = JSON.stringify(draft);

    var footer = [];
    if (targetSong && targetSong.chordOverrides && targetSong.chordOverrides[normName]) {
      footer.push({
        label: "この曲の上書きを解除",
        cls: "btn-danger-outline btn-sm",
        onClick: function () {
          handled = true;
          if (opts.skipPersist) {
            delete targetSong.chordOverrides[normName];
          } else {
            store.deleteSongChordOverride(targetSong, normName);
          }
          closeModal();
          (opts.skipPersist ? toast : savedToast)(normName + " の上書きを解除しました");
          if (onSaved) onSaved(normName);
        }
      });
    }
    footer.push({ label: "キャンセル", cls: "btn-ghost btn-sm", onClick: requestCloseModal });
    footer.push({
      label: "保存する",
      cls: "btn-primary btn-sm",
      onClick: function () {
        var name = u.normalizeChordName(draft.name);
        if (!name || u.isSpecialChord(name)) { toast("コード名を入力してください"); return; }
        var def = { frets: draft.frets.slice(), baseFret: draft.baseFret, label: draft.label.trim() };
        if (draft.barre) def.barre = draft.barre;
        handled = true;
        var persisted = true;
        if (draft.saveTarget === "song" && opts.skipPersist && targetSong) {
          persisted = false;
          if (!targetSong.chordOverrides) targetSong.chordOverrides = {};
          targetSong.chordOverrides[name] = u.deepClone(def);
        } else {
          store.saveCustomChord(name, def, draft.saveTarget === "song" ? targetSong : null);
        }
        closeModal();
        (persisted ? savedToast : toast)(name + " を保存しました");
        if (onSaved) onSaved(name);
      }
    });

    openModal("コード押さえ方登録・編集", wrap, footer, "modal-md", function () {
      if (!handled && opts.onCancel) opts.onCancel();
    }, function () { return JSON.stringify(draft) !== initialDraft; });
  }

  function openChordDictManager(onUpdated) {
    var wrap = document.createElement("div");
    function render() {
      var cc = store.getCustomChords();
      var names = Object.keys(cc).sort();
      var html = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">' +
        '<span style="font-size:12px;color:var(--text-muted);">自作・変更済みコード（' + names.length + '件）／標準辞書は' + Object.keys(window.GC_DEFAULT_CHORDS || {}).length + '件内蔵</span>' +
        '<button type="button" class="btn btn-primary btn-xs" id="cd-add-new">＋ 新規コード登録</button>' +
        '</div>';

      if (!names.length) {
        html += '<p style="font-size:12.5px;color:var(--text-muted);padding:12px;border:1px dashed var(--border);border-radius:6px;text-align:center;">まだカスタム登録されたコードはありません。既存コードを変更するとここに追加されます。</p>';
      } else {
        html += '<div class="dict-list">' + names.map(function (nm) {
          return '<div class="dict-card">' +
            svg.renderChordSVG(nm, cc[nm], { showFretNums: true }) +
            '<div class="dict-card-actions">' +
            '<button type="button" class="btn btn-outline btn-xs" data-cd-edit="' + u.esc(nm) + '">編集</button>' +
            '<button type="button" class="btn btn-danger-outline btn-xs" data-cd-del="' + u.esc(nm) + '">削除</button>' +
            '</div></div>';
        }).join("") + '</div>';
      }
      wrap.innerHTML = html;

      var reopenDict = function () { openChordDictManager(onUpdated); };
      wrap.querySelector("#cd-add-new").addEventListener("click", function () {
        openChordModal("", null, reopenDict, { onCancel: reopenDict });
      });
      wrap.querySelectorAll("[data-cd-edit]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var nm = btn.getAttribute("data-cd-edit");
          openChordModal(nm, null, reopenDict, { onCancel: reopenDict });
        });
      });
      wrap.querySelectorAll("[data-cd-del]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var nm = btn.getAttribute("data-cd-del");
          confirmDialog("カスタムコード削除", nm + " をカスタム辞書から削除しますか？", "削除", "btn-danger").then(function (ok) {
            if (!ok) return;
            store.deleteCustomChord(nm);
            if (onUpdated) onUpdated();
            render();
          });
        });
      });
    }
    render();
    openModal("コード辞書管理", wrap, [{ label: "閉じる", cls: "btn-outline btn-sm", onClick: closeModal }], "modal-md");
  }

  // =====================================================================
  // 2. SONG BUILDER / CODE BUTTON EDITOR MODAL
  // =====================================================================
  function openSongEditor(origSong, isNew, onSaved) {
    var presetList = store.getStrokePresets();
    var song = origSong ? u.deepClone(origSong) : {
      schemaVersion: 1,
      id: u.uid("song"),
      title: "",
      artist: "",
      bpm: 100,
      key: "G",
      capo: 0,
      lyricMode: "single",
      memo: "",
      defaultStrokePresetId: "8beat_royal",
      chordOverrides: {},
      updatedAt: Date.now(),
      lastPracticedAt: Date.now(),
      sections: [
        {
          id: u.uid("sec"),
          name: "イントロ",
          capo: null,
          bpm: null,
          measures: [
            makeMeasure([u.EMPTY], u.getPresetById("8beat_royal", presetList)),
            makeMeasure([u.EMPTY], u.getPresetById("8beat_royal", presetList)),
            makeMeasure([u.EMPTY], u.getPresetById("8beat_royal", presetList)),
            makeMeasure([u.EMPTY], u.getPresetById("8beat_royal", presetList))
          ]
        }
      ]
    };
    song.lyricMode = u.normalizeLyricMode(song.lyricMode);

    var activeSecIdx = 0;
    var selMIdx = 0;
    var selHIdx = 0;
    var builderRoot = null;
    var recentChords = [];
    var secPresetDrafts = {};

    // Popup state (continuous chord input)
    var chordPopupOpen = false;
    var chordPopupEl = null;
    var reopenPopupAfterChordModal = false;
    var temporarilyLeavingEditor = false;
    var popupEscBound = false;
    var lastFilled = null; // { secId, mIdx, hIdx, ts }
    var wrap = document.createElement("div");
    var initialSong = null; // 未保存の変更を判定するための開いた時点の内容

    var QUALS = [
      { q: "", lbl: "maj" }, { q: "m", lbl: "m" }, { q: "7", lbl: "7" },
      { q: "maj7", lbl: "M7" }, { q: "m7", lbl: "m7" }, { q: "sus4", lbl: "sus4" },
      { q: "add9", lbl: "add9" }, { q: "dim", lbl: "dim" }, { q: "m7b5", lbl: "m7b5" }
    ];

    function getDefaultStrokePresetId() {
      return song.defaultStrokePresetId || (presetList[0] && presetList[0].id) || "8beat_royal";
    }

    function getSectionStrokePresetId(s) {
      if (s && s.strokePresetId) return s.strokePresetId;
      return getDefaultStrokePresetId();
    }

    function isSectionStrokeOverridden(s) {
      return !!(s && (s.strokePresetId || s.strokePresetCustom));
    }

    function sameStrokeArr(a, b) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
      }
      return true;
    }

    function applyPresetToNewMeasure(sec, idx, preset) {
      if (!preset) return makeMeasure([u.EMPTY], null);
      var pat = (preset.pattern2 && idx % 2 === 1) ? preset.pattern2 : preset.pattern;
      return makeMeasure([u.EMPTY], { pattern: pat });
    }

    function renderBuilderStrokePreview(strokeArr) {
      var stArr = (Array.isArray(strokeArr) && strokeArr.length) ? strokeArr : ["D", ".", "D", "U", ".", "U", "D", "U"];
      var res = stArr.length === 16 ? 16 : 8;
      var html = "";
      for (var i = 0; i < res; i++) {
        var key = stArr[i] || ".";
        var info = u.STROKE_MAP[key] || u.STROKE_MAP["."];
        var isBeatStart = (res === 16) ? (i > 0 && i % 4 === 0) : (i > 0 && i % 2 === 0);
        var cls = "b-sp-cell " + info.cls + (isBeatStart ? " beat-start" : "");
        html += '<span class="' + cls + '">' + info.sym + '</span>';
      }
      return '<div class="b-stroke-preview' + (res === 16 ? " res-16" : "") + '" aria-label="ストロークプレビュー">' + html + '</div>';
    }

    function renderBuilderLyricPreview(lyricsArr) {
      if (!Array.isArray(lyricsArr)) return "";
      var sep = u.normalizeLyricMode(song.lyricMode) === "single" ? "" : " ";
      var text = lyricsArr.filter(function (x) { return x && x.trim() !== ""; }).join(sep).trim();
      if (!text) return "";
      return '<div style="margin-top:3px;font-size:10.5px;line-height:1.25;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="' + u.esc(text) + '">' + u.esc(text) + '</div>';
    }

    function collectSongChords() {
      var seen = {};
      var arr = [];
      song.sections.forEach(function (sec) {
        sec.measures.forEach(function (m) {
          m.chords.forEach(function (c) {
            if (!u.isSpecialChord(c) && !seen[c]) { seen[c] = true; arr.push(c); }
          });
        });
      });
      return arr;
    }

    function buildChordData(sec) {
      var playKey = u.getPlayKey(song.key, u.getEffectiveCapo(song, sec));
      var keyPal = u.KEY_PALETTES[playKey || song.key] || u.KEY_PALETTES["G"];
      var usedInSong = collectSongChords();
      var overrideMap = (song.chordOverrides && typeof song.chordOverrides === "object") ? song.chordOverrides : {};
      var globalMap = (store && typeof store.getCustomChords === "function") ? (store.getCustomChords() || {}) : {};
      var overrideNames = Object.keys(overrideMap).filter(function (nm) {
        return Object.prototype.hasOwnProperty.call(overrideMap, nm) && nm && overrideMap[nm] && !u.isSpecialChord(nm);
      }).sort();
      var globalNames = Object.keys(globalMap).filter(function (nm) {
        return Object.prototype.hasOwnProperty.call(globalMap, nm) && nm && globalMap[nm] && !u.isSpecialChord(nm) && !Object.prototype.hasOwnProperty.call(overrideMap, nm);
      }).sort();
      var registeredChords = overrideNames.concat(globalNames);
      var extraQuick = recentChords.concat(usedInSong).filter(function (v, idx, arr) {
        return arr.indexOf(v) === idx && keyPal.indexOf(v) === -1 && registeredChords.indexOf(v) === -1;
      }).slice(0, 8);
      var missingChords = usedInSong.filter(function (c) { return !store.resolveChord(c, song); });
      return {
        playKey: playKey,
        keyPal: keyPal,
        usedInSong: usedInSong,
        overrideMap: overrideMap,
        registeredChords: registeredChords,
        extraQuick: extraQuick,
        missingChords: missingChords
      };
    }

    function getPrevSlot(sec, mi, hi) {
      if (hi === 1) return { mIdx: mi, hIdx: 0 };
      if (mi > 0) return { mIdx: mi - 1, hIdx: sec.measures[mi - 1].chords.length - 1 };
      return null;
    }

    function getNextSlot(sec, mi, hi) {
      if (sec.measures[mi].chords.length === 2 && hi === 0) {
        return { mIdx: mi, hIdx: 1, willAppend: false };
      }
      if (mi + 1 < sec.measures.length) {
        return { mIdx: mi + 1, hIdx: 0, willAppend: false };
      }
      return { mIdx: mi + 1, hIdx: 0, willAppend: true };
    }

    function slotLabel(sec, pos) {
      if (!pos || pos.mIdx < 0 || pos.mIdx >= sec.measures.length) return "";
      var m = sec.measures[pos.mIdx];
      if (!m || pos.hIdx < 0 || pos.hIdx >= m.chords.length) return "";
      var half = m.chords.length === 2 ? (pos.hIdx === 0 ? " 前半" : " 後半") : "";
      return (pos.mIdx + 1) + "小節" + half + " " + u.displayChordName(m.chords[pos.hIdx]);
    }

    function advanceSelection() {
      var sec = song.sections[activeSecIdx];
      var m = sec.measures[selMIdx];
      if (m.chords.length === 2 && selHIdx === 0) {
        selHIdx = 1;
        return;
      }
      selHIdx = 0;
      if (selMIdx + 1 < sec.measures.length) {
        selMIdx++;
      } else {
        // Automatically append a new empty measure if user fills the last slot!
        var p = u.getPresetById(getSectionStrokePresetId(sec), store.getStrokePresets());
        sec.measures.push(applyPresetToNewMeasure(sec, sec.measures.length, p));
        selMIdx = sec.measures.length - 1;
      }
    }

    function stepBackSlot() {
      var sec = song.sections[activeSecIdx];
      var prev = getPrevSlot(sec, selMIdx, selHIdx);
      if (!prev) return false;
      selMIdx = prev.mIdx;
      selHIdx = prev.hIdx;
      return true;
    }

    function scrollSelectedSlotIntoView() {
      var selEl = wrap.querySelector(".b-slot.selected");
      if (selEl && typeof selEl.scrollIntoView === "function") {
        selEl.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }

    function handlePopupKeydown(e) {
      if (e.key !== "Escape") return;
      var confirmBd = $("confirm-backdrop");
      if (confirmBd && !confirmBd.hidden) return;
      e.preventDefault();
      e.stopPropagation();
      closeChordPopup();
    }

    function bindPopupEsc() {
      if (popupEscBound) return;
      document.addEventListener("keydown", handlePopupKeydown, true);
      popupEscBound = true;
    }

    function unbindPopupEsc() {
      if (!popupEscBound) return;
      document.removeEventListener("keydown", handlePopupKeydown, true);
      popupEscBound = false;
    }

    function ensurePopupEl() {
      if (!chordPopupEl) {
        chordPopupEl = document.createElement("div");
        chordPopupEl.className = "chord-popup-backdrop";
        chordPopupEl.hidden = true;
        chordPopupEl.addEventListener("click", function (e) {
          if (e.target === chordPopupEl) closeChordPopup();
        });
      }
      if (!chordPopupEl.parentNode) {
        document.body.appendChild(chordPopupEl);
      }
      return chordPopupEl;
    }

    function openChordPopup() {
      var el = ensurePopupEl();
      chordPopupOpen = true;
      el.hidden = false;
      bindPopupEsc();
      renderChordPopup();
      scrollSelectedSlotIntoView();
    }

    function closeChordPopup() {
      chordPopupOpen = false;
      if (chordPopupEl) chordPopupEl.hidden = true;
      unbindPopupEsc();
    }

    function hideChordPopupTemp() {
      if (chordPopupEl) chordPopupEl.hidden = true;
      unbindPopupEsc();
    }

    function destroyChordPopup() {
      chordPopupOpen = false;
      reopenPopupAfterChordModal = false;
      temporarilyLeavingEditor = false;
      unbindPopupEsc();
      if (chordPopupEl && chordPopupEl.parentNode) {
        chordPopupEl.parentNode.removeChild(chordPopupEl);
      }
      chordPopupEl = null;
    }

    function launchChordModal(initialName, defaultTarget) {
      temporarilyLeavingEditor = true;
      reopenPopupAfterChordModal = !!chordPopupOpen;
      hideChordPopupTemp();
      var modalOpts = {
        skipPersist: true,
        onCancel: function () {
          temporarilyLeavingEditor = false;
          showEditorModal();
        }
      };
      if (defaultTarget) modalOpts.defaultSaveTarget = defaultTarget;
      openChordModal(initialName || "", song, function (savedName) {
        if (savedName && !u.isSpecialChord(savedName)) {
          recentChords = [savedName].concat(recentChords.filter(function (x) { return x !== savedName; })).slice(0, 8);
        }
        temporarilyLeavingEditor = false;
        showEditorModal();
      }, modalOpts);
    }

    function putChord(chordToken) {
      var sec = song.sections[activeSecIdx];
      var m = sec.measures[selMIdx];
      if (!m) return;
      m.chords[selHIdx] = chordToken;
      if (!u.isSpecialChord(chordToken)) {
        recentChords = [chordToken].concat(recentChords.filter(function (x) { return x !== chordToken; })).slice(0, 8);
      }
      lastFilled = { secId: sec.id, mIdx: selMIdx, hIdx: selHIdx, ts: Date.now() };
      advanceSelection();
      render();
      if (chordPopupOpen) {
        renderChordPopup();
        scrollSelectedSlotIntoView();
      }
    }

    function renderChordPopup() {
      if (!chordPopupEl || !chordPopupOpen) return;
      var prevBody = chordPopupEl.querySelector(".cp-body");
      var prevScrollTop = prevBody ? prevBody.scrollTop : 0;

      var sec = song.sections[activeSecIdx] || song.sections[0];
      if (selMIdx >= sec.measures.length) selMIdx = Math.max(0, sec.measures.length - 1);
      if (selHIdx >= sec.measures[selMIdx].chords.length) selHIdx = 0;

      var curM = sec.measures[selMIdx];
      var curChord = curM.chords[selHIdx];
      var curIsSpec = u.isSpecialChord(curChord);
      var curMissing = !curIsSpec && !store.resolveChord(curChord, song);
      var isSplit = curM.chords.length === 2;
      var prevPos = getPrevSlot(sec, selMIdx, selHIdx);
      var nextPos = getNextSlot(sec, selMIdx, selHIdx);
      var justFilled = lastFilled && lastFilled.secId === sec.id && (Date.now() - lastFilled.ts) < 900;

      var cd = buildChordData(sec);
      var regPadBtns = cd.registeredChords.map(function (c) {
        var isOvr = Object.prototype.hasOwnProperty.call(cd.overrideMap, c);
        var sty = isOvr ? ' style="border-color:var(--accent);background:var(--accent-soft);color:var(--accent);"' : '';
        var titleAttr = isOvr ? 'この曲だけの上書きコード（タップで入力）' : 'カスタム辞書に登録済み（タップで入力）';
        var badge = isOvr ? '<span style="font-size:9.5px;opacity:0.85;margin-left:2px;">曲</span>' : '';
        return '<button type="button" class="pad-btn"' + sty + ' title="' + titleAttr + '" data-put-chord="' + u.esc(c) + '">' + u.esc(c) + badge + '</button>';
      }).join("");

      var curSlotHtml;
      if (isSplit) {
        curSlotHtml = curM.chords.map(function (ch, hi) {
          var isSp = u.isSpecialChord(ch);
          var ms = !isSp && !store.resolveChord(ch, song);
          var cls = "cp-cur-half" + (hi === selHIdx ? " active" : "") + (isSp ? " is-special" : "") + (ms ? " is-missing" : "");
          return '<button type="button" class="' + cls + '" data-cp-half="' + hi + '">' +
            '<span class="cp-half-lbl">' + (hi === 0 ? "前半" : "後半") + '</span>' +
            '<b>' + u.esc(u.displayChordName(ch)) + (ms ? " ?" : "") + '</b></button>';
        }).join("");
      } else {
        var singleCls = "cp-cur-slot" + (curIsSpec ? " is-special" : "") + (curMissing ? " is-missing" : "");
        curSlotHtml = '<span class="' + singleCls + '">' + u.esc(u.displayChordName(curChord)) + (curMissing ? " ?" : "") + '</span>';
      }

      var prevTextHtml = justFilled
        ? '<span class="cp-trail-prev cp-pulse">✓ 入力: ' + u.esc(slotLabel(sec, lastFilled)) + '</span>'
        : (prevPos ? '<span class="cp-trail-prev">直前: ' + u.esc(slotLabel(sec, prevPos)) + '</span>' : '<span class="cp-trail-prev">先頭の小節です</span>');

      var nextTextHtml = nextPos.willAppend
        ? '<span class="cp-trail-next">次: 新規小節を自動追加</span>'
        : '<span class="cp-trail-next">次: ' + u.esc(slotLabel(sec, nextPos)) + '</span>';

      var missingBarHtml = curMissing
        ? '<div class="cp-missing-bar">' +
          '<span>「<strong>' + u.esc(curChord) + '</strong>」は未登録です</span>' +
          '<button type="button" class="btn btn-danger btn-xs" id="cp-reg-cur">' + u.esc(curChord) + ' を登録</button>' +
          '</div>'
        : "";

      chordPopupEl.innerHTML =
        '<div class="chord-popup-sheet" role="dialog" aria-modal="true" aria-label="コード入力">' +
        '<div class="cp-header">' +
        '<div class="cp-header-meta">' +
        '<span class="cp-pos">' + u.esc(sec.name || ("Sec" + (activeSecIdx + 1))) + ' · ' + (selMIdx + 1) + '小節目' +
        (isSplit ? '（' + (selHIdx === 0 ? "前半" : "後半") + '）' : '') + '</span>' +
        '<span class="cp-mode-badge">連続入力</span>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-xs" id="cp-close">完了</button>' +
        '</div>' +

        '<div class="cp-context">' +
        '<div class="cp-nav-row">' +
        '<button type="button" class="cp-nav-btn" id="cp-prev"' + (prevPos ? '' : ' disabled') + '>‹ 前</button>' +
        '<div class="cp-cur-wrap">' + curSlotHtml + '</div>' +
        '<button type="button" class="cp-nav-btn" id="cp-next">' + (nextPos.willAppend ? '+小節 ›' : '次 ›') + '</button>' +
        '</div>' +
        '<div class="cp-trail-row">' + prevTextHtml + nextTextHtml + '</div>' +
        renderBuilderStrokePreview(curM.stroke) +
        '</div>' +

        missingBarHtml +

        '<div class="cp-body">' +
        '<div class="cp-group">' +
        '<span class="cp-group-label">' + (cd.playKey ? 'Play ' + u.esc(cd.playKey) : '基本コード') + '</span>' +
        '<div class="cp-pad-wrap">' +
        cd.keyPal.map(function (c) {
          return '<button type="button" class="pad-btn" data-put-chord="' + u.esc(c) + '">' + u.esc(c) + '</button>';
        }).join("") +
        '</div>' +
        '</div>' +

        '<div class="cp-group">' +
        '<span class="cp-group-label">登録済み</span>' +
        '<div class="cp-pad-wrap">' +
        regPadBtns +
        '<button type="button" class="pad-btn action" id="cp-add-chord" title="新しいコードの押さえ方を登録">＋ 新規コード登録</button>' +
        '</div>' +
        '</div>' +

        (cd.extraQuick.length ? (
          '<div class="cp-group">' +
          '<span class="cp-group-label">最近/使用中</span>' +
          '<div class="cp-pad-wrap">' +
          cd.extraQuick.map(function (c) {
            return '<button type="button" class="pad-btn" data-put-chord="' + u.esc(c) + '">' + u.esc(c) + '</button>';
          }).join("") +
          '</div>' +
          '</div>'
        ) : "") +

        '<div class="cp-group">' +
        '<span class="cp-group-label">ルート</span>' +
        '<div class="cp-pad-wrap">' +
        u.NOTES.map(function (n) {
          return '<button type="button" class="pad-btn' + (builderRoot === n ? " active" : "") + '" data-root="' + n + '">' + n + '</button>';
        }).join("") +
        '</div>' +
        '</div>' +

        (builderRoot ? (
          '<div class="cp-group">' +
          '<span class="cp-group-label">' + u.esc(builderRoot) + ' の種類</span>' +
          '<div class="cp-pad-wrap">' +
          QUALS.map(function (q) {
            return '<button type="button" class="pad-btn" data-put-chord="' + u.esc(builderRoot + q.q) + '">' + u.esc(builderRoot + q.q) + '</button>';
          }).join("") +
          '</div>' +
          '</div>'
        ) : "") +

        '<div class="cp-group cp-group-sep">' +
        '<span class="cp-group-label">特殊</span>' +
        '<div class="cp-pad-wrap">' +
        '<button type="button" class="pad-btn special" data-put-chord="' + u.REST + '">休 (N.C.)</button>' +
        '<button type="button" class="pad-btn special" data-put-chord="' + u.EMPTY + '">空白</button>' +
        '<button type="button" class="pad-btn special" data-put-chord="' + u.CONT + '">継続 (―)</button>' +
        '</div>' +
        '</div>' +

        '<div class="cp-group">' +
        '<span class="cp-group-label">小節操作</span>' +
        '<div class="cp-pad-wrap">' +
        '<button type="button" class="pad-btn action" id="cp-toggle-split">' + (isSplit ? "1つに結合" : "2拍に分割") + '</button>' +
        '<button type="button" class="pad-btn action" id="cp-back-slot"' + (prevPos ? '' : ' disabled') + '>⌫ 戻る</button>' +
        '<button type="button" class="pad-btn action" id="cp-ins-before">前に挿入</button>' +
        '<button type="button" class="pad-btn action" id="cp-ins-after">後ろに挿入</button>' +
        '<button type="button" class="pad-btn action" id="cp-dup-row">行(4小節)複製</button>' +
        '<button type="button" class="pad-btn action" id="cp-split-sec">ここで分割</button>' +
        '<button type="button" class="pad-btn action" style="color:var(--danger);" id="cp-del-m">小節削除</button>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '</div>';

      var newBody = chordPopupEl.querySelector(".cp-body");
      if (newBody && prevScrollTop > 0) newBody.scrollTop = prevScrollTop;

      chordPopupEl.querySelector("#cp-close").addEventListener("click", closeChordPopup);
      chordPopupEl.querySelector("#cp-prev").addEventListener("click", function () {
        lastFilled = null;
        if (stepBackSlot()) {
          render();
          renderChordPopup();
          scrollSelectedSlotIntoView();
        }
      });
      chordPopupEl.querySelector("#cp-next").addEventListener("click", function () {
        lastFilled = null;
        advanceSelection();
        render();
        renderChordPopup();
        scrollSelectedSlotIntoView();
      });
      chordPopupEl.querySelectorAll("[data-cp-half]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          lastFilled = null;
          selHIdx = parseInt(btn.getAttribute("data-cp-half"), 10);
          render();
          renderChordPopup();
        });
      });

      var regCurBtn = chordPopupEl.querySelector("#cp-reg-cur");
      if (regCurBtn) {
        regCurBtn.addEventListener("click", function () {
          launchChordModal(curChord);
        });
      }
      var addChordBtn = chordPopupEl.querySelector("#cp-add-chord");
      if (addChordBtn) {
        addChordBtn.addEventListener("click", function () {
          launchChordModal("", "global");
        });
      }

      chordPopupEl.querySelectorAll("[data-put-chord]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          putChord(btn.getAttribute("data-put-chord"));
        });
      });
      chordPopupEl.querySelectorAll("[data-root]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var r = btn.getAttribute("data-root");
          builderRoot = (builderRoot === r) ? null : r;
          renderChordPopup();
        });
      });

      chordPopupEl.querySelector("#cp-toggle-split").addEventListener("click", function () {
        var m = sec.measures[selMIdx];
        lastFilled = null;
        if (m.chords.length === 2) {
          m.chords = [m.chords[0]];
          selHIdx = 0;
        } else {
          m.chords = [m.chords[0], u.EMPTY];
          selHIdx = (m.chords[0] === u.EMPTY) ? 0 : 1;
        }
        render();
        renderChordPopup();
      });
      chordPopupEl.querySelector("#cp-back-slot").addEventListener("click", function () {
        lastFilled = null;
        if (stepBackSlot()) {
          render();
          renderChordPopup();
          scrollSelectedSlotIntoView();
        }
      });
      chordPopupEl.querySelector("#cp-ins-before").addEventListener("click", function () {
        var p = u.getPresetById(getSectionStrokePresetId(sec), store.getStrokePresets());
        sec.measures.splice(selMIdx, 0, applyPresetToNewMeasure(sec, selMIdx, p));
        selHIdx = 0;
        lastFilled = null;
        render();
        renderChordPopup();
        scrollSelectedSlotIntoView();
      });
      chordPopupEl.querySelector("#cp-ins-after").addEventListener("click", function () {
        var p = u.getPresetById(getSectionStrokePresetId(sec), store.getStrokePresets());
        sec.measures.splice(selMIdx + 1, 0, applyPresetToNewMeasure(sec, selMIdx + 1, p));
        selMIdx++;
        selHIdx = 0;
        lastFilled = null;
        render();
        renderChordPopup();
        scrollSelectedSlotIntoView();
      });
      chordPopupEl.querySelector("#cp-dup-row").addEventListener("click", function () {
        var rowStart = Math.floor(selMIdx / 4) * 4;
        var rowSlice = sec.measures.slice(rowStart, rowStart + 4).map(function (mm) {
          var c = u.deepClone(mm); c.id = u.uid("m"); return c;
        });
        Array.prototype.splice.apply(sec.measures, [rowStart + rowSlice.length, 0].concat(rowSlice));
        lastFilled = null;
        toast(rowSlice.length + "小節を複製しました");
        render();
        renderChordPopup();
      });
      chordPopupEl.querySelector("#cp-split-sec").addEventListener("click", function () {
        if (selMIdx <= 0) {
          toast("2小節目以降をタップすると、そこから新セクションに分割できます");
          return;
        }
        var moved = sec.measures.splice(selMIdx);
        var newSec = {
          id: u.uid("sec"),
          name: (sec.name || "セクション") + "（後半）",
          capo: sec.capo === undefined ? null : sec.capo,
          bpm: sec.bpm === undefined ? null : sec.bpm,
          measures: moved
        };
        if (sec.strokePresetId) newSec.strokePresetId = sec.strokePresetId;
        if (sec.strokePresetCustom) newSec.strokePresetCustom = true;
        song.sections.splice(activeSecIdx + 1, 0, newSec);
        activeSecIdx++;
        selMIdx = 0;
        selHIdx = 0;
        lastFilled = null;
        closeChordPopup();
        render();
        toast("この小節から新セクションに分割しました");
        var nameInput = wrap.querySelector("#sb-sec-name");
        if (nameInput) { nameInput.focus(); nameInput.select(); }
      });
      chordPopupEl.querySelector("#cp-del-m").addEventListener("click", function () {
        if (sec.measures.length <= 1) { toast("最後の1小節は削除できません"); return; }
        sec.measures.splice(selMIdx, 1);
        selMIdx = Math.max(0, Math.min(selMIdx, sec.measures.length - 1));
        selHIdx = 0;
        lastFilled = null;
        render();
        renderChordPopup();
        scrollSelectedSlotIntoView();
      });
    }

    function render() {
      var modalBody = $("modal-body");
      var prevModalScroll = modalBody ? modalBody.scrollTop : 0;

      var allPresets = store.getStrokePresets();
      var sec = song.sections[activeSecIdx] || song.sections[0];
      if (selMIdx >= sec.measures.length) selMIdx = Math.max(0, sec.measures.length - 1);
      if (selHIdx >= sec.measures[selMIdx].chords.length) selHIdx = 0;

      var cd = buildChordData(sec);
      var playKey = cd.playKey;
      var missingChords = cd.missingChords;

      var currentSecPresetId = secPresetDrafts[sec.id] || getSectionStrokePresetId(sec);
      if (!allPresets.some(function (p) { return p.id === currentSecPresetId; })) {
        currentSecPresetId = allPresets.some(function (p) { return p.id === song.defaultStrokePresetId; })
          ? song.defaultStrokePresetId
          : (allPresets[0] ? allPresets[0].id : "8beat_royal");
      }

      var presetOpts = allPresets.map(function (p) {
        var tag = p.category === "マイプリセット" ? "★ " : (p.resolution === 16 ? "[16] " : "[8] ");
        var altTag = (p.pattern2 && p.name.indexOf("2小節") === -1) ? " [2小節]" : "";
        return '<option value="' + u.esc(p.id) + '"' + (currentSecPresetId === p.id ? " selected" : "") + '>' + tag + u.esc(p.name) + altTag + '</option>';
      }).join("");

      var defPresetOpts = allPresets.map(function (p) {
        var tag = p.category === "マイプリセット" ? "★ " : (p.resolution === 16 ? "[16] " : "[8] ");
        var altTag = (p.pattern2 && p.name.indexOf("2小節") === -1) ? " [2小節]" : "";
        return '<option value="' + u.esc(p.id) + '"' + (song.defaultStrokePresetId === p.id ? " selected" : "") + '>' + tag + u.esc(p.name) + altTag + '</option>';
      }).join("");

      var secTabs = song.sections.map(function (s, i) {
        return '<button type="button" class="sec-tab-btn' + (i === activeSecIdx ? " active" : "") + '" data-sec-tab="' + i + '">' +
          u.esc(s.name || ("Sec" + (i + 1))) + ' (' + s.measures.length + ')</button>';
      }).join("") + '<button type="button" class="btn btn-outline btn-xs" id="sb-add-sec">＋ セクション</button>';

      var gridHtml = sec.measures.map(function (m, mi) {
        var slotsHtml = m.chords.map(function (c, hi) {
          var isSel = (mi === selMIdx && hi === selHIdx);
          var isSpec = u.isSpecialChord(c);
          var missing = !isSpec && !store.resolveChord(c, song);
          var cls = "b-slot" + (isSel ? " selected" : "") + (isSpec ? " is-special" : "") + (missing ? " is-missing" : "");
          return '<button type="button" class="' + cls + '" data-b-m="' + mi + '" data-b-h="' + hi + '">' +
            u.esc(u.displayChordName(c)) + (missing ? " ?" : "") + '</button>';
        }).join("");
        var stLen = (Array.isArray(m.stroke) && m.stroke.length === 16) ? 16 : 8;
        var headRight = (m.chords.length === 2 ? "2拍×2・" : "") + stLen + "b";
        return '<div class="b-measure">' +
          '<div class="b-measure-head"><span>' + (mi + 1) + '小節</span><span>' + headRight + '</span></div>' +
          '<div class="b-slots">' + slotsHtml + '</div>' +
          renderBuilderStrokePreview(m.stroke) +
          renderBuilderLyricPreview(m.lyrics) +
          '</div>';
      }).join("");

      var missingBanner = missingChords.length ? (
        '<div style="background:var(--danger-bg);color:var(--danger);padding:6px 8px;border-radius:6px;font-size:11.5px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
        '<span>未登録コードがあります: <strong>' + missingChords.map(u.esc).join(", ") + '</strong></span>' +
        '<button type="button" class="btn btn-danger btn-xs" id="sb-reg-missing">' + u.esc(missingChords[0]) + ' を登録</button></div>'
      ) : "";

      wrap.innerHTML =
        '<div class="form-grid">' +
        '<div class="field"><label>曲名</label><input id="sb-title" class="input" value="' + u.esc(song.title) + '" placeholder="例: マリーゴールド"></div>' +
        '<div class="field"><label>アーティスト</label><input id="sb-artist" class="input" value="' + u.esc(song.artist) + '" placeholder="例: あいみょん"></div>' +
        '<div class="field"><label>基本BPM</label><input id="sb-bpm" type="number" min="30" max="260" step="any" class="input" value="' + (song.bpm || 100) + '"></div>' +
        '<div class="field"><label>基本カポ</label><select id="sb-capo" class="select">' +
        [0,1,2,3,4,5,6,7,8,9,10,11,12].map(function (c) {
          return '<option value="' + c + '"' + ((song.capo || 0) === c ? " selected" : "") + '>' + (c === 0 ? "なし" : "Capo " + c) + '</option>';
        }).join("") +
        '</select></div>' +
        '<div class="field"><label>原曲キー（空欄OK）</label><select id="sb-key" class="select">' +
        '<option value=""' + (!song.key ? " selected" : "") + '>未設定（-）</option>' +
        '<optgroup label="メジャー">' +
        Object.keys(u.KEY_PALETTES).filter(function (k) { return k.slice(-1) !== "m"; }).map(function (k) {
          return '<option value="' + k + '"' + (song.key === k ? " selected" : "") + '>' + k + '</option>';
        }).join("") +
        '</optgroup>' +
        '<optgroup label="マイナー">' +
        Object.keys(u.KEY_PALETTES).filter(function (k) { return k.slice(-1) === "m"; }).map(function (k) {
          return '<option value="' + k + '"' + (song.key === k ? " selected" : "") + '>' + k + '</option>';
        }).join("") +
        '</optgroup>' +
        '</select></div>' +
        '<div class="field"><label>基本ストローク</label><select id="sb-def-stroke" class="select">' + defPresetOpts + '</select></div>' +
        '<div class="field"><label>歌詞モード</label><select id="sb-lyric-mode" class="select">' +
        u.LYRIC_MODES.map(function (lm) {
          var lbl = lm.id === "single" ? "1拍1文字（標準）" : (lm.id === "multi" ? "複数文字（スペース区切り）" : "英語（スペース区切り・-分割）");
          return '<option value="' + lm.id + '"' + (song.lyricMode === lm.id ? " selected" : "") + '>' + u.esc(lbl) + '</option>';
        }).join("") +
        '</select></div>' +
        '</div>' +

        '<div class="builder-sec-tabs">' + secTabs + '</div>' +

        '<div class="sec-config-bar">' +
        '<div class="field" style="flex:1;min-width:100px;"><label>セクション名</label><input id="sb-sec-name" class="input" value="' + u.esc(sec.name) + '"></div>' +
        '<div class="field" style="width:128px;"><label>カポ上書' +
        (song.key && u.getEffectiveCapo(song, sec) > 0 ? '（Play: ' + u.esc(playKey) + '）' : '') +
        '</label><select id="sb-sec-capo" class="select">' +
        '<option value=""' + ((sec.capo === null || sec.capo === undefined) ? " selected" : "") + '>基本' + ((song.capo || 0) > 0 ? ' (C' + song.capo + ')' : ' (なし)') + '</option>' +
        [0,1,2,3,4,5,6,7,8,9,10,11,12].map(function (c) {
          return '<option value="' + c + '"' + (sec.capo === c ? " selected" : "") + '>' + (c === 0 ? "なし (0)" : "Capo " + c) + '</option>';
        }).join("") +
        '</select></div>' +
        '<div class="field" style="width:82px;"><label>BPM上書</label><input id="sb-sec-bpm" type="number" min="30" max="260" step="any" class="input" value="' + (sec.bpm || "") + '" placeholder="基本"></div>' +
        '<div class="field" style="min-width:155px;"><label>このセクションにストローク適用</label><div style="display:flex;gap:3px;">' +
        '<select id="sb-sec-preset" class="select select-sm" style="flex:1;">' + presetOpts + '</select>' +
        '<button type="button" class="btn btn-outline btn-xs" id="sb-apply-sec-preset">適用</button>' +
        '</div></div>' +
        '<div style="display:flex;gap:3px;flex-wrap:wrap;width:100%;padding-top:4px;border-top:1px solid var(--border);">' +
        '<button type="button" class="btn btn-ghost btn-xs" id="sb-sec-left">← 前へ</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" id="sb-sec-right">次へ →</button>' +
        '<button type="button" class="btn btn-outline btn-xs" id="sb-sec-dup">複製</button>' +
        '<select id="sb-tr-semi" class="select select-sm" style="width:auto;padding:2px 4px;font-size:11px;">' +
        [-2,-1,1,2,3,4,5,6].map(function (st) { return '<option value="' + st + '"' + (st === 2 ? " selected" : "") + '>' + (st > 0 ? "+" + st : st) + '半音</option>'; }).join("") +
        '</select>' +
        '<button type="button" class="btn btn-outline btn-xs" id="sb-sec-tr-dup">移調複製</button>' +
        '<button type="button" class="btn btn-danger-outline btn-xs" id="sb-sec-del">セクション削除</button>' +
        '<button type="button" class="btn btn-outline btn-xs" id="sb-open-lyrics" style="margin-left:auto;">歌詞を編集</button>' +
        '</div>' +
        '</div>' +

        missingBanner +
        '<div class="sb-hint-bar">小節をタップするとコード入力ポップアップが開きます（選んだまま連続入力できます）</div>' +
        '<div class="builder-grid">' + gridHtml +
        '<button type="button" class="b-measure b-measure-add" id="sb-add-m" title="末尾に小節を追加"><span>＋ 小節追加</span></button>' +
        '</div>';

      if (modalBody && prevModalScroll > 0) modalBody.scrollTop = prevModalScroll;

      // Bind metadata
      wrap.querySelector("#sb-title").addEventListener("input", function (e) { song.title = e.target.value; });
      wrap.querySelector("#sb-artist").addEventListener("input", function (e) { song.artist = e.target.value; });
     wrap.querySelector("#sb-bpm").addEventListener("change", function (e) {
        var v = parseFloat(e.target.value);
        song.bpm = Number.isFinite(v) ? Math.min(260, Math.max(30, v)) : 100;
      });
      wrap.querySelector("#sb-capo").addEventListener("change", function (e) {
        song.capo = parseInt(e.target.value, 10) || 0;
        render();
      });
      wrap.querySelector("#sb-key").addEventListener("change", function (e) { song.key = e.target.value; render(); });
      wrap.querySelector("#sb-def-stroke").addEventListener("change", function (e) {
        var prevId = song.defaultStrokePresetId;
        var nextId = e.target.value;
        if (prevId === nextId) return;
        song.defaultStrokePresetId = nextId;

        var allPresetsNow = store.getStrokePresets();
        var prevP = u.getPresetById(prevId, allPresetsNow);
        var nextP = u.getPresetById(nextId, allPresetsNow);
        if (!prevP || !nextP) {
          render();
          return;
        }

        function applyDefaultToSections(forceAll) {
          var updatedSec = 0;
          var updatedMeas = 0;
          song.sections.forEach(function (s) {
            if (!forceAll && isSectionStrokeOverridden(s)) return;
            if (forceAll) {
              delete s.strokePresetId;
              delete s.strokePresetCustom;
              delete secPresetDrafts[s.id];
              applyPresetToSection(s, nextP, !!nextP.pattern2);
              updatedSec++;
              updatedMeas += s.measures.length;
              return;
            }
            var touched = false;
            s.measures.forEach(function (m, i) {
              var prevPat = (prevP.pattern2 && i % 2 === 1) ? prevP.pattern2 : prevP.pattern;
              if (prevPat && sameStrokeArr(m.stroke, prevPat)) {
                m.stroke = (nextP.pattern2 && i % 2 === 1) ? nextP.pattern2.slice() : nextP.pattern.slice();
                updatedMeas++;
                touched = true;
              }
            });
            if (touched) updatedSec++;
          });
          if (updatedMeas > 0) {
            toast("「" + nextP.name + "」を" + updatedSec + "セクション（" + updatedMeas + "小節）に反映しました");
          }
          render();
        }

        if (isNew) {
          applyDefaultToSections(false);
          return;
        }

        var targetSecs = song.sections.filter(function (s) { return !isSectionStrokeOverridden(s); });
        confirmDialog(
          "基本ストロークの反映確認",
          "基本ストロークを「" + nextP.name + "」に変更しました。\n個別設定していないセクション（" + targetSecs.length + "件）の小節にも一括反映しますか？",
          "一括反映する",
          "btn-primary"
        ).then(function (ok) {
          if (ok) {
            applyDefaultToSections(true);
          } else {
            render();
          }
        });
      });
      wrap.querySelector("#sb-lyric-mode").addEventListener("change", function (e) {
        var prevMode = u.normalizeLyricMode(song.lyricMode);
        var nextMode = u.normalizeLyricMode(e.target.value);
        if (prevMode === nextMode) return;
        if (nextMode === "single" && prevMode !== "single") {
          var changed = countSplitChangesToSingle(song);
          if (changed > 0) {
            e.target.value = prevMode;
            confirmDialog(
              "歌詞モード変更の確認",
              "複数文字・英語のマスがある小節（" + changed + "小節）は、歌詞編集画面で開いて保存すると1文字ずつ再分割されます。\n「1拍1文字」に切り替えますか？",
              "切り替える",
              "btn-primary"
            ).then(function (ok) {
              if (!ok) return;
              song.lyricMode = "single";
              var sel = wrap.querySelector("#sb-lyric-mode");
              if (sel) sel.value = "single";
            });
            return;
          }
        }
        song.lyricMode = nextMode;
      });

      // Section tabs
      wrap.querySelectorAll("[data-sec-tab]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          activeSecIdx = parseInt(btn.getAttribute("data-sec-tab"), 10);
          selMIdx = 0; selHIdx = 0;
          lastFilled = null;
          render();
        });
      });
      wrap.querySelector("#sb-add-sec").addEventListener("click", function () {
        var p = u.getPresetById(song.defaultStrokePresetId, store.getStrokePresets());
        var newSec = {
          id: u.uid("sec"),
          name: "新セクション",
          capo: null,
          bpm: null,
          measures: [makeMeasure([u.EMPTY], p), makeMeasure([u.EMPTY], p), makeMeasure([u.EMPTY], p), makeMeasure([u.EMPTY], p)]
        };
        applyPresetToSection(newSec, p, !!p.pattern2);
        song.sections.push(newSec);
        activeSecIdx = song.sections.length - 1;
        selMIdx = 0; selHIdx = 0;
        lastFilled = null;
        render();
      });

      // Section config
      wrap.querySelector("#sb-sec-name").addEventListener("input", function (e) {
        sec.name = e.target.value;
        var tab = wrap.querySelector('[data-sec-tab="' + activeSecIdx + '"]');
        if (tab) tab.textContent = (sec.name || ("Sec" + (activeSecIdx + 1))) + " (" + sec.measures.length + ")";
      });
      wrap.querySelector("#sb-sec-capo").addEventListener("change", function (e) {
        sec.capo = e.target.value === "" ? null : (parseInt(e.target.value, 10) || 0);
        render();
      });
      wrap.querySelector("#sb-sec-bpm").addEventListener("change", function (e) {
        var v = parseFloat(e.target.value);
        sec.bpm = (Number.isFinite(v) && v >= 30 && v <= 260) ? v : null;
      });
      wrap.querySelector("#sb-sec-preset").addEventListener("change", function (e) {
        secPresetDrafts[sec.id] = e.target.value;
      });
      wrap.querySelector("#sb-apply-sec-preset").addEventListener("click", function () {
        var pid = wrap.querySelector("#sb-sec-preset").value;
        var p = u.getPresetById(pid, store.getStrokePresets());
        applyPresetToSection(sec, p, !!p.pattern2);
        sec.strokePresetId = pid;
        delete sec.strokePresetCustom;
        delete secPresetDrafts[sec.id];
        toast("「" + p.name + "」をセクションに適用しました");
        render();
      });

      wrap.querySelector("#sb-sec-left").addEventListener("click", function () {
        if (activeSecIdx <= 0) return;
        var tmp = song.sections[activeSecIdx - 1];
        song.sections[activeSecIdx - 1] = sec;
        song.sections[activeSecIdx] = tmp;
        activeSecIdx--;
        lastFilled = null;
        render();
      });
      wrap.querySelector("#sb-sec-right").addEventListener("click", function () {
        if (activeSecIdx >= song.sections.length - 1) return;
        var tmp = song.sections[activeSecIdx + 1];
        song.sections[activeSecIdx + 1] = sec;
        song.sections[activeSecIdx] = tmp;
        activeSecIdx++;
        lastFilled = null;
        render();
      });
      wrap.querySelector("#sb-sec-dup").addEventListener("click", function () {
        var copy = u.deepClone(sec);
        copy.id = u.uid("sec");
        copy.name = (sec.name || "セクション") + "（コピー）";
        copy.measures.forEach(function (m) { m.id = u.uid("m"); });
        song.sections.splice(activeSecIdx + 1, 0, copy);
        activeSecIdx++;
        lastFilled = null;
        render();
      });
      wrap.querySelector("#sb-sec-tr-dup").addEventListener("click", function () {
        var semi = parseInt(wrap.querySelector("#sb-tr-semi").value, 10) || 0;
        var copy = u.deepClone(sec);
        copy.id = u.uid("sec");
        copy.name = (sec.name || "セクション") + " (" + (semi > 0 ? "+" : "") + semi + ")";
        copy.measures.forEach(function (m) {
          m.id = u.uid("m");
          m.chords = m.chords.map(function (c) { return u.transposeChord(c, semi); });
        });
        song.sections.splice(activeSecIdx + 1, 0, copy);
        activeSecIdx++;
        lastFilled = null;
        toast((semi > 0 ? "+" : "") + semi + "半音で複製しました");
        render();
      });
      wrap.querySelector("#sb-sec-del").addEventListener("click", function () {
        if (song.sections.length <= 1) { toast("最後の1セクションは削除できません"); return; }
        confirmDialog("セクション削除", "「" + sec.name + "」を削除しますか？", "削除", "btn-danger").then(function (ok) {
          if (!ok) return;
          song.sections.splice(activeSecIdx, 1);
          activeSecIdx = Math.max(0, activeSecIdx - 1);
          selMIdx = 0; selHIdx = 0;
          lastFilled = null;
          render();
        });
      });
      wrap.querySelector("#sb-open-lyrics").addEventListener("click", function () {
        temporarilyLeavingEditor = true;
        hideChordPopupTemp();
        openLyricEditor(song, activeSecIdx, selMIdx, null, {
          skipPersist: true,
          onClose: function () {
            temporarilyLeavingEditor = false;
            showEditorModal();
          }
        });
      });

      // Missing chord button (banner)
      var regBtn = wrap.querySelector("#sb-reg-missing");
      if (regBtn) {
        regBtn.addEventListener("click", function () {
          launchChordModal(missingChords[0]);
        });
      }

      // Measure grid slots -> select & open continuous chord input popup
      wrap.querySelectorAll("[data-b-m]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          selMIdx = parseInt(btn.getAttribute("data-b-m"), 10);
          selHIdx = parseInt(btn.getAttribute("data-b-h"), 10);
          lastFilled = null;
          render();
          openChordPopup();
        });
      });

      // Quick add measure button at the end of grid
      var addMBtn = wrap.querySelector("#sb-add-m");
      if (addMBtn) {
        addMBtn.addEventListener("click", function () {
          var p = u.getPresetById(getSectionStrokePresetId(sec), store.getStrokePresets());
          sec.measures.push(applyPresetToNewMeasure(sec, sec.measures.length, p));
          selMIdx = sec.measures.length - 1;
          selHIdx = 0;
          lastFilled = null;
          render();
          scrollSelectedSlotIntoView();
        });
      }
    }

    function showEditorModal() {
      render();
      if (initialSong === null) initialSong = JSON.stringify(song);
      openModal(
        isNew ? "新規曲を作成（コード入力）" : "曲設定・コード編集",
        wrap,
        [
          { label: "キャンセル", cls: "btn-ghost btn-sm", onClick: requestCloseModal },
          {
            label: isNew ? "作成して開く" : "変更を保存",
            cls: "btn-primary btn-sm",
            onClick: function () {
              if (!song.title.trim()) { song.title = "無題の曲"; }
              if (!isNew && origSong) store.pushUndo(origSong);
              store.upsertSong(song);
              closeModal();
              savedToast(isNew ? "曲を作成しました" : "保存しました");
              if (onSaved) onSaved(song);
            }
          }
        ],
        "modal-xl",
        function () {
          if (!temporarilyLeavingEditor) destroyChordPopup();
        },
        function () { return JSON.stringify(song) !== initialSong; }
      );
      if (reopenPopupAfterChordModal) {
        reopenPopupAfterChordModal = false;
        temporarilyLeavingEditor = false;
        openChordPopup();
      }
    }

    showEditorModal();
  }

  // =====================================================================
  // 3. STROKE EDITOR MODAL (8/16 beat, 2-bar alternating, My Preset CRUD)
  // =====================================================================
  function openStrokeEditor(song, secIdx, mIdx, onSaved) {
    var sec = song.sections[secIdx] || song.sections[0];
    var meas = sec.measures[mIdx] || sec.measures[0];
    var draft = meas.stroke.slice();
    var initialDraft = JSON.stringify(draft);
    var draft2 = null; // initialized when 2-bar mode enabled or 2-bar preset loaded
    var twoBarEnabled = false;
    var activeBar = 1; // 1 | 2
    var brush = "D";
    var range = "one";
    var useAltApply = true;
    var editingPresetId = null; // tracks currently loaded custom preset for overwrite save
    var presetNameDraft = "";
    var wrap = document.createElement("div");

    function getActiveDraft() {
      return (twoBarEnabled && activeBar === 2) ? draft2 : draft;
    }

    function setActiveDraft(arr) {
      if (twoBarEnabled && activeBar === 2) draft2 = arr;
      else draft = arr;
    }

    function findCustomPresetById(id) {
      if (!id) return null;
      var cps = store.getCustomPresets();
      for (var i = 0; i < cps.length; i++) {
        if (cps[i].id === id) return cps[i];
      }
      return null;
    }

    function findCustomPresetByName(name) {
      var target = String(name || "").trim();
      if (!target) return null;
      var cps = store.getCustomPresets();
      for (var i = 0; i < cps.length; i++) {
        if ((cps[i].name || "").trim() === target) return cps[i];
      }
      return null;
    }

    function render() {
      var curDraft = getActiveDraft();
      var res = curDraft.length === 16 ? 16 : 8;
      var allPresets = store.getStrokePresets();
      var editingPreset = findCustomPresetById(editingPresetId);
      if (editingPresetId && !editingPreset) editingPresetId = null;

      var cats = ["伸ばし・4分", "8ビート", "16ビート", "マイプリセット"];

      var brushHtml = u.STROKE_CYCLE.map(function (k) {
        var info = u.STROKE_MAP[k];
        return '<button type="button" class="brush-btn' + (brush === k ? " active" : "") + '" data-brush="' + k + '">' +
          '<span style="font-size:15px;">' + info.sym + '</span><span style="font-size:11px;">' + info.label + '</span></button>';
      }).join("");

      var cellsHtml = curDraft.map(function (k, i) {
        var info = u.STROKE_MAP[k] || u.STROKE_MAP["."];
        var halfMark = (i === (res / 2));
        var beatLabel = res === 16
          ? (Math.floor(i / 4) + 1) + ["", "e", "&", "a"][i % 4]
          : (Math.floor(i / 2) + 1) + (i % 2 === 0 ? "" : "&");
        return '<div class="stroke-edit-cell' + (halfMark ? " half-mark" : "") + '" data-se-i="' + i + '">' +
          '<span class="se-idx">' + beatLabel + '</span>' +
          '<span class="se-sym ' + info.cls + '">' + info.sym + '</span></div>';
      }).join("");

      var barTabsHtml = twoBarEnabled ? (
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;padding:6px 8px;background:var(--bg-subtle);border-radius:6px;border:1px solid var(--border);">' +
        '<button type="button" class="chip-btn' + (activeBar === 1 ? " active" : "") + '" id="se-tab-b1">1小節目 (' + draft.length + 'b)</button>' +
        '<button type="button" class="chip-btn' + (activeBar === 2 ? " active" : "") + '" id="se-tab-b2">2小節目 (' + draft2.length + 'b)</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" id="se-copy-bar" style="margin-left:auto;">' + (activeBar === 1 ? "1→2にコピー" : "2→1にコピー") + '</button>' +
        '</div>'
      ) : "";

      var presetsHtml = cats.map(function (cat) {
        var list = allPresets.filter(function (p) { return p.category === cat; });
        if (!list.length) return "";
        return '<div style="margin-bottom:6px;"><div style="font-size:10.5px;font-weight:700;color:var(--text-muted);">' + cat + '</div>' +
          '<div class="preset-list">' + list.map(function (p) {
            var isLoaded = !!(editingPreset && p.id === editingPreset.id);
            var tag2 = (p.pattern2 && p.name.indexOf("2小節") === -1) ? " [2小節]" : "";
            var btnStyle = isLoaded ? ' style="border-color:var(--accent);background:var(--accent-soft);color:var(--accent);"' : '';
            return '<span style="display:inline-flex;align-items:center;gap:2px;">' +
              '<button type="button" class="btn btn-outline btn-xs"' + btnStyle + ' data-pre-id="' + u.esc(p.id) + '">' + u.esc(p.name) + tag2 + '</button>' +
              (p.isCustom ? '<button type="button" class="btn btn-ghost btn-xs" style="color:var(--danger);padding:2px 4px;" title="削除" data-pre-del="' + u.esc(p.id) + '">×</button>' : '') +
              '</span>';
          }).join("") + '</div></div>';
      }).join("");

      var editingBannerHtml = editingPreset ? (
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;color:var(--accent);font-weight:700;margin-bottom:5px;">' +
        '<span>編集中: ★ ' + u.esc(editingPreset.name) + (editingPreset.pattern2 ? " [2小節]" : "") + '</span>' +
        '<button type="button" class="btn btn-ghost btn-xs" id="se-clear-editing" style="padding:1px 6px;font-size:10.5px;">解除</button>' +
        '</div>'
      ) : "";

      var saveBtnsHtml = editingPreset ? (
        '<button type="button" class="btn btn-primary btn-xs" id="se-overwrite-preset">★ 上書き保存</button>' +
        '<button type="button" class="btn btn-outline btn-xs" id="se-save-preset">新規保存</button>'
      ) : (
        '<button type="button" class="btn btn-outline btn-xs" id="se-save-preset">★ マイプリセット保存</button>'
      );

      var chordsLabel = meas.chords.map(u.displayChordName).join(" / ");
      var altHint = "";
      if (twoBarEnabled) {
        if (range === "one") {
          if (mIdx + 1 < sec.measures.length) {
            altHint = '<label style="font-size:11.5px;display:flex;align-items:center;gap:4px;margin-top:6px;color:var(--accent);font-weight:700;"><input type="checkbox" id="se-alt2"' + (useAltApply ? " checked" : "") + '> 次の小節（' + (mIdx + 2) + '小節目）にも2小節目パターンを反映</label>';
          } else {
            altHint = '<div style="font-size:11px;margin-top:6px;color:var(--text-muted);">※ 最終小節のため、選択中タブ（' + activeBar + '小節目）のパターンのみ反映します</div>';
          }
        } else if (range === "sec_all") {
          altHint = '<label style="font-size:11.5px;display:flex;align-items:center;gap:4px;margin-top:6px;color:var(--accent);font-weight:700;"><input type="checkbox" id="se-alt2"' + (useAltApply ? " checked" : "") + '> セクション全体で2小節交互（奇数=1 / 偶数=2）で反映</label>';
        } else if (range === "song_all") {
          altHint = '<label style="font-size:11.5px;display:flex;align-items:center;gap:4px;margin-top:6px;color:var(--accent);font-weight:700;"><input type="checkbox" id="se-alt2"' + (useAltApply ? " checked" : "") + '> 各セクション内で2小節交互（奇数=1 / 偶数=2）で反映</label>';
        } else {
          altHint = '<div style="font-size:11px;margin-top:6px;color:var(--text-muted);">※ 選択中タブ（' + activeBar + '小節目）のパターンを対象小節に適用します</div>';
        }
      }

      wrap.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
        '<div style="font-size:12.5px;font-weight:800;">' + u.esc(sec.name) + ' ' + (mIdx + 1) + '小節目（コード: ' + u.esc(chordsLabel) + '）</div>' +
        '<div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center;">' +
        '<button type="button" class="chip-btn' + (twoBarEnabled ? " active" : "") + '" id="se-toggle-2bar">2小節交互</button>' +
        '<button type="button" class="chip-btn' + (res === 8 ? " active" : "") + '" id="se-res-8">8マス</button>' +
        '<button type="button" class="chip-btn' + (res === 16 ? " active" : "") + '" id="se-res-16">16マス</button>' +
        '</div>' +
        '</div>' +
        barTabsHtml +
        '<div class="stroke-palette">' + brushHtml + '</div>' +
        '<div class="stroke-edit-grid' + (res === 16 ? " res-16" : "") + '">' + cellsHtml + '</div>' +
        '<div style="margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border);">' +
        editingBannerHtml +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' +
        '<input id="se-mypreset-name" class="input" style="max-width:190px;padding:4px 8px;font-size:12px;" value="' + u.esc(presetNameDraft) + '" placeholder="マイプリセット名">' +
        saveBtnsHtml +
        '<button type="button" class="btn btn-ghost btn-xs" id="se-reset-bar">' + (twoBarEnabled ? (activeBar + "小節目を8ビートに戻す") : "8ビートに戻す") + '</button>' +
        '</div>' +
        '</div>' +
        presetsHtml +
        '<div style="margin-top:10px;padding:8px;background:var(--bg-subtle);border-radius:6px;">' +
        '<div class="field"><label>反映範囲</label><select id="se-range" class="select">' +
        '<option value="one"' + (range === "one" ? " selected" : "") + '>この小節のみ' + (twoBarEnabled && mIdx + 1 < sec.measures.length ? "（＋次の小節）" : "") + '</option>' +
        '<option value="sec_odd"' + (range === "sec_odd" ? " selected" : "") + '>このセクションの奇数小節</option>' +
        '<option value="sec_even"' + (range === "sec_even" ? " selected" : "") + '>このセクションの偶数小節</option>' +
        '<option value="sec_all"' + (range === "sec_all" ? " selected" : "") + '>このセクション全体</option>' +
        '<option value="song_all"' + (range === "song_all" ? " selected" : "") + '>この曲全体（全セクション）</option>' +
        '</select></div>' + altHint +
        '</div>';

      // Bind name input without re-rendering (keeps IME composition intact)
      var nameInp = wrap.querySelector("#se-mypreset-name");
      nameInp.addEventListener("input", function (e) {
        presetNameDraft = e.target.value;
      });

      // 2-bar mode toggle & tabs
      wrap.querySelector("#se-toggle-2bar").addEventListener("click", function () {
        twoBarEnabled = !twoBarEnabled;
        if (twoBarEnabled && !draft2) {
          draft2 = draft.slice();
        }
        if (!twoBarEnabled) activeBar = 1;
        render();
      });
      var tabB1 = wrap.querySelector("#se-tab-b1");
      if (tabB1) tabB1.addEventListener("click", function () { activeBar = 1; render(); });
      var tabB2 = wrap.querySelector("#se-tab-b2");
      if (tabB2) tabB2.addEventListener("click", function () { activeBar = 2; render(); });
      var copyBtn = wrap.querySelector("#se-copy-bar");
      if (copyBtn) copyBtn.addEventListener("click", function () {
        if (activeBar === 1) {
          draft2 = draft.slice();
          toast("1小節目のパターンを2小節目にコピーしました");
        } else {
          draft = draft2.slice();
          toast("2小節目のパターンを1小節目にコピーしました");
        }
        render();
      });

      // Resolution toggles (per active bar)
      wrap.querySelector("#se-res-8").addEventListener("click", function () {
        var arr = getActiveDraft();
        if (arr.length === 16) {
          setActiveDraft([arr[0], arr[2], arr[4], arr[6], arr[8], arr[10], arr[12], arr[14]]);
          render();
        }
      });
      wrap.querySelector("#se-res-16").addEventListener("click", function () {
        var arr = getActiveDraft();
        if (arr.length === 8) {
          var next = [];
          arr.forEach(function (v) { next.push(v); next.push("."); });
          setActiveDraft(next);
          render();
        }
      });

      // Brushes & cells
      wrap.querySelectorAll("[data-brush]").forEach(function (btn) {
        btn.addEventListener("click", function () { brush = btn.getAttribute("data-brush"); render(); });
      });
      wrap.querySelectorAll("[data-se-i]").forEach(function (cell) {
        cell.addEventListener("click", function () {
          var i = parseInt(cell.getAttribute("data-se-i"), 10);
          getActiveDraft()[i] = brush;
          render();
        });
      });

      // Preset load
      wrap.querySelectorAll("[data-pre-id]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = btn.getAttribute("data-pre-id");
          var p = u.getPresetById(id, allPresets);
          draft = p.pattern.slice();
          if (Array.isArray(p.pattern2) && (p.pattern2.length === 8 || p.pattern2.length === 16)) {
            draft2 = p.pattern2.slice();
            twoBarEnabled = true;
            useAltApply = true;
          } else {
            twoBarEnabled = false;
          }
          activeBar = 1;
          if (p.isCustom) {
            editingPresetId = p.id;
            presetNameDraft = p.name;
          } else {
            if (editingPresetId) presetNameDraft = "";
            editingPresetId = null;
          }
          toast("「" + p.name + "」を読み込みました");
          render();
        });
      });

      // Preset delete
      wrap.querySelectorAll("[data-pre-del]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = btn.getAttribute("data-pre-del");
          var target = findCustomPresetById(id);
          if (!target) return;
          confirmDialog("マイプリセット削除", "「" + target.name + "」を削除しますか？", "削除", "btn-danger").then(function (ok) {
            if (!ok) return;
            store.deleteCustomPreset(id);
            if (editingPresetId === id) {
              editingPresetId = null;
              presetNameDraft = "";
            }
            savedToast("マイプリセットを削除しました");
            render();
          });
        });
      });

      // Detach editing preset
      var clearEditBtn = wrap.querySelector("#se-clear-editing");
      if (clearEditBtn) {
        clearEditBtn.addEventListener("click", function () {
          editingPresetId = null;
          presetNameDraft = "";
          render();
        });
      }

      // Overwrite existing My Preset
      var overwriteBtn = wrap.querySelector("#se-overwrite-preset");
      if (overwriteBtn) {
        overwriteBtn.addEventListener("click", function () {
          var target = findCustomPresetById(editingPresetId);
          if (!target) {
            editingPresetId = null;
            render();
            return;
          }
          var nm = (wrap.querySelector("#se-mypreset-name").value || "").trim();
          if (!nm) {
            toast("プリセット名を入力してください");
            wrap.querySelector("#se-mypreset-name").focus();
            return;
          }
          var msg = (target.name !== nm)
            ? ("「" + target.name + "」を「" + nm + "」に変更して、現在のパターンで上書き保存しますか？")
            : ("「" + target.name + "」を現在のパターンで上書き保存しますか？");
          confirmDialog("マイプリセット上書き保存", msg, "上書き保存", "btn-primary").then(function (ok) {
            if (!ok) return;
            var pat2 = twoBarEnabled ? draft2 : null;
            var res2 = twoBarEnabled ? draft2.length : null;
            var updated = store.updateCustomPreset(target.id, nm, draft.length, draft, pat2, res2);
            if (updated) {
              editingPresetId = updated.id;
              presetNameDraft = updated.name;
              savedToast("「" + updated.name + "」を上書き保存しました");
            }
            render();
          });
        });
      }

      // Save as new My Preset (with duplicate name overwrite confirm)
      wrap.querySelector("#se-save-preset").addEventListener("click", function () {
        var nm = (wrap.querySelector("#se-mypreset-name").value || "").trim();
        if (!nm) {
          toast("プリセット名を入力してください");
          wrap.querySelector("#se-mypreset-name").focus();
          return;
        }
        var pat2 = twoBarEnabled ? draft2 : null;
        var res2 = twoBarEnabled ? draft2.length : null;
        var dup = findCustomPresetByName(nm);
        if (dup) {
          confirmDialog(
            "同名プリセットの上書き確認",
            "同じ名前のマイプリセット「" + dup.name + "」がすでにあります。\n現在のパターンで上書き保存しますか？",
            "上書き保存",
            "btn-primary"
          ).then(function (ok) {
            if (!ok) return;
            var updated = store.updateCustomPreset(dup.id, nm, draft.length, draft, pat2, res2);
            if (updated) {
              editingPresetId = updated.id;
              presetNameDraft = updated.name;
              savedToast("「" + updated.name + "」を上書き保存しました");
            }
            render();
          });
          return;
        }
        var created = store.addCustomPreset(nm, draft.length, draft, pat2, res2);
        editingPresetId = created.id;
        presetNameDraft = created.name;
        savedToast("「" + created.name + "」を保存しました");
        render();
      });

      // Reset active bar to 8beat
      wrap.querySelector("#se-reset-bar").addEventListener("click", function () {
        setActiveDraft(["D",".","D","U",".","U","D","U"]);
        render();
      });

      // Range & alt checkbox
      wrap.querySelector("#se-range").addEventListener("change", function (e) {
        range = e.target.value;
        render();
      });
      var altChkEl = wrap.querySelector("#se-alt2");
      if (altChkEl) {
        altChkEl.addEventListener("change", function (e) {
          useAltApply = e.target.checked;
        });
      }
    }

    render();

    openModal("ストローク編集", wrap, [
      { label: "キャンセル", cls: "btn-ghost btn-sm", onClick: requestCloseModal },
      {
        label: "適用する",
        cls: "btn-primary btn-sm",
        onClick: function () {
          store.pushUndo(song);
          var altChk = wrap.querySelector("#se-alt2");
          var doAlt = !!(twoBarEnabled && draft2 && altChk && altChk.checked);
          var activePat = getActiveDraft();

          if (range === "one") {
            if (doAlt && mIdx + 1 < sec.measures.length) {
              meas.stroke = draft.slice();
              sec.measures[mIdx + 1].stroke = draft2.slice();
            } else {
              meas.stroke = activePat.slice();
            }
          } else if (range === "sec_odd") {
            sec.measures.forEach(function (mm, i) { if (i % 2 === 0) mm.stroke = activePat.slice(); });
          } else if (range === "sec_even") {
            sec.measures.forEach(function (mm, i) { if (i % 2 === 1) mm.stroke = activePat.slice(); });
          } else if (range === "sec_all") {
            sec.measures.forEach(function (mm, i) {
              mm.stroke = (doAlt && i % 2 === 1) ? draft2.slice() : draft.slice();
            });
            sec.strokePresetCustom = true;
            delete sec.strokePresetId;
          } else if (range === "song_all") {
            song.sections.forEach(function (ss) {
              ss.measures.forEach(function (mm, i) {
                mm.stroke = (doAlt && i % 2 === 1) ? draft2.slice() : draft.slice();
              });
              ss.strokePresetCustom = true;
              delete ss.strokePresetId;
            });
          }
          store.upsertSong(song);
          closeModal();
          toast("ストロークを適用しました");
          if (onSaved) onSaved();
        }
      }
    ], "modal-md", null, function () {
      return twoBarEnabled || JSON.stringify(draft) !== initialDraft;
    });
  }

  // =====================================================================
  // 4. 2-PANE LYRIC EDITOR MODAL (ALL sections equal — no intro lock!)
  // =====================================================================
  function openLyricEditor(song, focusSecIdx, focusMIdx, onSaved, opts) {
    opts = opts || {};
    var draftMode = u.normalizeLyricMode(song.lyricMode);

    // Flatten measures into editable list
    var items = [];
    song.sections.forEach(function (sec, sIdx) {
      sec.measures.forEach(function (m, mIdx) {
        items.push({
          key: sIdx + "_" + mIdx,
          secIdx: sIdx,
          mIdx: mIdx,
          secName: sec.name,
          measure: m,
          raw: u.slotsToEditableText(m.lyrics, draftMode, m.chords)
        });
      });
    });

    var activeIdx = 0;
    var activeSlot = 0;
    if (typeof focusSecIdx === "number" && typeof focusMIdx === "number") {
      for (var fi = 0; fi < items.length; fi++) {
        if (items[fi].secIdx === focusSecIdx && items[fi].mIdx === focusMIdx) { activeIdx = fi; break; }
      }
    }

    var modeBtnsHtml = u.LYRIC_MODES.map(function (lm) {
      return '<button type="button" class="chip-btn' + (draftMode === lm.id ? " active" : "") + '" data-le-mode="' + lm.id + '">' + u.esc(lm.label) + '</button>';
    }).join("");

    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="lyric-editor-toolbar">' +
      '<div class="lyric-mode-switch">' +
      '<span style="font-size:11.5px;font-weight:700;color:var(--text-muted);">歌詞モード:</span>' +
      modeBtnsHtml +
      '</div>' +
      '<button type="button" class="btn btn-danger-outline btn-xs" id="le-clear-all">歌詞をすべてクリア</button>' +
      '</div>' +
      '<div class="lyric-mode-hint" id="le-rule-hint">' + getLyricRuleHintHtml(draftMode) + '</div>' +
      '<div class="lyric-editor-layout">' +
      '<div class="lyric-left-pane" id="le-left"></div>' +
      '<div class="lyric-right-pane" id="le-right"></div>' +
      '</div>';

    var leftPane = wrap.querySelector("#le-left");
    var rightPane = wrap.querySelector("#le-right");
    var hintEl = wrap.querySelector("#le-rule-hint");

    function snapshotLyrics() {
      return JSON.stringify([draftMode, items.map(function (it) { return it.raw; })]);
    }
    var initialLyrics = snapshotLyrics();

    function updateModeToolbarUI() {
      wrap.querySelectorAll("[data-le-mode]").forEach(function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-le-mode") === draftMode);
      });
      if (hintEl) hintEl.innerHTML = getLyricRuleHintHtml(draftMode);
    }

    function applyModeSwitch(nextMode) {
      var hasOverflow = false;
      items.forEach(function (it) {
        var curParsed = u.tokenizeLyrics(it.raw, draftMode);
        if (curParsed.overflow) hasOverflow = true;
        it.raw = u.slotsToEditableText(curParsed.slots, nextMode, it.measure.chords);
      });
      draftMode = nextMode;
      updateModeToolbarUI();
      buildBothPanes();
      highlightActive(false);
      toast("「" + u.lyricModeLabel(draftMode) + "」に切り替えました" + (hasOverflow ? "（超過中の小節があります）" : ""));
    }

    wrap.querySelectorAll("[data-le-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextMode = u.normalizeLyricMode(btn.getAttribute("data-le-mode"));
        if (nextMode === draftMode) return;
        if (nextMode === "single" && draftMode !== "single") {
          var changed = countSplitChangesToSingle(items, draftMode);
          if (changed > 0) {
            confirmDialog(
              "歌詞モード変更の確認",
              "複数文字・英語のマスがある小節（" + changed + "小節）は、1拍1文字モードで保存すると1文字ずつ再分割されます。\n切り替えてもよろしいですか？",
              "切り替える",
              "btn-primary"
            ).then(function (ok) {
              if (!ok) return;
              applyModeSwitch("single");
            });
            return;
          }
        }
        applyModeSwitch(nextMode);
      });
    });

    function buildBothPanes() {
      leftPane.innerHTML = "";
      rightPane.innerHTML = "";
      var lastSecL = -1;
      var lastSecR = -1;
      var placeholder = getLyricPlaceholder(draftMode);

      items.forEach(function (it, idx) {
        if (it.secIdx !== lastSecL) {
          var hL = document.createElement("div");
          hL.className = "lyric-sec-heading";
          hL.textContent = it.secName;
          leftPane.appendChild(hL);
          lastSecL = it.secIdx;
        }
        if (it.secIdx !== lastSecR) {
          var hR = document.createElement("div");
          hR.className = "lyric-sec-heading";
          hR.textContent = it.secName;
          rightPane.appendChild(hR);
          lastSecR = it.secIdx;
        }

        // Left input card
        var lCard = document.createElement("div");
        lCard.className = "lyric-row-input";
        lCard.id = "lri_" + idx;
        var chordLbl = it.measure.chords.map(u.displayChordName).join(" / ");
        lCard.innerHTML =
          '<div class="lri-head"><span class="lri-chord">' + (it.mIdx + 1) + '. ' + u.esc(chordLbl) + '</span>' +
          '<span style="color:var(--text-light);">' + (it.measure.chords.length === 2 ? "分割(/)可" : "") + '</span></div>' +
          '<input type="text" class="lri-input" data-idx="' + idx + '" value="' + u.esc(it.raw) + '" placeholder="' + u.esc(placeholder) + '">' +
          '<div class="lri-warn" id="lrw_' + idx + '" hidden></div>';
        leftPane.appendChild(lCard);

        // Right preview card
        var rCard = document.createElement("div");
        rCard.className = "lyric-preview-card";
        rCard.id = "lpc_" + idx;
        rightPane.appendChild(rCard);

        var inp = lCard.querySelector("input");
        inp.addEventListener("input", function () {
          it.raw = inp.value;
          var parsed = u.tokenizeLyrics(it.raw, draftMode);
          var pos = inp.selectionStart || 0;
          activeIdx = idx;
          activeSlot = parsed.rawToCell[Math.min(pos, it.raw.length)] || 0;
          refreshItemPreview(idx, true);
          highlightActive();
        });
        inp.addEventListener("focus", function () {
          var parsed = u.tokenizeLyrics(it.raw, draftMode);
          var pos = inp.selectionStart || 0;
          activeIdx = idx;
          activeSlot = parsed.rawToCell[Math.min(pos, it.raw.length)] || 0;
          refreshItemPreview(idx, false);
          highlightActive(true);
        });
        inp.addEventListener("keyup", function () {
          var parsed = u.tokenizeLyrics(it.raw, draftMode);
          var pos = inp.selectionStart || 0;
          activeSlot = parsed.rawToCell[Math.min(pos, it.raw.length)] || 0;
          highlightActive(true);
        });
        inp.addEventListener("click", function () {
          var parsed = u.tokenizeLyrics(it.raw, draftMode);
          var pos = inp.selectionStart || 0;
          activeSlot = parsed.rawToCell[Math.min(pos, it.raw.length)] || 0;
          highlightActive(true);
        });

        refreshItemPreview(idx, false);
      });
    }

    function refreshItemPreview(idx, scrollRight) {
      var it = items[idx];
      var parsed = u.tokenizeLyrics(it.raw, draftMode);
      var lCard = wrap.querySelector("#lri_" + idx);
      var rCard = wrap.querySelector("#lpc_" + idx);
      var warnEl = wrap.querySelector("#lrw_" + idx);
      if (!rCard || !lCard) return;

      lCard.classList.toggle("overflow", parsed.overflow);
      rCard.classList.toggle("overflow", parsed.overflow);

      if (parsed.overflow) {
        var msg = parsed.firstHalfOverflow ? "前半4マス超過" : "8マス超過";
        warnEl.hidden = false;
        warnEl.innerHTML = '<span>⚠ ' + msg + '</span>' +
          ((parsed.overflowText && idx + 1 < items.length)
            ? '<button type="button" class="btn btn-danger btn-xs" data-send-next="' + idx + '">はみ出し分を次の小節へ送る</button>'
            : '');
        var sbtn = warnEl.querySelector("[data-send-next]");
        if (sbtn) {
          sbtn.addEventListener("click", function () {
            var ov = parsed.overflowText;
            var keep = it.raw.slice(0, it.raw.length - ov.length);
            if (draftMode === "single") {
              it.raw = keep;
              items[idx + 1].raw = ov + (items[idx + 1].raw ? items[idx + 1].raw : "");
            } else {
              it.raw = keep.replace(/[ \u3000\t]+$/, "");
              var ovTrim = ov.replace(/^[ \u3000\t]+|[ \u3000\t]+$/g, "");
              var nextRaw = items[idx + 1].raw || "";
              var nextTrim = nextRaw.replace(/^[ \u3000\t]+/, "");
              items[idx + 1].raw = (ovTrim && nextTrim) ? (ovTrim + " " + nextTrim) : (ovTrim || nextRaw);
            }
            var inCur = lCard.querySelector("input");
            var inNxt = wrap.querySelector('#lri_' + (idx + 1) + ' input');
            if (inCur) inCur.value = it.raw;
            if (inNxt) inNxt.value = items[idx + 1].raw;
            refreshItemPreview(idx, false);
            refreshItemPreview(idx + 1, false);
            toast("次の小節へ送りました");
          });
        }
      } else {
        warnEl.hidden = true;
        warnEl.innerHTML = "";
      }

      var chord1 = u.displayChordName(it.measure.chords[0]);
      var chord2 = it.measure.chords.length === 2 ? u.displayChordName(it.measure.chords[1]) : "";
      var stArr = it.measure.stroke || [];

      var cellsHtml = "";
      for (var c = 0; c < 8; c++) {
        var strokeKey = stArr.length === 16 ? stArr[c * 2] : (stArr[c] || ".");
        var sInfo = u.STROKE_MAP[strokeKey] || u.STROKE_MAP["."];
        var txt = parsed.slots[c];
        var isSp = parsed.isSpaceSlot[c];
        var lCls = isSp ? "is-space" : u.lyricLenClass(txt, draftMode);
        var caretHere = (idx === activeIdx && c === activeSlot);
        cellsHtml += '<div class="lpc-cell' + (c === 4 ? " half-start" : "") + (caretHere ? " caret-here" : "") + '" data-p-idx="' + idx + '" data-p-slot="' + c + '">' +
          '<div class="lpc-stroke ' + sInfo.cls + '">' + sInfo.sym + '</div>' +
          '<div class="lpc-lyric ' + lCls + '">' + (isSp ? "␣" : u.esc(txt)) + '</div>' +
          '</div>';
      }

      rCard.innerHTML =
        '<div class="lpc-head"><span style="font-weight:800;">' + (it.mIdx + 1) + '. ' + u.esc(chord1) + (chord2 ? " ｜ " + u.esc(chord2) : "") + '</span>' +
        '<span style="color:var(--text-light);">' + (chord2 ? "後半は5マス目" : "") + '</span></div>' +
        '<div class="lpc-grid mode-' + draftMode + '">' + cellsHtml + '</div>';

      rCard.querySelectorAll("[data-p-slot]").forEach(function (cell) {
        cell.addEventListener("click", function () {
          var ci = parseInt(cell.getAttribute("data-p-idx"), 10);
          var sl = parseInt(cell.getAttribute("data-p-slot"), 10);
          activeIdx = ci;
          activeSlot = sl;
          var inEl = wrap.querySelector('#lri_' + ci + ' input');
          if (inEl) {
            inEl.focus();
            var pObj = u.tokenizeLyrics(items[ci].raw, draftMode);
            var targetPos = pObj.cellToRaw[sl] ? pObj.cellToRaw[sl].start : items[ci].raw.length;
            try { inEl.setSelectionRange(targetPos, targetPos); } catch (e) {}
          }
          highlightActive(true);
        });
      });

      if (scrollRight) {
        try { rCard.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
      }
    }

    function highlightActive(doScroll) {
      wrap.querySelectorAll(".lyric-row-input.active").forEach(function (el) { el.classList.remove("active"); });
      wrap.querySelectorAll(".lyric-preview-card.active").forEach(function (el) { el.classList.remove("active"); });
      wrap.querySelectorAll(".lpc-cell.caret-here").forEach(function (el) { el.classList.remove("caret-here"); });

      var lEl = wrap.querySelector("#lri_" + activeIdx);
      var rEl = wrap.querySelector("#lpc_" + activeIdx);
      if (lEl) lEl.classList.add("active");
      if (rEl) {
        rEl.classList.add("active");
        var cell = rEl.querySelector('[data-p-slot="' + activeSlot + '"]');
        if (cell) cell.classList.add("caret-here");
        if (doScroll) {
          try { rEl.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
        }
      }
    }

    wrap.querySelector("#le-clear-all").addEventListener("click", function () {
      confirmDialog("歌詞をクリア", "この曲の全セクション（全" + items.length + "小節）の歌詞をすべて消去しますか？\n（保存後にUndoで戻せます）", "すべてクリア", "btn-danger").then(function (ok) {
        if (!ok) return;
        items.forEach(function (it) { it.raw = ""; });
        buildBothPanes();
        highlightActive(false);
        toast("すべての入力欄をクリアしました");
      });
    });

    buildBothPanes();
    highlightActive(false);

    openModal("歌詞入力＆ライブプレビュー", wrap, [
      { label: "キャンセル", cls: "btn-ghost btn-sm", onClick: requestCloseModal },
      {
        label: "歌詞を保存",
        cls: "btn-primary btn-sm",
        onClick: function () {
          if (!opts.skipPersist) store.pushUndo(song);
          song.lyricMode = draftMode;
          items.forEach(function (it) {
            var parsed = u.tokenizeLyrics(it.raw, draftMode);
            it.measure.lyrics = parsed.slots.slice();
          });
          if (!opts.skipPersist) store.upsertSong(song);
          closeModal();
          (opts.skipPersist ? toast : savedToast)(opts.skipPersist ? "歌詞を反映しました（最後に曲の保存を押してください）" : "歌詞を保存しました");
          if (onSaved) onSaved();
        }
      }
    ], "modal-xl", opts.onClose || null, function () { return snapshotLyrics() !== initialLyrics; });

    window.setTimeout(function () {
      var targetInput = wrap.querySelector('#lri_' + activeIdx + ' input');
      var targetPrev = wrap.querySelector('#lpc_' + activeIdx);
      if (targetPrev) { try { targetPrev.scrollIntoView({ block: "center" }); } catch (e) {} }
      if (targetInput && window.innerWidth > 720) targetInput.focus();
    }, 60);
  }

  // =====================================================================
  // 5. MEASURE QUICK DETAIL MODAL (ideal for small iPhone screens)
  // =====================================================================
  function openMeasureDetail(song, secIdx, mIdx, onChange, onPlayFromHere) {
    var sec = song.sections[secIdx];
    var meas = sec.measures[mIdx];
    var wrap = document.createElement("div");

    var chordHtml = meas.chords.map(function (c, hi) {
      var def = store.resolveChord(c, song);
      return '<div style="flex:1;min-width:110px;border:1px solid var(--border);border-radius:6px;padding:6px;text-align:center;">' +
        svg.renderChordSVG(c, def, { showFretNums: true, showStringNames: true }) +
        (!u.isSpecialChord(c) ? '<button type="button" class="btn btn-outline btn-xs" style="margin-top:4px;width:100%;" data-md-chord="' + u.esc(c) + '">押さえ方を変更</button>' : '') +
        '<button type="button" class="btn btn-primary btn-xs" style="margin-top:4px;width:100%;" data-md-swap="' + hi + '">コードを変更</button>' +
        '</div>';
    }).join("");

    var st = meas.stroke || [];
    var strokeRow = '<div class="stroke-edit-grid' + (st.length === 16 ? " res-16" : "") + '">' +
      st.map(function (k, i) {
        var inf = u.STROKE_MAP[k] || u.STROKE_MAP["."];
        return '<div class="stroke-edit-cell" data-md-cycle="' + i + '"><span class="se-idx">' + (i + 1) + '</span><span class="se-sym ' + inf.cls + '">' + inf.sym + '</span></div>';
      }).join("") + '</div>';

    wrap.innerHTML =
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' + chordHtml + '</div>' +
      '<div style="font-size:11px;color:var(--text-muted);font-weight:700;margin-top:4px;">ストローク（タップで切替）</div>' +
      strokeRow +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">' +
      '<button type="button" class="btn btn-primary btn-xs" id="md-play-here">▶ この小節から追従</button>' +
      '<button type="button" class="btn btn-outline btn-xs" id="md-open-stroke">ストローク編集を開く</button>' +
      '<button type="button" class="btn btn-outline btn-xs" id="md-open-lyric">歌詞編集を開く</button>' +
      '</div>';

    wrap.querySelectorAll("[data-md-chord]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openChordModal(btn.getAttribute("data-md-chord"), song, function () { if (onChange) onChange(); });
      });
    });
    wrap.querySelectorAll("[data-md-swap]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var hIdx = parseInt(btn.getAttribute("data-md-swap"), 10);
        openQuickChordPicker(song, secIdx, mIdx, hIdx, onChange, onPlayFromHere);
      });
    });
    wrap.querySelectorAll("[data-md-cycle]").forEach(function (cell) {
      cell.addEventListener("click", function () {
        var idx = parseInt(cell.getAttribute("data-md-cycle"), 10);
        store.pushUndo(song);
        var cur = meas.stroke[idx];
        var nxt = u.STROKE_CYCLE[(u.STROKE_CYCLE.indexOf(cur) + 1) % u.STROKE_CYCLE.length];
        meas.stroke[idx] = nxt;
        store.upsertSong(song);
        if (onChange) onChange();
        openMeasureDetail(song, secIdx, mIdx, onChange, onPlayFromHere);
      });
    });
    wrap.querySelector("#md-play-here").addEventListener("click", function () {
      closeModal();
      if (onPlayFromHere) onPlayFromHere(secIdx, mIdx);
    });
    wrap.querySelector("#md-open-stroke").addEventListener("click", function () {
      openStrokeEditor(song, secIdx, mIdx, onChange);
    });
    wrap.querySelector("#md-open-lyric").addEventListener("click", function () {
      openLyricEditor(song, secIdx, mIdx, onChange);
    });

    openModal(sec.name + " " + (mIdx + 1) + "小節目", wrap, [
      { label: "閉じる", cls: "btn-outline btn-sm", onClick: closeModal }
    ], "modal-sm");
  }

  // =====================================================================
  // 6. QUICK CHORD PICKER MODAL (swap one chord and return to practice)
  // =====================================================================
  function openQuickChordPicker(song, secIdx, mIdx, halfIdx, onChange, onPlayFromHere) {
    var sec = song.sections[secIdx];
    var meas = sec && sec.measures[mIdx];
    if (!meas) return;
    var hIdx = (typeof halfIdx === "number" && halfIdx >= 0 && halfIdx < meas.chords.length) ? halfIdx : 0;
    var curChord = meas.chords[hIdx];
    var curIsSpec = u.isSpecialChord(curChord);
    var selectedRoot = null;
    var directDraft = curIsSpec ? "" : curChord;
    var wrap = document.createElement("div");

    var QUALS = [
      { q: "", lbl: "maj" }, { q: "m", lbl: "m" }, { q: "7", lbl: "7" },
      { q: "maj7", lbl: "M7" }, { q: "m7", lbl: "m7" }, { q: "sus4", lbl: "sus4" },
      { q: "add9", lbl: "add9" }, { q: "dim", lbl: "dim" }, { q: "m7b5", lbl: "m7b5" }
    ];

    function collectSongChordsLocal() {
      var seen = {};
      var arr = [];
      (song.sections || []).forEach(function (s) {
        (s.measures || []).forEach(function (m) {
          (m.chords || []).forEach(function (c) {
            if (!u.isSpecialChord(c) && !seen[c]) { seen[c] = true; arr.push(c); }
          });
        });
      });
      return arr;
    }

    function applyChord(token) {
      if (token === curChord) {
        closeModal();
        return;
      }
      store.pushUndo(song);
      meas.chords[hIdx] = token;
      store.upsertSong(song);
      var isMiss = !u.isSpecialChord(token) && !store.resolveChord(token, song);
      closeModal();
      toast(u.displayChordName(token) + " に変更しました" + (isMiss ? "（未登録コード）" : ""));
      if (onChange) onChange();
    }

    function applyDirect() {
      var inp = wrap.querySelector("#qcp-direct");
      var trimmed = inp ? inp.value.trim() : "";
      if (!trimmed) {
        toast("コード名を入力してください（空白にする場合は「空白」ボタン）");
        return;
      }
      if (trimmed === "休" || trimmed.toUpperCase() === "N.C.") {
        applyChord(u.REST);
        return;
      }
      applyChord(u.normalizeChordName(trimmed));
    }

    function render() {
      var playKey = u.getPlayKey(song.key, u.getEffectiveCapo(song, sec));
      var keyPal = u.KEY_PALETTES[playKey || song.key] || u.KEY_PALETTES["G"];
      var usedInSong = collectSongChordsLocal();
      var overrideMap = (song.chordOverrides && typeof song.chordOverrides === "object") ? song.chordOverrides : {};
      var globalMap = (store && typeof store.getCustomChords === "function") ? (store.getCustomChords() || {}) : {};
      var overrideNames = Object.keys(overrideMap).filter(function (nm) {
        return Object.prototype.hasOwnProperty.call(overrideMap, nm) && nm && overrideMap[nm] && !u.isSpecialChord(nm);
      }).sort();
      var globalNames = Object.keys(globalMap).filter(function (nm) {
        return Object.prototype.hasOwnProperty.call(globalMap, nm) && nm && globalMap[nm] && !u.isSpecialChord(nm) && !Object.prototype.hasOwnProperty.call(overrideMap, nm);
      }).sort();
      var registeredChords = overrideNames.concat(globalNames);
      var extraQuick = usedInSong.filter(function (v, idx, arr) {
        return arr.indexOf(v) === idx && keyPal.indexOf(v) === -1 && registeredChords.indexOf(v) === -1;
      }).slice(0, 8);

      var regBtns = registeredChords.map(function (c) {
        var isOvr = Object.prototype.hasOwnProperty.call(overrideMap, c);
        var isCur = (c === curChord);
        var sty = (isOvr && !isCur) ? ' style="border-color:var(--accent);background:var(--accent-soft);color:var(--accent);"' : '';
        var badge = isOvr ? '<span style="font-size:9.5px;opacity:0.85;margin-left:2px;">曲</span>' : '';
        return '<button type="button" class="pad-btn' + (isCur ? " active" : "") + '"' + sty + ' data-qcp-put="' + u.esc(c) + '">' + u.esc(c) + badge + '</button>';
      }).join("");

      wrap.innerHTML =
        '<div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border);flex-wrap:wrap;">' +
        '<span style="font-size:12px;color:var(--text-muted);">現在: <strong style="color:var(--text);">' + u.esc(u.displayChordName(curChord)) + '</strong></span>' +
        '<input type="text" id="qcp-direct" class="input" style="flex:1;min-width:120px;padding:4px 8px;font-size:13px;" value="' + u.esc(directDraft) + '" placeholder="例: B7/D#, Am9, G">' +
        '<button type="button" class="btn btn-primary btn-xs" id="qcp-direct-apply">変更</button>' +
        '</div>' +

        '<div class="cp-group">' +
        '<span class="cp-group-label">' + (playKey ? 'Play ' + u.esc(playKey) : '基本コード') + '</span>' +
        '<div class="cp-pad-wrap">' +
        keyPal.map(function (c) {
          return '<button type="button" class="pad-btn' + (c === curChord ? " active" : "") + '" data-qcp-put="' + u.esc(c) + '">' + u.esc(c) + '</button>';
        }).join("") +
        '</div>' +
        '</div>' +

        (registeredChords.length ? (
          '<div class="cp-group">' +
          '<span class="cp-group-label">登録済み</span>' +
          '<div class="cp-pad-wrap">' + regBtns + '</div>' +
          '</div>'
        ) : "") +

        (extraQuick.length ? (
          '<div class="cp-group">' +
          '<span class="cp-group-label">使用中</span>' +
          '<div class="cp-pad-wrap">' +
          extraQuick.map(function (c) {
            return '<button type="button" class="pad-btn' + (c === curChord ? " active" : "") + '" data-qcp-put="' + u.esc(c) + '">' + u.esc(c) + '</button>';
          }).join("") +
          '</div>' +
          '</div>'
        ) : "") +

        '<div class="cp-group">' +
        '<span class="cp-group-label">ルート</span>' +
        '<div class="cp-pad-wrap">' +
        u.NOTES.map(function (n) {
          return '<button type="button" class="pad-btn' + (selectedRoot === n ? " active" : "") + '" data-qcp-root="' + n + '">' + n + '</button>';
        }).join("") +
        '</div>' +
        '</div>' +

        (selectedRoot ? (
          '<div class="cp-group">' +
          '<span class="cp-group-label">' + u.esc(selectedRoot) + ' の種類</span>' +
          '<div class="cp-pad-wrap">' +
          QUALS.map(function (q) {
            var ch = selectedRoot + q.q;
            return '<button type="button" class="pad-btn' + (ch === curChord ? " active" : "") + '" data-qcp-put="' + u.esc(ch) + '">' + u.esc(ch) + '</button>';
          }).join("") +
          '</div>' +
          '</div>'
        ) : "") +

        '<div class="cp-group cp-group-sep">' +
        '<span class="cp-group-label">特殊</span>' +
        '<div class="cp-pad-wrap">' +
        '<button type="button" class="pad-btn special' + (curChord === u.REST ? " active" : "") + '" data-qcp-put="' + u.REST + '">休 (N.C.)</button>' +
        '<button type="button" class="pad-btn special' + (curChord === u.EMPTY ? " active" : "") + '" data-qcp-put="' + u.EMPTY + '">空白</button>' +
        '<button type="button" class="pad-btn special' + (curChord === u.CONT ? " active" : "") + '" data-qcp-put="' + u.CONT + '">継続 (―)</button>' +
        '</div>' +
        '</div>';

      var dirInp = wrap.querySelector("#qcp-direct");
      dirInp.addEventListener("input", function (e) { directDraft = e.target.value; });
      dirInp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); applyDirect(); }
      });
      wrap.querySelector("#qcp-direct-apply").addEventListener("click", applyDirect);
      wrap.querySelectorAll("[data-qcp-put]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          applyChord(btn.getAttribute("data-qcp-put"));
        });
      });
      wrap.querySelectorAll("[data-qcp-root]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var r = btn.getAttribute("data-qcp-root");
          selectedRoot = (selectedRoot === r) ? null : r;
          render();
        });
      });
    }

    render();

    var footer = [];
    if (!curIsSpec) {
      footer.push({
        label: "押さえ方",
        cls: "btn-outline btn-sm",
        onClick: function () {
          openChordModal(curChord, song, function () { if (onChange) onChange(); });
        }
      });
    }
    footer.push({
      label: "小節詳細",
      cls: "btn-outline btn-sm",
      onClick: function () {
        openMeasureDetail(song, secIdx, mIdx, onChange, onPlayFromHere);
      }
    });
    footer.push({ label: "キャンセル", cls: "btn-ghost btn-sm", onClick: requestCloseModal });

    var title = (sec.name || ("Sec" + (secIdx + 1))) + " " + (mIdx + 1) + "小節目" +
      (meas.chords.length === 2 ? (hIdx === 0 ? "（前半）" : "（後半）") : "") + "のコード変更";
    openModal(title, wrap, footer, "modal-md");
  }

  window.GC.editor = {
    toast: toast,
    savedToast: savedToast,
    openModal: openModal,
    closeModal: closeModal,
    requestCloseModal: requestCloseModal,
    confirmDialog: confirmDialog,
    openChordModal: openChordModal,
    openChordDictManager: openChordDictManager,
    openSongEditor: openSongEditor,
    openStrokeEditor: openStrokeEditor,
    openLyricEditor: openLyricEditor,
    openMeasureDetail: openMeasureDetail,
    openQuickChordPicker: openQuickChordPicker
  };
})();
