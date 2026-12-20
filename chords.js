/* =====================================================================
   ギター弾き語り練習帳 - data/chords.js
   Built-in chord dictionary (frets: 6弦E -> 1弦e, -1=ミュート, 0=開放, 1..=フレット)
   Plus 1 chord-only sample song (NO lyrics embedded).
   ===================================================================== */

window.GC_DEFAULT_CHORDS = {
  // ===== Major =====
  "C":   { frets: [-1, 3, 2, 0, 1, 0], baseFret: 1 },
  "C#":  { frets: [-1, -1, 3, 1, 2, 1], baseFret: 1, label: "省略形", alts: [{ frets: [-1, 4, 6, 6, 6, 4], baseFret: 4, barre: { fret: 4, fromString: 5, toString: 1 }, label: "バレー" }] },
  "D":   { frets: [-1, -1, 0, 2, 3, 2], baseFret: 1 },
  "D#":  { frets: [-1, -1, 1, 3, 4, 3], baseFret: 1 },
  "E":   { frets: [0, 2, 2, 1, 0, 0], baseFret: 1 },
  "F":   { frets: [-1, -1, 3, 2, 1, 1], baseFret: 1, label: "簡単形", alts: [{ frets: [1, 3, 3, 2, 1, 1], baseFret: 1, barre: { fret: 1, fromString: 6, toString: 1 }, label: "バレー" }] },
  "F#":  { frets: [-1, -1, 4, 3, 2, 2], baseFret: 1, label: "簡単形", alts: [{ frets: [2, 4, 4, 3, 2, 2], baseFret: 2, barre: { fret: 2, fromString: 6, toString: 1 }, label: "バレー" }] },
  "G":   { frets: [3, 2, 0, 0, 0, 3], baseFret: 1 },
  "G#":  { frets: [-1, -1, 6, 5, 4, 4], baseFret: 4, barre: { fret: 4, fromString: 2, toString: 1 }, alts: [{ frets: [4, 6, 6, 5, 4, 4], baseFret: 4, barre: { fret: 4, fromString: 6, toString: 1 }, label: "バレー" }] },
  "A":   { frets: [-1, 0, 2, 2, 2, 0], baseFret: 1 },
  "A#":  { frets: [-1, 1, 3, 3, 3, 1], baseFret: 1, barre: { fret: 1, fromString: 5, toString: 1 } },
  "B":   { frets: [-1, 2, 4, 4, 4, 2], baseFret: 1, barre: { fret: 2, fromString: 5, toString: 1 }, alts: [{ frets: [-1, -1, 4, 4, 4, 2], baseFret: 1, label: "簡単形" }] },

  // ===== Minor =====
  "Cm":  { frets: [-1, 3, 5, 5, 4, 3], baseFret: 3, barre: { fret: 3, fromString: 5, toString: 1 } },
  "C#m": { frets: [-1, -1, 2, 1, 2, 0], baseFret: 1, label: "省略形", alts: [{ frets: [-1, 4, 6, 6, 5, 4], baseFret: 4, barre: { fret: 4, fromString: 5, toString: 1 }, label: "バレー" }] },
  "Dm":  { frets: [-1, -1, 0, 2, 3, 1], baseFret: 1 },
  "D#m": { frets: [-1, -1, 1, 3, 4, 2], baseFret: 1 },
  "Em":  { frets: [0, 2, 2, 0, 0, 0], baseFret: 1 },
  "Fm":  { frets: [-1, -1, 3, 1, 1, 1], baseFret: 1, barre: { fret: 1, fromString: 3, toString: 1 } },
  "F#m": { frets: [-1, -1, 4, 2, 2, 2], baseFret: 1, label: "省略形", barre: { fret: 2, fromString: 3, toString: 1 }, alts: [{ frets: [2, 4, 4, 2, 2, 2], baseFret: 2, barre: { fret: 2, fromString: 6, toString: 1 }, label: "バレー" }] },
  "Gm":  { frets: [-1, -1, 5, 3, 3, 3], baseFret: 3, barre: { fret: 3, fromString: 3, toString: 1 } },
  "G#m": { frets: [4, 6, 6, 4, 4, 4], baseFret: 4, barre: { fret: 4, fromString: 6, toString: 1 } },
  "Am":  { frets: [-1, 0, 2, 2, 1, 0], baseFret: 1 },
  "A#m": { frets: [-1, 1, 3, 3, 2, 1], baseFret: 1, barre: { fret: 1, fromString: 5, toString: 1 } },
  "Bm":  { frets: [-1, -1, 4, 4, 3, 2], baseFret: 1, label: "簡単形", alts: [{ frets: [-1, 2, 4, 4, 3, 2], baseFret: 1, barre: { fret: 2, fromString: 5, toString: 1 }, label: "バレー" }] },

  // ===== Dominant 7th =====
  "C7":  { frets: [-1, 3, 2, 3, 1, 0], baseFret: 1 },
  "C#7": { frets: [-1, 4, 3, 4, 2, -1], baseFret: 2 },
  "D7":  { frets: [-1, -1, 0, 2, 1, 2], baseFret: 1 },
  "D#7": { frets: [-1, -1, 1, 3, 2, 3], baseFret: 1 },
  "E7":  { frets: [0, 2, 0, 1, 0, 0], baseFret: 1 },
  "F7":  { frets: [1, 3, 1, 2, 1, 1], baseFret: 1, barre: { fret: 1, fromString: 6, toString: 1 } },
  "F#7": { frets: [2, 4, 2, 3, 2, 2], baseFret: 2, barre: { fret: 2, fromString: 6, toString: 1 } },
  "G7":  { frets: [3, 2, 0, 0, 0, 1], baseFret: 1 },
  "G#7": { frets: [4, 6, 4, 5, 4, 4], baseFret: 4, barre: { fret: 4, fromString: 6, toString: 1 } },
  "A7":  { frets: [-1, 0, 2, 0, 2, 0], baseFret: 1 },
  "A#7": { frets: [-1, 1, 3, 1, 3, 1], baseFret: 1, barre: { fret: 1, fromString: 5, toString: 1 } },
  "B7":  { frets: [-1, -1, 1, 2, 0, 2], baseFret: 1, label: "簡単形(4弦〜)", alts: [
    { frets: [-1, 2, 1, 2, 0, 0], baseFret: 1, label: "簡単形(1弦開放)" },
    { frets: [-1, 2, 1, 2, 0, 2], baseFret: 1, label: "通常形" }
  ]},

  // ===== Major 7th =====
  "Cmaj7": { frets: [-1, 3, 2, 0, 0, 0], baseFret: 1 },
  "Dmaj7": { frets: [-1, -1, 0, 2, 2, 2], baseFret: 1 },
  "Emaj7": { frets: [0, 2, 1, 1, 0, 0], baseFret: 1 },
  "Fmaj7": { frets: [-1, -1, 3, 2, 1, 0], baseFret: 1 },
  "Gmaj7": { frets: [3, 2, 0, 0, 0, 2], baseFret: 1 },
  "Amaj7": { frets: [-1, 0, 2, 1, 2, 0], baseFret: 1 },
  "Bmaj7": { frets: [-1, 2, 4, 3, 4, 2], baseFret: 2, barre: { fret: 2, fromString: 5, toString: 1 } },

  // ===== Minor 7th =====
  "Cm7":  { frets: [-1, 3, 5, 3, 4, 3], baseFret: 3, barre: { fret: 3, fromString: 5, toString: 1 } },
  "C#m7": { frets: [-1, 4, 6, 4, 5, 4], baseFret: 4, barre: { fret: 4, fromString: 5, toString: 1 } },
  "Dm7":  { frets: [-1, -1, 0, 2, 1, 1], baseFret: 1 },
  "Em7":  { frets: [0, 2, 0, 0, 0, 0], baseFret: 1 },
  "Fm7":  { frets: [1, 3, 1, 1, 1, 1], baseFret: 1, barre: { fret: 1, fromString: 6, toString: 1 } },
  "F#m7": { frets: [-1, -1, 2, 2, 2, 2], baseFret: 1, barre: { fret: 2, fromString: 4, toString: 1 } },
  "Gm7":  { frets: [3, 5, 3, 3, 3, 3], baseFret: 3, barre: { fret: 3, fromString: 6, toString: 1 } },
  "Am7":  { frets: [-1, 0, 2, 0, 1, 0], baseFret: 1 },
  "Bm7":  { frets: [-1, 2, 0, 2, 0, 2], baseFret: 1 },

  // ===== sus4 / add9 / dim =====
  "Csus4":  { frets: [-1, 3, 3, 0, 1, 1], baseFret: 1 },
  "Dsus4":  { frets: [-1, -1, 0, 2, 3, 3], baseFret: 1 },
  "Esus4":  { frets: [0, 2, 2, 2, 0, 0], baseFret: 1 },
  "Fsus4":  { frets: [-1, -1, 3, 3, 1, 1], baseFret: 1 },
  "Gsus4":  { frets: [3, 3, 0, 0, 1, 3], baseFret: 1 },
  "Asus4":  { frets: [-1, 0, 2, 2, 3, 0], baseFret: 1 },
  "Cadd9":  { frets: [-1, 3, 2, 0, 3, 0], baseFret: 1 },
  "Dadd9":  { frets: [-1, -1, 0, 2, 3, 0], baseFret: 1 },
  "Eadd9":  { frets: [0, 2, 2, 1, 0, 2], baseFret: 1 },
  "Gadd9":  { frets: [3, 2, 0, 2, 0, 3], baseFret: 1 },
  "Aadd9":  { frets: [-1, 0, 2, 4, 2, 0], baseFret: 1 },
  "Bdim":   { frets: [-1, 2, 3, 4, 3, -1], baseFret: 2 },
  "C#dim":  { frets: [-1, 4, 5, 6, 5, -1], baseFret: 4 },
  "F#m7b5": { frets: [2, -1, 2, 2, 1, -1], baseFret: 1 }
};

// Helper for building clean sample song measures (NO lyrics embedded)
(function () {
  var WHOLE = ["D", "-", "-", "-", "-", "-", "-", "-"];
  var S1 = ["D", ".", "D", ".", "D", ".", "D", "U"];
  var S2 = ["D", "U", "D", ".", "D", ".", "D", "U"];
  var REST_ALL = ["_", "_", "_", "_", "_", "_", "_", "_"];
  var CAPO_OFF_LEAD = ["_", "_", "_", "_", "D", ".", "D", "U"];
  var EMPTY_LYR = ["", "", "", "", "", "", "", ""];

  function m(chords, stroke) {
    return {
      id: "smp_" + Math.random().toString(36).slice(2, 9),
      chords: chords,
      stroke: stroke.slice(),
      lyrics: EMPTY_LYR.slice()
    };
  }
  function alt(list) {
    return list.map(function (c, i) { return m(c, i % 2 === 0 ? S1 : S2); });
  }

  window.GC_SAMPLE_SONGS = [
    {
      schemaVersion: 1,
      id: "sample_darling_full",
      title: "ダーリン（コード譜・歌詞空欄）",
      artist: "Mrs. GREEN APPLE（参考動画ベース）",
      bpm: 84,
      key: "G",
      defaultStrokePresetId: "darling_2bar",
      memo: "Capo 3で開始 → Cメロ後の休み2小節でカポを外してCapoなしへ。歌詞は「歌詞」ボタンからご自身で入力できます。",
      chordOverrides: {},
      updatedAt: Date.now(),
      lastPracticedAt: Date.now(),
      sections: [
        {
          id: "sec_intro",
          name: "イントロ",
          capo: 3,
          bpm: null,
          measures: [m(["G"], WHOLE), m(["G"], WHOLE)]
        },
        {
          id: "sec_1a",
          name: "1番 Aメロ",
          capo: 3,
          bpm: null,
          measures: [
            m(["G"], WHOLE), m(["C"], WHOLE), m(["D"], WHOLE), m(["B7"], WHOLE),
            m(["Em"], WHOLE), m(["A"], WHOLE), m(["C", "A"], WHOLE), m(["Dsus4", "D"], WHOLE),
            m(["G"], WHOLE), m(["C"], WHOLE), m(["D"], WHOLE), m(["B7"], WHOLE),
            m(["Em"], WHOLE), m(["A"], WHOLE), m(["C", "D"], WHOLE), m(["G"], WHOLE)
          ]
        },
        {
          id: "sec_1b",
          name: "1番 Bメロ",
          capo: 3,
          bpm: null,
          measures: alt([
            ["B7"], ["Em"], ["B7"], ["Em"],
            ["F"], ["C"], ["C", "A"], ["D"]
          ])
        },
        {
          id: "sec_1s",
          name: "1番 サビ",
          capo: 3,
          bpm: null,
          measures: alt([
            ["G"], ["D"], ["C", "D"], ["G"],
            ["B7"], ["Em", "D"], ["C", "D"], ["G", "D"],
            ["G"], ["D"], ["C", "D"], ["G"],
            ["B7"], ["Em"], ["Am", "D"], ["G"]
          ])
        },
        {
          id: "sec_int1",
          name: "間奏1",
          capo: 3,
          bpm: null,
          measures: alt([
            ["A"], ["F#m"], ["D", "E"], ["A"],
            ["C#m"], ["F#m"], ["D", "E"], ["A", "G"]
          ])
        },
        {
          id: "sec_2a",
          name: "2番 Aメロ",
          capo: 3,
          bpm: null,
          measures: alt([
            ["A"], ["D"], ["E"], ["C#"],
            ["F#m"], ["B7"], ["D"], ["E"],
            ["A"], ["D"], ["E"], ["A"],
            ["F#m"], ["B7"], ["D", "E"], ["A"]
          ])
        },
        {
          id: "sec_2b",
          name: "2番 Bメロ",
          capo: 3,
          bpm: null,
          measures: alt([
            ["C#"], ["F#m"], ["C#"], ["F#m"],
            ["G"], ["F#m"], ["D", "B7"], ["E"]
          ])
        },
        {
          id: "sec_2s",
          name: "2番 サビ",
          capo: 3,
          bpm: null,
          measures: alt([
            ["A"], ["E"], ["D", "E"], ["A"],
            ["C#"], ["F#m"], ["D", "E"], ["A", "E"],
            ["A"], ["E"], ["D", "E"], ["A"],
            ["C#"], ["F#m"], ["D"], ["E"]
          ])
        },
        {
          id: "sec_int2",
          name: "間奏2",
          capo: 3,
          bpm: null,
          measures: alt([
            ["A"], ["D"], ["E"], ["F#m", "E"],
            ["G", "F#m"], ["F"], ["Esus4"], ["E"]
          ])
        },
        {
          id: "sec_c",
          name: "Cメロ",
          capo: 3,
          bpm: null,
          measures: alt([
            ["D"], ["A"], ["Bm", "E"], ["A"],
            ["D"], ["A"], ["Bm", "E"], ["F#m"],
            ["D"], ["A"], ["Bm", "C#"], ["F#m", "A"],
            ["G"], ["F#m"], ["E"], ["B7"],
            ["E"], ["F#"]
          ])
        },
        {
          id: "sec_capo_off",
          name: "カポ外し",
          capo: 0,
          bpm: null,
          measures: [
            m(["__REST__"], REST_ALL),
            m(["__REST__"], CAPO_OFF_LEAD)
          ]
        },
        {
          id: "sec_last_s",
          name: "ラスサビ",
          capo: 0,
          bpm: null,
          measures: alt([
            ["G", "A"], ["D"],
            ["F#"], ["Bm"], ["G", "A"], ["D", "A"],
            ["D"], ["A"], ["G", "A"], ["D"],
            ["F#"], ["Bm"], ["G", "A"], ["D"]
          ])
        },
        {
          id: "sec_outro",
          name: "アウトロ",
          capo: 0,
          bpm: null,
          measures: alt([
            ["D"], ["Bm"], ["G", "A"], ["D"],
            ["D"], ["Bm"], ["G", "A"], ["D"],
            ["D"], ["Bm"], ["G", "A"], ["D"],
            ["D"], ["Bm"], ["G", "A"], ["D"]
          ])
        }
      ]
    }
  ];
})();
