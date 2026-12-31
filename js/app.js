/* =====================================================================
   ギター弾き語り練習帳 - js/app.js
   Main app controller: Home view, Practice sheet view, Display settings,
   JSON import (merge/overwrite) & export, Print header, High-speed tick DOM
   updates without full re-render, Undo/Redo wiring.
   ===================================================================== */
window.GC = window.GC || {};

(function () {
  var u = window.GC.utils;
  var store = window.GC.store;
  var svg = window.GC.svg;
  var ed = window.GC.editor;
  var player = window.GC.player;

  function $(id) { return document.getElementById(id); }

  var activeSong = null;
  var lastHL = {
    measureEl: null,
    halfEl: null,
    strokeEl: null,
    lyricEl: null,
    upcomingEl: null
  };
  var currentSecIdxForLoop = 0;

  // ===== File Download Helper (works on iPhone Safari / PC) =====
  function downloadJSON(obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }

  function safeFilename(str) {
    return (str || "songs").replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
  }

  // ===== Collect Unique Chords in Song =====
  function getSongChords(song) {
    var seen = {};
    var list = [];
    (song.sections || []).forEach(function (sec) {
      (sec.measures || []).forEach(function (m) {
        (m.chords || []).forEach(function (c) {
          if (!u.isSpecialChord(c) && !seen[c]) { seen[c] = true; list.push(c); }
        });
      });
    });
    return list;
  }

  // ===== Memo Auto Save =====
  var memoTimer = null;
  function scheduleMemoSave() {
    window.clearTimeout(memoTimer);
    memoTimer = window.setTimeout(flushMemo, 350);
  }
  // 待機中のメモ保存があれば、すぐに保存する
  function flushMemo() {
    if (memoTimer === null) return;
    window.clearTimeout(memoTimer);
    memoTimer = null;
    if (activeSong) store.upsertSong(activeSong);
  }

  // ===== Save Error Notice =====
  var saveErrorPending = false;
  var saveErrorIsFirst = false;
  // 1回目は確認画面でバックアップを促し、以降は短い通知だけ出す
  function handleSaveError(isFirst) {
    saveErrorIsFirst = saveErrorIsFirst || isFirst;
    if (saveErrorPending) return;
    saveErrorPending = true;
    window.setTimeout(function () {
      var first = saveErrorIsFirst;
      saveErrorPending = false;
      saveErrorIsFirst = false;
      if (!first) {
        ed.toast("⚠ 端末に保存できていません");
        return;
      }
      ed.confirmDialog(
        "保存できませんでした",
        "端末の保存容量が不足しているか、保存が許可されていません。\nこのままアプリを閉じると、今回の変更は失われます。\n全曲をJSONファイルとしてバックアップしますか？",
        "全曲JSON保存",
        "btn-primary"
      ).then(function (ok) {
        if (ok) $("btn-export-all").click();
      });
    }, 0);
  }

  // ===== View Switching =====
  function showHome() {
    flushMemo();
    player.pause();
    activeSong = null;
    $("view-practice").classList.remove("active");
    $("view-home").classList.add("active");
    renderHome();
  }

  function getSongMetronome(song) {
    var m = (song && song.metronome && typeof song.metronome === "object") ? song.metronome : {};
    return {
      enabled: !!m.enabled,
      volume: typeof m.volume === "number" ? m.volume : 0.7,
      subdiv: (m.subdiv === "8" || m.subdiv === "16") ? m.subdiv : "4",
      accent: m.accent !== false,
      countInOnly: !!m.countInOnly,
      loopGapBeats: (typeof m.loopGapBeats === "number" && Number.isFinite(m.loopGapBeats)) ? Math.min(16, Math.max(0, m.loopGapBeats)) : 0
    };
  }

  function syncPlayerSettings(song) {
    var st = store.getSettings();
    var m = getSongMetronome(song || activeSong);
    player.setCountIn(st.countInEnabled !== false);
    player.setMetronome(m.enabled);
    player.setMetronomeVolume(m.volume);
    player.setMetronomeSubdiv(m.subdiv);
    player.setMetronomeAccent(m.accent);
    player.setMetronomeCountInOnly(m.countInOnly);
    player.setLoopGapBeats(m.loopGapBeats);
  }

  function openSong(songId) {
    var s = store.getSongById(songId);
    if (!s) return;
    activeSong = s;
    store.markPracticed(activeSong);
    store.clearHistory();

    $("view-home").classList.remove("active");
    $("view-practice").classList.add("active");

    syncPlayerSettings(activeSong);
    player.setSong(activeSong, false);

    renderPracticeView();
    window.scrollTo(0, 0);
  }

  // ===== HOME VIEW =====
  function renderHome() {
    var st = store.getSettings();
    var bkEl = $("backup-status-text");
    if (st.lastBackupAt) {
      var days = Math.floor((Date.now() - st.lastBackupAt) / 86400000);
      bkEl.textContent = "最終バックアップ: " + u.formatRelativeDays(st.lastBackupAt);
      bkEl.classList.toggle("stale", days >= 14);
    } else {
      bkEl.textContent = "最終バックアップ: 未実施（定期的なJSON保存をおすすめします）";
      bkEl.classList.add("stale");
    }

    var query = ($("home-search").value || "").trim().toLowerCase();
    var sort = $("home-sort").value || "recent";
    var list = store.getSongs().slice();

    if (query) {
      list = list.filter(function (s) {
        return ((s.title || "").toLowerCase().indexOf(query) !== -1) ||
               ((s.artist || "").toLowerCase().indexOf(query) !== -1);
      });
    }

    list.sort(function (a, b) {
      if (sort === "title") return (a.title || "").localeCompare(b.title || "", "ja");
      if (sort === "updated") return (b.updatedAt || 0) - (a.updatedAt || 0);
      return (b.lastPracticedAt || b.updatedAt || 0) - (a.lastPracticedAt || a.updatedAt || 0);
    });

    var container = $("song-list");
    var emptyEl = $("song-empty-state");
    container.innerHTML = "";

    if (list.length === 0) {
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;

    list.forEach(function (s) {
      var secCount = (s.sections || []).length;
      var mCount = 0;
      (s.sections || []).forEach(function (sec) { mCount += (sec.measures || []).length; });
      var usedChords = getSongChords(s);
      var missingCount = usedChords.filter(function (c) { return !store.resolveChord(c, s); }).length;
      var lMode = u.normalizeLyricMode(s.lyricMode);
      var firstCapo = u.getEffectiveCapo(s, s.sections && s.sections[0]);
      var keyBadgeText = u.formatKeyLabel(s.key, firstCapo);

      var card = document.createElement("article");
      card.className = "song-card";
      card.innerHTML =
        '<div class="song-card-top">' +
          '<div style="min-width:0;">' +
            '<h3 class="song-card-title">' + u.esc(s.title || "無題") + '</h3>' +
            '<div class="song-card-artist">' + u.esc(s.artist || "") + '</div>' +
          '</div>' +
          '<span class="badge badge-accent">' + u.esc(keyBadgeText) + '</span>' +
        '</div>' +
        '<div class="song-card-badges">' +
          '<span class="badge">BPM ' + (s.bpm || 100) + '</span>' +
          '<span class="badge">' + secCount + 'セクション / ' + mCount + '小節</span>' +
          (lMode !== "single" ? '<span class="badge">' + u.esc(lMode === "english" ? "英語歌詞" : "複数文字") + '</span>' : '') +
          (missingCount > 0 ? '<span class="badge badge-danger">未登録 ' + missingCount + '</span>' : '') +
        '</div>' +
        '<div class="song-card-meta">更新: ' + u.formatRelativeDays(s.updatedAt) + '</div>' +
        '<div class="song-card-actions">' +
          '<button type="button" class="btn btn-primary btn-xs" data-act="open">練習する</button>' +
          '<button type="button" class="btn btn-outline btn-xs" data-act="edit">編集</button>' +
          '<button type="button" class="btn btn-outline btn-xs" data-act="dup">複製</button>' +
          '<button type="button" class="btn btn-ghost btn-xs" data-act="exp">JSON</button>' +
          '<button type="button" class="btn btn-ghost btn-xs" style="color:var(--danger);margin-left:auto;" data-act="del">削除</button>' +
        '</div>';

      card.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-act]");
        if (!btn) { openSong(s.id); return; }
        e.stopPropagation();
        var act = btn.getAttribute("data-act");
        if (act === "open") {
          openSong(s.id);
        } else if (act === "edit") {
          ed.openSongEditor(s, false, function () { renderHome(); });
        } else if (act === "dup") {
          store.duplicateSong(s.id);
          ed.savedToast("複製しました");
          renderHome();
        } else if (act === "exp") {
          var data = store.exportSongJSON(s.id);
          downloadJSON(data, "guitar_" + safeFilename(s.title) + ".json");
          ed.toast("1曲JSONを保存しました");
        } else if (act === "del") {
          ed.confirmDialog("曲を削除", "「" + s.title + "」を削除しますか？\nこの操作は取り消せません。", "削除", "btn-danger").then(function (ok) {
            if (!ok) return;
            store.deleteSong(s.id);
            ed.savedToast("削除しました");
            renderHome();
          });
        }
      });

      container.appendChild(card);
    });
  }

  // ===== PRACTICE VIEW =====
  function updateUndoRedoButtons() {
    $("btn-undo").disabled = !store.canUndo();
    $("btn-redo").disabled = !store.canRedo();
  }

  // 印刷用ヘッダー（アーティスト・キー・カポ・BPM）
  function updatePrintMeta() {
    var firstSecCapo = u.getEffectiveCapo(activeSong, activeSong.sections && activeSong.sections[0]);
    $("print-meta").textContent = (activeSong.artist ? activeSong.artist + " ／ " : "") + u.formatKeyLabel(activeSong.key, firstSecCapo) + " ／ BPM: " + (activeSong.bpm || 100);
  }

  function renderPracticeView() {
    if (!activeSong) return;
    var st = store.getSettings();

    $("practice-title").textContent = activeSong.title || "無題";
    $("practice-artist").textContent = activeSong.artist || "";
    var firstSecCapo = u.getEffectiveCapo(activeSong, activeSong.sections && activeSong.sections[0]);
    var keyBadgeLabel = u.formatKeyLabel(activeSong.key, firstSecCapo);
    $("practice-key-badge").textContent = keyBadgeLabel;
    $("practice-bpm-badge").textContent = "BPM " + (activeSong.bpm || 100);
    $("print-title").textContent = activeSong.title || "無題";
    updatePrintMeta();
    $("song-memo-input").value = activeSong.memo || "";

    $("section-toc-wrap").style.display = st.showSectionNav === false ? "none" : "flex";
    $("btn-countin-toggle").classList.toggle("active", st.countInEnabled !== false);
    var met = getSongMetronome(activeSong);
    var metBtn = $("btn-metronome-toggle");
    if (metBtn) {
      metBtn.classList.toggle("active", met.enabled);
      metBtn.title = met.countInOnly
        ? "メトロノーム音のON/OFF（現在：カウントインのみ）"
        : "メトロノーム音のON/OFF";
    }
    updateUndoRedoButtons();

    // Render Section TOC
    var toc = $("section-toc");
    toc.innerHTML = "";
    var pState = player.getState();
    var loopSec = pState ? pState.loopSecIdx : null;

    (activeSong.sections || []).forEach(function (sec, sIdx) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "toc-chip" + (loopSec === sIdx ? " looping" : "");
      var effCapoToc = u.getEffectiveCapo(activeSong, sec);
      chip.textContent = (loopSec === sIdx ? "🔁 " : "") + (sec.name || ("Sec" + (sIdx + 1))) + (effCapoToc ? " [C" + effCapoToc + "]" : "");
      chip.addEventListener("click", function () {
        var el = $("sec_blk_" + sIdx);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        player.jumpTo(sIdx, 0);
      });
      toc.appendChild(chip);
    });

    // Render Used Chords Panel
    renderUsedChordsPanel();

    // Render Sheet (sections -> 4-measure phrase blocks)
    var container = $("sheet-container");
    container.innerHTML = "";
    var allSecs = activeSong.sections || [];

    // Precompute list of all phrase blocks to populate NEXT-row preview bar
    var allBlocks = [];
    allSecs.forEach(function (sec, sIdx) {
      var ms = sec.measures || [];
      for (var start = 0; start < ms.length; start += 4) {
        allBlocks.push({
          id: "blk_" + sIdx + "_" + Math.floor(start / 4),
          secIdx: sIdx,
          secName: sec.name,
          capo: u.getEffectiveCapo(activeSong, sec),
          startM: start,
          firstChord: (ms[start] && ms[start].chords && ms[start].chords[0]) || u.EMPTY
        });
      }
    });
    var globalBlockIdx = 0;

    allSecs.forEach(function (sec, sIdx) {
      var secEl = document.createElement("section");
      secEl.className = "section-block";
      secEl.id = "sec_blk_" + sIdx;

      var effCapo = u.getEffectiveCapo(activeSong, sec);
      var capoLabel = (effCapo > 0)
        ? "Capo " + effCapo + (activeSong.key ? " (Play " + u.getPlayKey(activeSong.key, effCapo) + ")" : "")
        : "Capoなし";
      var bpmBadge = sec.bpm ? '<span class="badge badge-warn" data-sec-bpm-badge="' + sIdx + '">BPM ' + sec.bpm + '</span>' : '';
      var isLooping = (loopSec === sIdx);

      var secHead = document.createElement("div");
      secHead.className = "section-header";
      secHead.innerHTML =
        '<div class="section-title-group">' +
          '<h3 class="section-name">' + u.esc(sec.name || ("セクション" + (sIdx + 1))) + '</h3>' +
          '<span class="badge badge-accent">' + capoLabel + '</span>' +
          bpmBadge +
        '</div>' +
        '<div class="section-actions">' +
          '<button type="button" class="chip-btn sec-loop-btn' + (isLooping ? " active" : "") + '" data-sec-loop="' + sIdx + '">' + (isLooping ? "🔁 ループ中" : "🔁 ループ") + '</button>' +
          '<button type="button" class="btn btn-ghost btn-xs" data-sec-stroke="' + sIdx + '">ストローク</button>' +
          '<button type="button" class="btn btn-ghost btn-xs" data-sec-lyric="' + sIdx + '">歌詞</button>' +
        '</div>';
      secEl.appendChild(secHead);

      var ms = sec.measures || [];
      for (var start = 0; start < ms.length; start += 4) {
        var blkInfo = allBlocks[globalBlockIdx];
        var nextBlk = allBlocks[globalBlockIdx + 1] || null;
        globalBlockIdx++;

        var blkEl = document.createElement("div");
        blkEl.className = "phrase-block";
        blkEl.id = blkInfo.id;

        var gridEl = document.createElement("div");
        gridEl.className = "phrase-grid";

        var chunk = ms.slice(start, start + 4);
        chunk.forEach(function (meas, off) {
          var mIdx = start + off;
          gridEl.appendChild(buildMeasureCard(activeSong, sIdx, mIdx, meas, st));
        });
        blkEl.appendChild(gridEl);

        // Next-row preview bar (integrated below the 4 measures — NO 5th column!)
        if (nextBlk) {
          var nBar = document.createElement("div");
          nBar.className = "phrase-next-bar";
          var capoNote = (nextBlk.capo !== effCapo)
            ? ' <span class="badge badge-warn">' + (nextBlk.capo > 0 ? "Capo " + nextBlk.capo : "Capoなし") + '</span>'
            : '';
          var secNote = (nextBlk.secIdx !== sIdx) ? u.esc(nextBlk.secName) + "：" : "";
          nBar.innerHTML =
            '<span class="next-bar-label">NEXT ▸</span>' +
            '<span>' + secNote + '</span>' +
            '<span class="next-bar-chord">' + u.esc(u.displayChordName(nextBlk.firstChord)) + '</span>' +
            capoNote;
          nBar.addEventListener("click", (function (nb) {
            return function () {
              var el = $(nb.id);
              if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
              player.jumpTo(nb.secIdx, nb.startM);
            };
          })(nextBlk));
          blkEl.appendChild(nBar);
        }

        secEl.appendChild(blkEl);
      }

      // Section header action handlers
      secHead.querySelector("[data-sec-loop]").addEventListener("click", function () {
        if (player.getState().loopSecIdx === sIdx) player.setLoopSection(null);
        else player.setLoopSection(sIdx);
        renderPracticeView();
      });
      secHead.querySelector("[data-sec-stroke]").addEventListener("click", function () {
        ed.openStrokeEditor(activeSong, sIdx, 0, function () {
          player.setSong(activeSong, true);
          renderPracticeView();
        });
      });
      secHead.querySelector("[data-sec-lyric]").addEventListener("click", function () {
        ed.openLyricEditor(activeSong, sIdx, 0, function () {
          player.setSong(activeSong, true);
          renderPracticeView();
        });
      });

      container.appendChild(secEl);
    });

    // Clear old highlight refs and re-apply current state
    lastHL = { measureEl: null, halfEl: null, strokeEl: null, lyricEl: null, upcomingEl: null };
    updateHUDAndHighlight(player.getState());
  }

  function buildMeasureCard(song, sIdx, mIdx, meas, st) {
    var isSplit = meas.chords && meas.chords.length === 2;
    var res = (meas.stroke && meas.stroke.length === 16) ? 16 : 8;

    var card = document.createElement("div");
    card.className = "measure-card" + (isSplit ? " is-split" : "");
    card.id = "mc_" + sIdx + "_" + mIdx;

    // Top row
    var top = document.createElement("div");
    top.className = "m-top-row";
    top.innerHTML =
      '<span class="m-num">' + (mIdx + 1) + '</span>' +
      '<span class="m-top-badges">' +
        (isSplit ? '<span class="m-split-badge">2拍×2</span>' : '') +
        (res === 16 ? '<span class="m-split-badge">16b</span>' : '') +
        '<button type="button" class="m-mini-btn" data-m-play title="ここから追従">▶</button>' +
        '<button type="button" class="m-mini-btn" data-m-stroke title="ストローク編集">S</button>' +
        '<button type="button" class="m-mini-btn" data-m-lyric title="歌詞編集">L</button>' +
      '</span>';
    card.appendChild(top);

    // Chords row
    var chordsWrap = document.createElement("div");
    chordsWrap.className = "m-chords" + (isSplit ? " split" : "");
    (meas.chords || [u.EMPTY]).forEach(function (c, hi) {
      var slot = document.createElement("div");
      var isSpec = u.isSpecialChord(c);
      var def = isSpec ? null : store.resolveChord(c, song);
      var missing = !isSpec && !def;
      slot.className = "m-chord-slot" + (missing ? " missing-chord" : "");
      slot.id = "ch_" + sIdx + "_" + mIdx + "_" + hi;
      slot.innerHTML = svg.renderChordSVG(c, def, {
        showFretNums: st.showFretNums !== false,
        showStringNames: !!st.showStringNames
      });
      slot.addEventListener("click", function (e) {
        e.stopPropagation();
        if (missing) {
          ed.openChordModal(c, song, function () {
            renderPracticeView();
          });
        } else {
          ed.openQuickChordPicker(song, sIdx, mIdx, hi, function () {
            player.setSong(activeSong, true);
            renderPracticeView();
          }, function (ps, pm) {
            player.play(ps, pm);
          });
        }
      });
      chordsWrap.appendChild(slot);
    });
    card.appendChild(chordsWrap);

    // Stroke row
    var sWrap = document.createElement("div");
    sWrap.className = "m-stroke-wrap";
    var sGrid = document.createElement("div");
    sGrid.className = "m-stroke-grid" + (res === 16 ? " res-16" : "");
    var stArr = meas.stroke || ["D",".","D","U",".","U","D","U"];
    for (var si = 0; si < res; si++) {
      var key = stArr[si] || ".";
      var info = u.STROKE_MAP[key] || u.STROKE_MAP["."];
      var cell = document.createElement("div");
      var isBeatStart = (res === 16) ? (si > 0 && si % 4 === 0) : (si > 0 && si % 2 === 0);
      cell.className = "stroke-cell " + info.cls + (res === 16 ? " res16-cell" : "") + (isBeatStart ? " beat-group-start" : "");
      cell.id = "st_" + sIdx + "_" + mIdx + "_" + si;
      cell.textContent = info.sym;
      cell.addEventListener("click", (function (slotIdx) {
        return function (e) {
          e.stopPropagation();
          if (window.innerWidth < 700) {
            // Narrow screen: open comfortable detail sheet instead of tiny tap cycling
            ed.openMeasureDetail(song, sIdx, mIdx, function () {
              player.setSong(activeSong, true);
              renderPracticeView();
            }, function (ps, pm) {
              player.play(ps, pm);
            });
            return;
          }
          store.pushUndo(activeSong);
          var cur = meas.stroke[slotIdx];
          var nxt = u.STROKE_CYCLE[(u.STROKE_CYCLE.indexOf(cur) + 1) % u.STROKE_CYCLE.length];
          meas.stroke[slotIdx] = nxt;
          store.upsertSong(activeSong);
          updateUndoRedoButtons();
          var inf2 = u.STROKE_MAP[nxt];
          cell.textContent = inf2.sym;
          cell.className = "stroke-cell " + inf2.cls + (res === 16 ? " res16-cell" : "") + (isBeatStart ? " beat-group-start" : "");
        };
      })(si));
      sGrid.appendChild(cell);
    }
    sWrap.appendChild(sGrid);
    card.appendChild(sWrap);

    // Lyric row (always 8 slots)
    var lMode = u.normalizeLyricMode(song.lyricMode);
    var lGrid = document.createElement("div");
    lGrid.className = "m-lyric-grid mode-" + lMode;
    var lyrArr = meas.lyrics || [];
    for (var li = 0; li < 8; li++) {
      var lTxt = lyrArr[li] || "";
      var lCell = document.createElement("div");
      lCell.className = "lyric-cell" + (li === 4 ? " half-start" : "") + " " + u.lyricLenClass(lTxt, lMode);
      lCell.id = "ly_" + sIdx + "_" + mIdx + "_" + li;
      lCell.textContent = lTxt;
      lCell.addEventListener("click", function (e) {
        e.stopPropagation();
        ed.openLyricEditor(activeSong, sIdx, mIdx, function () {
          player.setSong(activeSong, true);
          renderPracticeView();
        });
      });
      lGrid.appendChild(lCell);
    }
    card.appendChild(lGrid);

    // Mini header buttons
    top.querySelector("[data-m-play]").addEventListener("click", function (e) {
      e.stopPropagation();
      player.play(sIdx, mIdx);
    });
    top.querySelector("[data-m-stroke]").addEventListener("click", function (e) {
      e.stopPropagation();
      ed.openStrokeEditor(activeSong, sIdx, mIdx, function () {
        player.setSong(activeSong, true);
        renderPracticeView();
      });
    });
    top.querySelector("[data-m-lyric]").addEventListener("click", function (e) {
      e.stopPropagation();
      ed.openLyricEditor(activeSong, sIdx, mIdx, function () {
        player.setSong(activeSong, true);
        renderPracticeView();
      });
    });

    return card;
  }

  function renderUsedChordsPanel() {
    var grid = $("used-chords-grid");
    if (!grid || !activeSong) return;
    var chords = getSongChords(activeSong);
    if (!chords.length) {
      grid.innerHTML = '<span style="font-size:12px;color:var(--text-muted);">コードがまだ登録されていません。</span>';
      return;
    }
    grid.innerHTML = "";
    chords.forEach(function (c) {
      var def = store.resolveChord(c, activeSong);
      var item = document.createElement("div");
      item.className = "used-chord-item" + (!def ? " missing" : "");
      var tag = !def ? "未登録" : (def._source === "song" ? "曲別上書" : (def._source === "custom" ? "カスタム" : (def.label || "標準")));
      item.innerHTML = svg.renderChordSVG(c, def, { showFretNums: true }) + '<div class="used-chord-tag">' + u.esc(tag) + '</div>';
      item.addEventListener("click", function () {
        ed.openChordModal(c, activeSong, function () { renderPracticeView(); });
      });
      grid.appendChild(item);
    });
  }

  // ===== HIGH-SPEED TICK UPDATE (class toggles only!) =====
  function updateHUDAndHighlight(st) {
    if (!st || !activeSong) return;
    currentSecIdxForLoop = st.secIdx;

    // Clear previous highlights
    if (lastHL.measureEl) lastHL.measureEl.classList.remove("is-playing");
    if (lastHL.halfEl) lastHL.halfEl.classList.remove("active-half");
    if (lastHL.strokeEl) lastHL.strokeEl.classList.remove("active-slot");
    if (lastHL.lyricEl) lastHL.lyricEl.classList.remove("active-slot");
    if (lastHL.upcomingEl) lastHL.upcomingEl.classList.remove("upcoming-block");

    var mEl = $("mc_" + st.secIdx + "_" + st.mIdx);
    var hEl = $("ch_" + st.secIdx + "_" + st.mIdx + "_" + st.halfIdx);
    var sEl = $("st_" + st.secIdx + "_" + st.mIdx + "_" + st.strokeSlot);
    var lEl = $("ly_" + st.secIdx + "_" + st.mIdx + "_" + st.lyricSlot);

    if (mEl) mEl.classList.add("is-playing");
    if (st.isSplit && hEl) hEl.classList.add("active-half");
    if (sEl) sEl.classList.add("active-slot");
    if (lEl) lEl.classList.add("active-slot");

    lastHL.measureEl = mEl;
    lastHL.halfEl = hEl;
    lastHL.strokeEl = sEl;
    lastHL.lyricEl = lEl;

    // Upcoming block highlight (last 2 beats of a 4-measure block)
    var upEl = null;
    if (st.nearBlockEnd && st.nextBlockId && st.nextBlockId !== st.blockId) {
      var allowNext = (st.loopSecIdx === null) || (st.nextBlockId.indexOf("blk_" + st.loopSecIdx + "_") === 0);
      if (allowNext) {
        upEl = $(st.nextBlockId);
        if (upEl) upEl.classList.add("upcoming-block");
      }
    }
    lastHL.upcomingEl = upEl;

    // Auto-scroll smoothly at block/half transitions during playback
    if (st.shouldScroll && (st.isPlaying || st.isCountingIn)) {
      var target = upEl || $(st.blockId);
      if (target) {
        try { target.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
      }
    }

    // HUD NOW / NEXT
    var curDef = store.resolveChord(st.curChord, activeSong);
    $("hud-now-chord").innerHTML = svg.renderChordSVG(st.curChord, curDef, { mini: true, emptyLabel: " " });
    $("hud-section-label").textContent = st.secName + (st.capo ? " [C" + st.capo + "]" : "");

    var curBeat = Math.floor(st.tick / 4); // 0..3
    var dotsHtml = "";
    for (var b = 0; b < 4; b++) {
      var dCls = b < curBeat ? "passed" : (b === curBeat ? "current" : "");
      dotsHtml += '<span class="beat-dot ' + dCls + '"></span>';
    }
    $("hud-beat-dots").innerHTML = dotsHtml;

    $("hud-countdown").textContent = st.isCountingIn
      ? ("準備 " + st.countInLeft + "…")
      : (st.isPlaying ? ("次まで " + st.beatsUntil + "拍") : "待機中");

    var nextToken = st.nextChord || u.EMPTY;
    var nextDef = st.nextChord ? store.resolveChord(st.nextChord, activeSong) : null;
    $("hud-next-chord").innerHTML = st.nextChord
      ? svg.renderChordSVG(nextToken, nextDef, { mini: true, emptyLabel: "終" })
      : '<div class="chord-special-box is-empty">終了</div>';

    var nextNotes = [];
    if (st.capoChange !== null) nextNotes.push(st.capoChange > 0 ? "Capo " + st.capoChange + "へ" : "Capo外す");
    else if (st.sectionChange) nextNotes.push(st.sectionChange);
    else nextNotes.push(st.nextChord ? u.displayChordName(st.nextChord) : "曲の最後");
    $("hud-next-note").textContent = nextNotes.join(" ");
    $("hud-next2").textContent = st.next2Chord ? ("その次: " + u.displayChordName(st.next2Chord)) : "";

    var curSec = (activeSong.sections && activeSong.sections[st.secIdx]) ? activeSong.sections[st.secIdx] : null;
    var hasSecBpm = !!(curSec && Number(curSec.bpm) >= 30);
    var bpmEl = $("hud-bpm-display");
    bpmEl.textContent = String(st.bpm);
    bpmEl.style.color = hasSecBpm ? "var(--warn)" : "";
    var bpmTargetLabel = hasSecBpm ? "このセクションのBPM上書" : "曲の基本BPM";
    bpmEl.title = bpmTargetLabel + "（±2ボタンで調整）";
    $("btn-bpm-down").title = bpmTargetLabel + "を2下げる";
    $("btn-bpm-up").title = bpmTargetLabel + "を2上げる";
    $("btn-play-toggle").textContent = st.isPlaying ? "⏸" : "▶";
    $("btn-play-toggle").classList.toggle("playing", st.isPlaying);
    $("btn-loop-toggle").classList.toggle("active", st.loopSecIdx !== null);
  }

  // ===== DISPLAY SETTINGS MODAL =====
  function openSettingsModal() {
    var st = store.getSettings();
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="field" style="margin-bottom:10px;"><label>画面レイアウト切替（縦は2×2、横は4×1）</label>' +
        '<select id="set-layout" class="select">' +
          '<option value="auto"' + (st.layoutMode === "auto" ? " selected" : "") + '>自動（端末と向きに合わせる）</option>' +
          '<option value="pc"' + (st.layoutMode === "pc" ? " selected" : "") + '>PC（常に4列・ゆったり）</option>' +
          '<option value="ipad"' + (st.layoutMode === "ipad" ? " selected" : "") + '>iPad（縦2×2 / 横4列）</option>' +
          '<option value="iphone"' + (st.layoutMode === "iphone" ? " selected" : "") + '>iPhone（縦2×2 / 横4列・コンパクト）</option>' +
        '</select></div>' +
      '<div class="field" style="margin-bottom:10px;"><label>拡大・縮小スケール: <strong id="set-scale-val">' + Math.round((st.scale || 1) * 100) + '%</strong></label>' +
        '<input type="range" id="set-scale" min="0.7" max="1.35" step="0.05" value="' + (st.scale || 1) + '"></div>' +
      '<div class="field" style="margin-bottom:10px;"><label>テーマ（今後拡張用）</label>' +
        '<select id="set-theme" class="select">' +
          '<option value="light"' + (st.theme === "light" ? " selected" : "") + '>ライト（白ベース・標準）</option>' +
          '<option value="sepia"' + (st.theme === "sepia" ? " selected" : "") + '>セピア（試作）</option>' +
        '</select></div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">' +
        '<label><input type="checkbox" id="set-wrap16"' + (st.wrap16 ? " checked" : "") + '> 16ビートのストロークを2段（8＋8）に折り返して表示</label>' +
        '<label><input type="checkbox" id="set-fretnums"' + (st.showFretNums !== false ? " checked" : "") + '> コード図の下にフレット番号を表示</label>' +
        '<label><input type="checkbox" id="set-strings"' + (st.showStringNames ? " checked" : "") + '> コード図の右に弦名（e B G D A E）を表示</label>' +
        '<label><input type="checkbox" id="set-toc"' + (st.showSectionNav !== false ? " checked" : "") + '> 練習画面の上部にセクション目次を表示</label>' +
        '<label><input type="checkbox" id="set-countin"' + (st.countInEnabled !== false ? " checked" : "") + '> 再生前に4拍カウントインを表示</label>' +
      '</div>';

    var scaleInput = wrap.querySelector("#set-scale");
    var scaleVal = wrap.querySelector("#set-scale-val");
    scaleInput.addEventListener("input", function () {
      scaleVal.textContent = Math.round(parseFloat(scaleInput.value) * 100) + "%";
      store.updateSettings({ scale: parseFloat(scaleInput.value) });
    });

    ed.openModal("表示設定", wrap, [
      { label: "標準に戻す", cls: "btn-ghost btn-sm", onClick: function () {
        store.updateSettings({ layoutMode: "auto", scale: 1.0, theme: "light", wrap16: false, showFretNums: true, showStringNames: false, showSectionNav: true, countInEnabled: true });
        player.setCountIn(true);
        ed.closeModal();
        if (activeSong) renderPracticeView();
        ed.toast("表示設定をリセットしました");
      }},
      { label: "適用して閉じる", cls: "btn-primary btn-sm", onClick: function () {
        store.updateSettings({
          layoutMode: wrap.querySelector("#set-layout").value,
          scale: parseFloat(wrap.querySelector("#set-scale").value) || 1.0,
          theme: wrap.querySelector("#set-theme").value,
          wrap16: wrap.querySelector("#set-wrap16").checked,
          showFretNums: wrap.querySelector("#set-fretnums").checked,
          showStringNames: wrap.querySelector("#set-strings").checked,
          showSectionNav: wrap.querySelector("#set-toc").checked,
          countInEnabled: wrap.querySelector("#set-countin").checked
        });
        player.setCountIn(wrap.querySelector("#set-countin").checked);
        ed.closeModal();
        if (activeSong) renderPracticeView();
      }}
    ], "modal-sm");
  }

  function openMetronomeModal() {
    if (!activeSong) return;
    var met = getSongMetronome(activeSong);
    var wrap = document.createElement("div");
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.gap = "10px";
    wrap.style.fontSize = "13px";
    wrap.innerHTML =
      '<div style="font-size:11.5px;color:var(--text-muted);">この曲（<strong>' + (activeSong.title || "無題の曲").replace(/</g, "&lt;") + '</strong>）専用のメトロノーム設定です。</div>' +
      '<label><input type="checkbox" id="met-enabled"' + (met.enabled ? " checked" : "") + '> メトロノーム音を鳴らす</label>' +
      '<div class="field"><label>音量: <strong id="met-vol-val">' + Math.round(met.volume * 100) + '%</strong></label>' +
        '<input type="range" id="met-vol" min="0" max="1" step="0.05" value="' + met.volume + '"></div>' +
      '<div class="field"><label>クリックの細かさ（裏拍）</label>' +
        '<select id="met-subdiv" class="select">' +
          '<option value="4"' + (met.subdiv === "4" ? " selected" : "") + '>4分のみ（表拍だけ）</option>' +
          '<option value="8"' + (met.subdiv === "8" ? " selected" : "") + '>8分（裏拍あり）</option>' +
          '<option value="16"' + (met.subdiv === "16" ? " selected" : "") + '>16分（細かいクリック）</option>' +
        '</select></div>' +
      '<label><input type="checkbox" id="met-accent"' + (met.accent ? " checked" : "") + '> 1拍目にアクセント（高め）をつける</label>' +
      '<label><input type="checkbox" id="met-countin-only"' + (met.countInOnly ? " checked" : "") + '> カウントイン中だけ鳴らす（演奏中は無音）</label>' +
      '<div class="field" style="padding-top:8px;border-top:1px solid var(--border);"><label>ループ間の待機（次の周に入る前・0〜16拍）</label>' +
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
          '<input type="number" id="met-loop-gap" class="input" min="0" max="16" step="0.5" value="' + met.loopGapBeats + '" style="width:76px;">' +
          '<span style="font-size:12px;color:var(--text-muted);">拍あける</span>' +
        '</div>' +
        '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px;">' +
          [0, 1, 2, 4, 8].map(function (b) {
            return '<button type="button" class="btn btn-outline btn-xs" data-gap-preset="' + b + '">' + (b === 0 ? "なし" : b + "拍") + '</button>';
          }).join("") +
        '</div>' +
      '</div>';

    var volInput = wrap.querySelector("#met-vol");
    var volVal = wrap.querySelector("#met-vol-val");
    volInput.addEventListener("input", function () {
      var v = parseFloat(volInput.value);
      if (!Number.isFinite(v)) v = 0.7;
      volVal.textContent = Math.round(v * 100) + "%";
      player.setMetronomeVolume(v);
    });

    var gapInput = wrap.querySelector("#met-loop-gap");
    wrap.querySelectorAll("[data-gap-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        gapInput.value = btn.getAttribute("data-gap-preset");
      });
    });

    ed.openModal("メトロノーム設定（この曲）", wrap, [
      { label: "キャンセル", cls: "btn-ghost btn-sm", onClick: function () {
        syncPlayerSettings(activeSong);
        ed.closeModal();
      }},
      { label: "保存して閉じる", cls: "btn-primary btn-sm", onClick: function () {
        var rawVol = parseFloat(wrap.querySelector("#met-vol").value);
        var rawGap = parseFloat(gapInput.value);
        var gapBeats = Number.isFinite(rawGap) ? Math.min(16, Math.max(0, Math.round(rawGap * 2) / 2)) : 0;
        activeSong.metronome = {
          enabled: wrap.querySelector("#met-enabled").checked,
          volume: Number.isFinite(rawVol) ? rawVol : 0.7,
          subdiv: wrap.querySelector("#met-subdiv").value,
          accent: wrap.querySelector("#met-accent").checked,
          countInOnly: wrap.querySelector("#met-countin-only").checked,
          loopGapBeats: gapBeats
        };
        store.upsertSong(activeSong);
        syncPlayerSettings(activeSong);
        ed.closeModal();
        renderPracticeView();
        ed.savedToast("この曲のメトロノーム設定を保存しました");
      }}
    ], "modal-sm", function () {
      syncPlayerSettings(activeSong);
    });
  }

  // ===== IMPORT JSON MODAL (MERGE vs OVERWRITE) =====
  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (e) {
        ed.toast("JSONの解析に失敗しました");
        return;
      }
      var count = Array.isArray(parsed.songs) ? parsed.songs.length : (Array.isArray(parsed) ? parsed.length : (parsed.sections ? 1 : 0));
      var extra = document.createElement("div");
      extra.innerHTML =
        '<div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">' +
          '<label style="display:flex;gap:6px;align-items:flex-start;"><input type="radio" name="imp-mode" value="merge" checked> <span><strong>追加・マージ（おすすめ）</strong><br><small style="color:var(--text-muted);">今の曲は残し、新しい曲を追加・同じIDの曲のみ更新します。</small></span></label>' +
          '<label style="display:flex;gap:6px;align-items:flex-start;"><input type="radio" name="imp-mode" value="overwrite"> <span><strong style="color:var(--danger);">丸ごと上書き</strong><br><small style="color:var(--text-muted);">今の全曲・カスタム辞書・マイプリセットを消して置き換えます。</small></span></label>' +
        '</div>';

      ed.confirmDialog("JSON読み込み", "ファイル内の曲数: " + count + "曲\n読み込み方法を選んでください。", "読み込む", "btn-primary", extra).then(function (ok) {
        if (!ok) return;
        var modeEl = extra.querySelector('input[name="imp-mode"]:checked');
        var mode = modeEl ? modeEl.value : "merge";
        try {
          var res = store.importJSON(parsed, mode);
          ed.savedToast(mode === "overwrite" ? ("上書きしました（" + res.total + "曲）") : ("追加 " + res.added + " / 更新 " + res.updated));
          renderHome();
        } catch (err) {
          ed.toast("読込エラー: " + err.message);
        }
      });
    };
    reader.readAsText(file, "utf-8");
  }

  // ===== INITIALIZATION & EVENT WIRING =====
  function bindEvents() {
    // Player callbacks
    player.setCallbacks({
      onUpdate: updateHUDAndHighlight,
      onStatus: function (info) {
        $("btn-play-toggle").textContent = info.isPlaying ? "⏸" : "▶";
        $("btn-play-toggle").classList.toggle("playing", info.isPlaying);
        $("btn-loop-toggle").classList.toggle("active", info.loopSecIdx !== null);
      },
      onCountIn: function (num) {
        var ov = $("countin-overlay");
        if (num > 0) {
          $("countin-number").textContent = String(num);
          ov.hidden = false;
        } else {
          ov.hidden = true;
        }
      }
    });

    // Home view bindings
    $("btn-new-song").addEventListener("click", function () {
      ed.openSongEditor(null, true, function (song) { openSong(song.id); });
    });
    $("btn-empty-new-song").addEventListener("click", function () {
      ed.openSongEditor(null, true, function (song) { openSong(song.id); });
    });
    $("btn-open-chord-dict").addEventListener("click", function () {
      ed.openChordDictManager(function () { renderHome(); });
    });
    $("btn-home-settings").addEventListener("click", openSettingsModal);
    $("home-search").addEventListener("input", renderHome);
    $("home-sort").addEventListener("change", renderHome);
    $("btn-export-all").addEventListener("click", function () {
      var d = new Date();
      var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
      downloadJSON(store.exportAllJSON(), "guitar_backup_" + stamp + ".json");
      store.markBackupDone();
      ed.toast("全曲バックアップJSONを保存しました");
      renderHome();
    });
    $("btn-import-json").addEventListener("click", function () {
      $("input-import-file").value = "";
      $("input-import-file").click();
    });
    $("input-import-file").addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) handleImportFile(e.target.files[0]);
    });

    // Practice view bindings
    $("btn-back-home").addEventListener("click", showHome);
    $("btn-undo").addEventListener("click", function () {
      if (!activeSong) return;
      var prev = store.undo(activeSong);
      if (prev) {
        activeSong = prev;
        player.setSong(activeSong, true);
        renderPracticeView();
        ed.toast("元に戻しました");
      }
    });
    $("btn-redo").addEventListener("click", function () {
      if (!activeSong) return;
      var nxt = store.redo(activeSong);
      if (nxt) {
        activeSong = nxt;
        player.setSong(activeSong, true);
        renderPracticeView();
        ed.toast("やり直しました");
      }
    });
    $("btn-edit-song").addEventListener("click", function () {
      if (!activeSong) return;
      ed.openSongEditor(activeSong, false, function (updated) {
        activeSong = updated;
        player.setSong(activeSong, true);
        renderPracticeView();
      });
    });
    $("btn-open-stroke").addEventListener("click", function () {
      if (!activeSong) return;
      var pst = player.getState();
      ed.openStrokeEditor(activeSong, pst ? pst.secIdx : 0, pst ? pst.mIdx : 0, function () {
        player.setSong(activeSong, true);
        renderPracticeView();
      });
    });
    $("btn-open-lyrics").addEventListener("click", function () {
      if (!activeSong) return;
      var pst = player.getState();
      ed.openLyricEditor(activeSong, pst ? pst.secIdx : 0, pst ? pst.mIdx : 0, function () {
        player.setSong(activeSong, true);
        renderPracticeView();
      });
    });
    $("btn-export-song").addEventListener("click", function () {
      if (!activeSong) return;
      downloadJSON(store.exportSongJSON(activeSong.id), "guitar_" + safeFilename(activeSong.title) + ".json");
      ed.toast("1曲JSONを保存しました");
    });
    $("btn-print-sheet").addEventListener("click", function () {
      window.print();
    });
    $("btn-practice-settings").addEventListener("click", openSettingsModal);

    // Collapsible panels
    $("btn-toggle-used-chords").addEventListener("click", function () {
      var p = $("used-chords-panel");
      p.hidden = !p.hidden;
      this.classList.toggle("active", !p.hidden);
    });
    $("btn-close-used-chords").addEventListener("click", function () {
      $("used-chords-panel").hidden = true;
      $("btn-toggle-used-chords").classList.remove("active");
    });
    $("btn-toggle-memo").addEventListener("click", function () {
      var p = $("memo-panel");
      p.hidden = !p.hidden;
      this.classList.toggle("active", !p.hidden);
    });
    $("btn-close-memo").addEventListener("click", function () {
      $("memo-panel").hidden = true;
      $("btn-toggle-memo").classList.remove("active");
    });
    $("song-memo-input").addEventListener("input", function (e) {
      if (!activeSong) return;
      activeSong.memo = e.target.value;
      scheduleMemoSave();
    });
    // アプリを閉じる・切り替えるときも、待機中のメモを保存する
    window.addEventListener("pagehide", flushMemo);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushMemo();
    });

    // HUD controls
    $("btn-hud-collapse").addEventListener("click", function () {
      var hud = $("player-hud");
      var collapsed = hud.classList.toggle("collapsed");
      this.textContent = collapsed ? "▲" : "▼";
    });
    $("btn-play-toggle").addEventListener("click", function () { player.togglePlay(); });
    $("btn-stop").addEventListener("click", function () { player.stop(); });
    function adjustBpm(delta) {
      if (!activeSong) return;
      var pst = player.getState();
      var secIdx = pst ? pst.secIdx : currentSecIdxForLoop;
      var sec = (activeSong.sections && activeSong.sections[secIdx]) ? activeSong.sections[secIdx] : null;
      var secBpm = sec ? Number(sec.bpm) : NaN;
      if (sec && secBpm >= 30) {
        sec.bpm = Math.min(260, Math.max(30, Math.round((secBpm + delta) * 100) / 100));
        store.upsertSong(activeSong);
        var secBadge = document.querySelector('[data-sec-bpm-badge="' + secIdx + '"]');
        if (secBadge) secBadge.textContent = "BPM " + sec.bpm;
      } else {
        var baseBpm = Number(activeSong.bpm) || 100;
        activeSong.bpm = Math.min(260, Math.max(30, Math.round((baseBpm + delta) * 100) / 100));
        store.upsertSong(activeSong);
        $("practice-bpm-badge").textContent = "BPM " + activeSong.bpm;
        updatePrintMeta();
      }
      player.refreshBpm();
    }
    $("btn-bpm-down").addEventListener("click", function () { adjustBpm(-2); });
    $("btn-bpm-up").addEventListener("click", function () { adjustBpm(2); });
    document.querySelectorAll(".speed-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll(".speed-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        player.setSpeed(parseFloat(btn.getAttribute("data-speed")) || 1);
      });
    });
    $("btn-countin-toggle").addEventListener("click", function () {
      var cur = store.getSettings().countInEnabled !== false;
      store.updateSettings({ countInEnabled: !cur });
      player.setCountIn(!cur);
      this.classList.toggle("active", !cur);
      ed.toast(!cur ? "カウントインON" : "カウントインOFF");
    });
    var metToggleBtn = $("btn-metronome-toggle");
    if (metToggleBtn) {
      metToggleBtn.addEventListener("click", function () {
        if (!activeSong) return;
        var cur = getSongMetronome(activeSong);
        cur.enabled = !cur.enabled;
        activeSong.metronome = cur;
        store.upsertSong(activeSong);
        syncPlayerSettings(activeSong);
        this.classList.toggle("active", cur.enabled);
        var suffix = (cur.enabled && cur.countInOnly) ? "（カウントインのみ）" : "";
        ed.toast(cur.enabled ? ("メトロノームON" + suffix) : "メトロノームOFF");
      });
    }
    var metSettingsBtn = $("btn-metronome-settings");
    if (metSettingsBtn) {
      metSettingsBtn.addEventListener("click", function () {
        openMetronomeModal();
      });
    }
    $("btn-loop-toggle").addEventListener("click", function () {
      var pst = player.getState();
      if (pst && pst.loopSecIdx !== null) player.setLoopSection(null);
      else player.setLoopSection(currentSecIdxForLoop);
      renderPracticeView();
    });

    // Modal backdrop close
    $("btn-modal-close").addEventListener("click", ed.requestCloseModal);
    $("modal-backdrop").addEventListener("click", function (e) {
      if (e.target === $("modal-backdrop")) ed.requestCloseModal();
    });

    // Keyboard shortcuts (PC)
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!$("confirm-backdrop").hidden) {
          $("btn-confirm-cancel").click();
        } else if (!$("modal-backdrop").hidden) {
          ed.requestCloseModal();
        }
        return;
      }
      if (e.code === "Space" && activeSong && $("modal-backdrop").hidden && $("confirm-backdrop").hidden) {
        var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
        if (tag !== "input" && tag !== "textarea" && tag !== "select") {
          e.preventDefault();
          player.togglePlay();
        }
      }
    });
  }

  function boot() {
    store.setSaveErrorHandler(handleSaveError);
    store.init();
    bindEvents();
    renderHome();
    window.GC.auth.init();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
