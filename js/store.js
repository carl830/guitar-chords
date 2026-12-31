/* =====================================================================
   ギター弾き語り練習帳 - js/store.js
   Safe localStorage wrapper, CRUD, Chord resolution, Stroke My-Presets,
   JSON import (overwrite / merge) & export, Undo/Redo stack.
   ===================================================================== */
window.GC = window.GC || {};

(function () {
  var u = window.GC.utils;

  var KEYS = {
    SONGS: "gcs_songs_v1",
    CUSTOM_CHORDS: "gcs_custom_chords_v1",
    PRESETS: "gcs_stroke_presets_v1",
    SETTINGS: "gcs_ui_settings_v1"
  };

  var DEFAULT_SETTINGS = {
    layoutMode: "auto",   // auto | pc | ipad | iphone
    scale: 1.0,           // 0.7 .. 1.4
    theme: "light",       // light (future: sepia, dark)
    wrap16: false,        // wrap 16-beat stroke into 8+8 rows
    showFretNums: true,
    showStringNames: false,
    showSectionNav: true,
    showUsedChords: false,
    countInEnabled: true,
    lastBackupAt: null
  };

  var songs = [];
  var customChords = {};
  var customPresets = [];
  var settings = u.deepClone(DEFAULT_SETTINGS);

  var undoStack = [];
  var redoStack = [];
  var MAX_UNDO = 40;

  function lsGet(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  // 保存に失敗しているキー（次に保存が成功すると解除される）
  var failedKeys = {};
  var saveErrorHandler = null;

  function lsSet(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
      delete failedKeys[key];
      return true;
    } catch (e) {
      var isFirst = isSaveOk();
      failedKeys[key] = true;
      notifySaveError(isFirst);
      return false;
    }
  }

  function isSaveOk() { return Object.keys(failedKeys).length === 0; }
  function setSaveErrorHandler(fn) { saveErrorHandler = fn; }
  function notifySaveError(isFirst) {
    if (saveErrorHandler) saveErrorHandler(!!isFirst);
  }

  function hasKey(key) {
    try {
      return window.localStorage.getItem(key) !== null;
    } catch (e) {
      return false;
    }
  }

  function init() {
    if (hasKey(KEYS.SONGS)) {
      var loaded = lsGet(KEYS.SONGS, []);
      songs = Array.isArray(loaded) ? loaded : [];
    } else {
      songs = Array.isArray(window.GC_SAMPLE_SONGS) ? u.deepClone(window.GC_SAMPLE_SONGS) : [];
      saveSongs();
    }

    var cc = lsGet(KEYS.CUSTOM_CHORDS, {});
    customChords = (cc && typeof cc === "object") ? cc : {};

    var cp = lsGet(KEYS.PRESETS, []);
    customPresets = Array.isArray(cp) ? cp : [];

    var st = lsGet(KEYS.SETTINGS, null);
    settings = u.deepClone(DEFAULT_SETTINGS);
    if (st && typeof st === "object") {
      Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
        if (st[k] !== undefined) settings[k] = st[k];
      });
    }
    applyVisualSettings();
  }

  function applyVisualSettings() {
    var html = document.documentElement;
    html.setAttribute("data-theme", settings.theme || "light");
    html.setAttribute("data-layout", settings.layoutMode || "auto");
    html.setAttribute("data-wrap16", settings.wrap16 ? "true" : "false");
    html.style.setProperty("--ui-scale", String(settings.scale || 1));
  }

  function saveSongs() { lsSet(KEYS.SONGS, songs); }
  function saveCustomChords() { lsSet(KEYS.CUSTOM_CHORDS, customChords); }
  function saveCustomPresets() { lsSet(KEYS.PRESETS, customPresets); }
  function saveSettings() { lsSet(KEYS.SETTINGS, settings); applyVisualSettings(); }

  // 前回失敗した保存をもう一度試し、すべて保存できていれば true を返す
  function retryFailedSaves() {
    if (failedKeys[KEYS.SONGS]) saveSongs();
    if (failedKeys[KEYS.CUSTOM_CHORDS]) saveCustomChords();
    if (failedKeys[KEYS.PRESETS]) saveCustomPresets();
    if (failedKeys[KEYS.SETTINGS]) saveSettings();
    return isSaveOk();
  }

  function getSongs() { return songs; }

  function getSongById(id) {
    for (var i = 0; i < songs.length; i++) {
      if (songs[i].id === id) return songs[i];
    }
    return null;
  }

  function upsertSong(song) {
    song.updatedAt = Date.now();
    return storeSong(song);
  }

  // 練習日時だけを記録する（曲の内容は変わらないので updatedAt は更新しない）
  function markPracticed(song) {
    song.lastPracticedAt = Date.now();
    return storeSong(song);
  }

  function storeSong(song) {
    if (!song.chordOverrides) song.chordOverrides = {};
    song.lyricMode = u.normalizeLyricMode(song.lyricMode);
    var idx = -1;
    for (var i = 0; i < songs.length; i++) {
      if (songs[i].id === song.id) { idx = i; break; }
    }
    if (idx === -1) {
      songs.unshift(song);
    } else {
      songs[idx] = song;
    }
    saveSongs();
    return song;
  }

  function deleteSong(id) {
    songs = songs.filter(function (s) { return s.id !== id; });
    saveSongs();
  }

  function duplicateSong(id) {
    var orig = getSongById(id);
    if (!orig) return null;
    var copy = u.deepClone(orig);
    copy.id = u.uid("song");
    copy.title = (orig.title || "無題") + "（コピー）";
    copy.updatedAt = Date.now();
    copy.lastPracticedAt = Date.now();
    songs.unshift(copy);
    saveSongs();
    return copy;
  }

  function getCustomChords() { return customChords; }

  function saveCustomChord(name, def, targetSong) {
    var norm = u.normalizeChordName(name);
    if (!norm) return;
    if (targetSong) {
      if (!targetSong.chordOverrides) targetSong.chordOverrides = {};
      targetSong.chordOverrides[norm] = u.deepClone(def);
      upsertSong(targetSong);
    } else {
      customChords[norm] = u.deepClone(def);
      saveCustomChords();
    }
  }

  function deleteCustomChord(name) {
    delete customChords[name];
    saveCustomChords();
  }

  function deleteSongChordOverride(song, name) {
    if (song && song.chordOverrides && song.chordOverrides[name]) {
      delete song.chordOverrides[name];
      upsertSong(song);
    }
  }

  // Resolution priority: song override -> user custom dictionary -> built-in dictionary
  function resolveChord(name, song) {
    if (!name || u.isSpecialChord(name)) return null;
    var norm = u.normalizeChordName(name);
    if (song && song.chordOverrides && song.chordOverrides[norm]) {
      var ov = u.deepClone(song.chordOverrides[norm]);
      ov._source = "song";
      return ov;
    }
    if (customChords[norm]) {
      var cc = u.deepClone(customChords[norm]);
      cc._source = "custom";
      return cc;
    }
    var def = window.GC_DEFAULT_CHORDS && window.GC_DEFAULT_CHORDS[norm];
    if (def) {
      var d = u.deepClone(def);
      d._source = "builtin";
      return d;
    }
    return null;
  }

  function normalizePresetResolution(res, pat) {
    if (Array.isArray(pat) && pat.length === 16) return 16;
    return res === 16 ? 16 : 8;
  }

  function getCustomPresets() { return customPresets; }
  function getStrokePresets() {
    return u.BUILTIN_STROKE_PRESETS.concat(customPresets);
  }
  function addCustomPreset(name, resolution, pattern, pattern2, resolution2) {
    var cleanName = (name || "マイプリセット").trim() || "マイプリセット";
    var p = {
      id: u.uid("pre"),
      name: cleanName,
      category: "マイプリセット",
      resolution: normalizePresetResolution(resolution, pattern),
      pattern: pattern.slice(),
      isCustom: true
    };
    if (Array.isArray(pattern2) && (pattern2.length === 8 || pattern2.length === 16)) {
      p.resolution2 = normalizePresetResolution(resolution2, pattern2);
      p.pattern2 = pattern2.slice();
    }
    customPresets.push(p);
    saveCustomPresets();
    return p;
  }
  function updateCustomPreset(id, name, resolution, pattern, pattern2, resolution2) {
    var idx = -1;
    for (var i = 0; i < customPresets.length; i++) {
      if (customPresets[i].id === id) { idx = i; break; }
    }
    if (idx === -1) return null;
    var cur = customPresets[idx];
    var nextName = (name !== undefined && name !== null) ? String(name).trim() : cur.name;
    cur.name = nextName || cur.name || "マイプリセット";
    cur.category = "マイプリセット";
    cur.resolution = normalizePresetResolution(resolution, pattern);
    cur.pattern = pattern.slice();
    cur.isCustom = true;
    if (Array.isArray(pattern2) && (pattern2.length === 8 || pattern2.length === 16)) {
      cur.resolution2 = normalizePresetResolution(resolution2, pattern2);
      cur.pattern2 = pattern2.slice();
    } else {
      delete cur.pattern2;
      delete cur.resolution2;
    }
    saveCustomPresets();
    return cur;
  }
  function deleteCustomPreset(id) {
    customPresets = customPresets.filter(function (p) { return p.id !== id; });
    saveCustomPresets();
  }

  function getSettings() { return settings; }
  function updateSettings(patch) {
    Object.keys(patch).forEach(function (k) { settings[k] = patch[k]; });
    saveSettings();
  }

  // ===== JSON Export / Import =====
  function exportAllJSON() {
    return {
      app: "guitar-practice-app",
      schemaVersion: 1,
      exportedAt: Date.now(),
      songs: songs,
      customChords: customChords,
      customPresets: customPresets
    };
  }

  function exportSongJSON(songId) {
    var s = getSongById(songId);
    if (!s) return null;
    return {
      app: "guitar-practice-app",
      schemaVersion: 1,
      exportedAt: Date.now(),
      songs: [s],
      customChords: customChords,
      customPresets: customPresets
    };
  }

  function markBackupDone() {
    settings.lastBackupAt = Date.now();
    saveSettings();
  }

  function importJSON(payload, mode) {
    // Accepts full bundle ({ songs, customChords, customPresets }) or single song object
    if (!payload || typeof payload !== "object") {
      throw new Error("有効なJSONデータではありません。");
    }
    var incomingSongs = [];
    if (Array.isArray(payload.songs)) {
      incomingSongs = payload.songs;
    } else if (Array.isArray(payload)) {
      incomingSongs = payload;
    } else if (payload.sections && payload.title) {
      incomingSongs = [payload];
    } else {
      throw new Error("曲データが見つかりませんでした。");
    }

    var incomingChords = (payload.customChords && typeof payload.customChords === "object") ? payload.customChords : {};
    var incomingPresets = Array.isArray(payload.customPresets) ? payload.customPresets : [];

    var added = 0;
    var updated = 0;

    if (mode === "overwrite") {
      songs = u.deepClone(incomingSongs);
      songs.forEach(function (s) {
        if (s && typeof s === "object") s.lyricMode = u.normalizeLyricMode(s.lyricMode);
      });
      customChords = u.deepClone(incomingChords);
      customPresets = u.deepClone(incomingPresets);
      added = songs.length;
    } else {
      // merge
      incomingSongs.forEach(function (inc) {
        if (!inc || !inc.id) return;
        var cloned = u.deepClone(inc);
        cloned.lyricMode = u.normalizeLyricMode(cloned.lyricMode);
        var idx = -1;
        for (var i = 0; i < songs.length; i++) {
          if (songs[i].id === inc.id) { idx = i; break; }
        }
        if (idx === -1) {
          songs.push(cloned);
          added++;
        } else {
          songs[idx] = cloned;
          updated++;
        }
      });
      Object.keys(incomingChords).forEach(function (k) {
        customChords[k] = u.deepClone(incomingChords[k]);
      });
      incomingPresets.forEach(function (pr) {
        if (!pr || !pr.id) return;
        var pIdx = -1;
        for (var j = 0; j < customPresets.length; j++) {
          if (customPresets[j].id === pr.id) { pIdx = j; break; }
        }
        var clonedPr = u.deepClone(pr);
        if (pIdx === -1) customPresets.push(clonedPr);
        else customPresets[pIdx] = clonedPr;
      });
    }

    saveSongs();
    saveCustomChords();
    saveCustomPresets();
    return { added: added, updated: updated, total: songs.length };
  }

  // ===== Undo / Redo for active song =====
  function clearHistory() {
    undoStack = [];
    redoStack = [];
  }
  function pushUndo(song) {
    if (!song) return;
    undoStack.push(u.deepClone(song));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack = [];
  }
  function canUndo() { return undoStack.length > 0; }
  function canRedo() { return redoStack.length > 0; }
  function undo(currentSong) {
    if (!undoStack.length) return null;
    if (currentSong) redoStack.push(u.deepClone(currentSong));
    var prev = undoStack.pop();
    upsertSong(prev);
    return prev;
  }
  function redo(currentSong) {
    if (!redoStack.length) return null;
    if (currentSong) undoStack.push(u.deepClone(currentSong));
    var next = redoStack.pop();
    upsertSong(next);
    return next;
  }

  window.GC.store = {
    init: init,
    retryFailedSaves: retryFailedSaves,
    setSaveErrorHandler: setSaveErrorHandler,
    getSongs: getSongs,
    getSongById: getSongById,
    upsertSong: upsertSong,
    markPracticed: markPracticed,
    deleteSong: deleteSong,
    duplicateSong: duplicateSong,
    getCustomChords: getCustomChords,
    saveCustomChord: saveCustomChord,
    deleteCustomChord: deleteCustomChord,
    deleteSongChordOverride: deleteSongChordOverride,
    resolveChord: resolveChord,
    getCustomPresets: getCustomPresets,
    getStrokePresets: getStrokePresets,
    addCustomPreset: addCustomPreset,
    updateCustomPreset: updateCustomPreset,
    deleteCustomPreset: deleteCustomPreset,
    getSettings: getSettings,
    updateSettings: updateSettings,
    applyVisualSettings: applyVisualSettings,
    exportAllJSON: exportAllJSON,
    exportSongJSON: exportSongJSON,
    importJSON: importJSON,
    markBackupDone: markBackupDone,
    clearHistory: clearHistory,
    pushUndo: pushUndo,
    canUndo: canUndo,
    canRedo: canRedo,
    undo: undo,
    redo: redo
  };
})();
