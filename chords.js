/* =====================================================================
   ギター弾き語り練習帳 - chords.js
   Built-in chord dictionary (frets: 6弦E -> 1弦e, -1=ミュート, 0=開放, 1..=フレット)
   Sample songs removed (starts empty).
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

// No sample songs embedded (keep empty array for compatibility with store.js / app.js)
window.GC_SAMPLE_SONGS = [];
