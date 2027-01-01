/* =====================================================================
   保存データの読み込みテスト
   js/store.js が端末(localStorage)に保存したデータを、アプリを開き直した
   あとも同じ内容で読み込めるかを確認する。
   実行方法: node --test test/store.test.js
   ===================================================================== */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// index.html と同じ順番で、保存・読み込みに必要なファイルだけを読み込む
const SCRIPTS = ["js/chords.js", "js/utils.js", "js/store.js"].map(function (file) {
  return fs.readFileSync(path.join(__dirname, "..", file), "utf8");
});

// ブラウザの localStorage の代わり（文字列だけを保存する点も同じ）
function createStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  return {
    getItem: function (key) { return data.has(key) ? data.get(key) : null; },
    setItem: function (key, val) { data.set(key, String(val)); }
  };
}

// アプリを開く。同じ storage で2回呼ぶと「閉じて開き直した」状態になる
function openApp(storage) {
  const window = { localStorage: storage };
  const document = {
    documentElement: { setAttribute: function () {}, style: { setProperty: function () {} } }
  };
  SCRIPTS.forEach(function (code) {
    new Function("window", "document", code)(window, document);
  });
  window.GC.store.init();
  return window.GC.store;
}

function makeSong() {
  return {
    schemaVersion: 1,
    id: "song_test1",
    title: "テスト曲「春」",
    artist: "テスト歌手",
    bpm: 92,
    key: "G",
    capo: 2,
    lyricMode: "multi",
    memo: "1行目\n2行目",
    defaultStrokePresetId: "8beat_royal",
    chordOverrides: { "G": { frets: [3, 2, 0, 0, 3, 3], baseFret: 1 } },
    lastPracticedAt: 1767225600000,
    sections: [
      {
        id: "sec_test1",
        name: "Aメロ",
        capo: null,
        bpm: 80,
        measures: [
          {
            id: "m_test1",
            chords: ["G", "__CONT__"],
            stroke: ["D", ".", "D", "U", ".", "U", "D", "U"],
            lyrics: ["は", "る", "の", "", "か", "ぜ", "", ""]
          }
        ]
      }
    ]
  };
}

test("保存した曲を、開き直したあとも同じ内容で読み込める", function () {
  const storage = createStorage();
  const saved = openApp(storage).upsertSong(makeSong());
  const expected = Object.assign(makeSong(), { updatedAt: saved.updatedAt });

  assert.deepEqual(openApp(storage).getSongs(), [expected]);
});

test("保存したカスタムコードを、開き直したあとも読み込める", function () {
  const storage = createStorage();
  const chord = { frets: [-1, 0, 2, 2, 3, 0], baseFret: 1 };
  openApp(storage).saveCustomChord("Asus4", chord);

  assert.deepEqual(openApp(storage).getCustomChords(), { "Asus4": chord });
});

test("保存したマイプリセットを、開き直したあとも読み込める", function () {
  const storage = createStorage();
  const pattern = ["D", ".", "D", "U", ".", "U", "D", "U"];
  const saved = openApp(storage).addCustomPreset("自分用", 8, pattern);

  const loaded = openApp(storage).getCustomPresets();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, saved.id);
  assert.equal(loaded[0].name, "自分用");
  assert.equal(loaded[0].resolution, 8);
  assert.deepEqual(loaded[0].pattern, pattern);
});

test("保存した表示設定を、開き直したあとも読み込める", function () {
  const storage = createStorage();
  openApp(storage).updateSettings({ layoutMode: "ipad", scale: 1.2, countInEnabled: false });

  const loaded = openApp(storage).getSettings();
  assert.equal(loaded.layoutMode, "ipad");
  assert.equal(loaded.scale, 1.2);
  assert.equal(loaded.countInEnabled, false);
});

// 保存場所の名前（キー）が変わると、利用中の端末のデータが読めなくなる。
// 上のテストは保存と読み込みが同時に変わると気付けないため、ここで固定の名前を使って確認する
test("すでに端末に保存されているデータを読み込める", function () {
  const song = Object.assign(makeSong(), { updatedAt: 1767225600000 });
  const chords = { "Asus4": { frets: [-1, 0, 2, 2, 3, 0], baseFret: 1 } };
  const presets = [{
    id: "pre_test1", name: "自分用", category: "マイプリセット", resolution: 8,
    pattern: ["D", ".", "D", "U", ".", "U", "D", "U"], isCustom: true
  }];
  const store = openApp(createStorage({
    gcs_songs_v1: JSON.stringify([song]),
    gcs_custom_chords_v1: JSON.stringify(chords),
    gcs_stroke_presets_v1: JSON.stringify(presets),
    gcs_ui_settings_v1: JSON.stringify({ layoutMode: "iphone", scale: 0.9 })
  }));

  assert.deepEqual(store.getSongs(), [song]);
  assert.deepEqual(store.getCustomChords(), chords);
  assert.deepEqual(store.getCustomPresets(), presets);
  assert.equal(store.getSettings().layoutMode, "iphone");
  assert.equal(store.getSettings().scale, 0.9);
});
