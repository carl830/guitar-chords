/* =====================================================================
   ギター弾き語り練習帳 - js/utils.js
   Utilities: chord transposition, lyric tokenizer (bracket/punct grouping),
              built-in stroke presets (whole / 4-beat / 8-beat / 16-beat).
   ===================================================================== */
window.GC = window.GC || {};

(function () {
  var REST = "__REST__";
  var EMPTY = "__EMPTY__";
  var CONT = "__CONT__";

  var NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var FLAT_MAP = { "Db": "C#", "Eb": "D#", "Gb": "F#", "Ab": "G#", "Bb": "A#" };

  var KEY_PALETTES = {
    "G":  ["G", "Am", "Bm", "C", "D", "Em", "B7", "Dsus4", "A", "F", "C#", "F#m"],
    "C":  ["C", "Dm", "Em", "F", "G", "Am", "E7", "G7", "Fmaj7", "Cm", "A#", "D7"],
    "D":  ["D", "Em", "F#m", "G", "A", "Bm", "F#", "Dsus4", "E", "B7", "C", "Gmaj7"],
    "A":  ["A", "Bm", "C#m", "D", "E", "F#m", "C#", "B7", "G", "F", "Esus4", "F#"],
    "E":  ["E", "F#m", "G#m", "A", "B", "C#m", "B7", "Esus4", "D", "C#7", "F#", "G#"],
    "F":  ["F", "Gm", "Am", "A#", "C", "Dm", "A7", "C7", "Fmaj7", "D7", "G", "Em"],
    "Am": ["Am", "Dm", "Em", "F", "G", "C", "E7", "E", "Am7", "Fmaj7", "G7", "Bdim"],
    "Em": ["Em", "Am", "B7", "C", "D", "G", "Bm", "Em7", "F#m7b5", "A", "F", "Cadd9"],
    "Bm": ["Bm", "Em", "F#7", "G", "A", "D", "F#m", "F#", "C#dim", "Bm7", "E", "C#"]
  };

  var STROKE_MAP = {
    "D": { sym: "↓", label: "ダウン", cls: "s-D" },
    "U": { sym: "↑", label: "アップ", cls: "s-U" },
    ".": { sym: "～", label: "空振り", cls: "s-dot" },
    "-": { sym: "─", label: "伸ばし", cls: "s-dash" },
    "X": { sym: "×", label: "ミュート(チャッ)", cls: "s-X" },
    "_": { sym: "・", label: "休みカウント", cls: "s-rest" }
  };
  var STROKE_CYCLE = ["D", "U", ".", "-", "X", "_"];

  var BUILTIN_STROKE_PRESETS = [
    { id: "whole", name: "全音符（白玉）", category: "伸ばし・4分", resolution: 8, pattern: ["D","-","-","-","-","-","-","-"] },
    { id: "half", name: "2分音符（1・3拍）", category: "伸ばし・4分", resolution: 8, pattern: ["D","-","-","-","D","-","-","-"] },
    { id: "quarter", name: "4分刻み", category: "伸ばし・4分", resolution: 8, pattern: ["D","-","D","-","D","-","D","-"] },
    { id: "rest_all", name: "休み（カウントのみ）", category: "伸ばし・4分", resolution: 8, pattern: ["_","_","_","_","_","_","_","_"] },

    { id: "8beat_royal", name: "8ビート 王道", category: "8ビート", resolution: 8, pattern: ["D",".","D","U",".","U","D","U"] },
    { id: "8beat_all", name: "8ビート 基本(オール8分)", category: "8ビート", resolution: 8, pattern: ["D","U","D","U","D","U","D","U"] },
    { id: "darling_2bar", name: "ダーリン型（2小節交互）", category: "8ビート", resolution: 8, pattern: ["D",".","D",".","D",".","D","U"], pattern2: ["D","U","D",".","D",".","D","U"] },
    { id: "8beat_q8", name: "4分＋8分（1・3拍が4分）", category: "8ビート", resolution: 8, pattern: ["D",".","D","U","D",".","D","U"] },
    { id: "8beat_tie3", name: "オール8分＋3拍タイ", category: "8ビート", resolution: 8, pattern: ["D","U","D","U",".","U","D","U"] },
    { id: "8beat_chop", name: "8ビート チャッ入り", category: "8ビート", resolution: 8, pattern: ["D",".","X","U",".","U","X","U"] },
    { id: "8beat_back", name: "8ビート 裏拍強調", category: "8ビート", resolution: 8, pattern: ["D","U",".","U","D","U",".","U"] },

    { id: "16beat_royal", name: "16ビート 王道", category: "16ビート", resolution: 16, pattern: ["D",".","D","U",".","U","D","U",".","U","D","U","D",".","D","U"] },
    { id: "16beat_simple", name: "16ビート シンプル", category: "16ビート", resolution: 16, pattern: ["D",".",".",".","D",".","D","U",".","U","D",".","D",".","D","U"] },
    { id: "16beat_8plus16", name: "8分＋16分定番", category: "16ビート", resolution: 16, pattern: ["D",".","D",".","D",".","D","U","D",".","D",".","D",".","D","U"] },
    { id: "16beat_tatatan", name: "16ビート 3拍目タタタン", category: "16ビート", resolution: 16, pattern: ["D",".","D",".","D",".","D","U","D","U","D",".","D",".","D","U"] },
    { id: "16beat_tie", name: "16ビート タイ入り", category: "16ビート", resolution: 16, pattern: ["D",".","D",".","D",".","D","U",".","U","D",".","D",".","D","U"] },
    { id: "16beat_chop", name: "16ビート チャッ入り", category: "16ビート", resolution: 16, pattern: ["D",".","X","U",".","U","X","U",".","U","X","U","D",".","X","U"] },
    { id: "16beat_all", name: "16ビート 基本(オール16分)", category: "16ビート", resolution: 16, pattern: ["D","U","D","U","D","U","D","U","D","U","D","U","D","U","D","U"] }
  ];

  function uid(prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function isSpecialChord(c) {
    return !c || c === REST || c === EMPTY || c === CONT;
  }

  function displayChordName(c) {
    if (!c || c === EMPTY) return "空白";
    if (c === REST) return "休";
    if (c === CONT) return "―";
    return c;
  }

  function normalizeChordName(raw) {
    if (!raw) return "";
    var s = String(raw).trim();
    if (s === REST || s === EMPTY || s === CONT) return s;
    return s.replace(/^([A-G])b/, function (_, note) {
      return FLAT_MAP[note + "b"] || (note + "b");
    });
  }

  function transposeSingleNote(note, semitones) {
    var norm = FLAT_MAP[note] || note;
    var idx = NOTES.indexOf(norm);
    if (idx === -1) return note;
    var next = (idx + semitones) % 12;
    if (next < 0) next += 12;
    return NOTES[next];
  }

  function transposeChord(chord, semitones) {
    if (!chord || isSpecialChord(chord) || !semitones) return chord;
    return chord.replace(/^([A-G][#b]?)([^/]*)(\/([A-G][#b]?))?$/, function (_, root, suffix, slashAll, bass) {
      var out = transposeSingleNote(root, semitones) + (suffix || "");
      if (bass) out += "/" + transposeSingleNote(bass, semitones);
      return out;
    });
  }

  function getEffectiveChord(song, secIdx, mIdx, halfIdx) {
    if (!song || !song.sections) return EMPTY;
    var s = secIdx;
    var m = mIdx;
    var h = halfIdx || 0;
    var guard = 0;
    while (guard < 500 && s >= 0) {
      var sec = song.sections[s];
      if (!sec || !sec.measures) { s--; continue; }
      while (m >= 0) {
        var meas = sec.measures[m];
        if (meas && meas.chords && meas.chords.length > 0) {
          var startH = (s === secIdx && m === mIdx) ? Math.min(h, meas.chords.length - 1) : meas.chords.length - 1;
          for (var i = startH; i >= 0; i--) {
            var ch = meas.chords[i];
            if (ch && ch !== CONT) return ch;
          }
        }
        m--;
        guard++;
      }
      s--;
      if (s >= 0 && song.sections[s] && song.sections[s].measures) {
        m = song.sections[s].measures.length - 1;
      }
    }
    return EMPTY;
  }

  function getPresetById(id, allPresets) {
    var list = allPresets || BUILTIN_STROKE_PRESETS;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return BUILTIN_STROKE_PRESETS[4]; // 8beat_royal fallback
  }

  // ===== Lyric Tokenizer =====
  // Rules:
  //  - 1 char = 1 beat
  //  - space (half/full) = 1 blank beat cell (" ")
  //  - "/" or "／" = jump to slot 4 (2nd half head)
  //  - Opening brackets attach to next char; closing/punctuation attach to prev char
  //  - Straight quotes "" / '' alternate open/close cleanly
  var OPEN_BRACKETS = "「『（([{【〈《〔";
  var CLOSE_PUNCT = "」』）)]}】〉》〕、。，．！？,.!?…・〜～ー";

  function isSpaceChar(ch) {
    return ch === " " || ch === "\u3000" || ch === "\t";
  }
  function isSlashChar(ch) {
    return ch === "/" || ch === "／";
  }
  function isOpenBracket(ch) {
    return OPEN_BRACKETS.indexOf(ch) !== -1;
  }
  function isClosePunct(ch) {
    return CLOSE_PUNCT.indexOf(ch) !== -1;
  }

  function tokenizeStreamToUnits(rawStr, baseOffset) {
    // Returns array of { text: string, start: number, end: number, isSpace: boolean }
    var units = [];
    var pendingOpen = "";
    var pendingStart = -1;
    var quoteOpen = { '"': false, "'": false };
    var chars = Array.from(rawStr);
    var rawPos = baseOffset;

    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var chLen = ch.length; // surrogate-safe
      var chStart = rawPos;
      var chEnd = rawPos + chLen;
      rawPos = chEnd;

      if (isSpaceChar(ch)) {
        if (pendingOpen) {
          units.push({ text: pendingOpen, start: pendingStart, end: chStart, isSpace: false });
          pendingOpen = "";
          pendingStart = -1;
        }
        units.push({ text: "", start: chStart, end: chEnd, isSpace: true });
        continue;
      }

      if (ch === '"' || ch === "'") {
        if (!quoteOpen[ch]) {
          // Handle empty pair "" / ''
          if (i + 1 < chars.length && chars[i + 1] === ch) {
            var pairEnd = chEnd + chars[i + 1].length;
            if (units.length > 0 && !units[units.length - 1].isSpace && !pendingOpen) {
              units[units.length - 1].text += ch + ch;
              units[units.length - 1].end = pairEnd;
            } else {
              units.push({ text: pendingOpen + ch + ch, start: pendingStart >= 0 ? pendingStart : chStart, end: pairEnd, isSpace: false });
              pendingOpen = "";
              pendingStart = -1;
            }
            i++;
            rawPos = pairEnd;
            continue;
          }
          quoteOpen[ch] = true;
          if (pendingStart < 0) pendingStart = chStart;
          pendingOpen += ch;
        } else {
          quoteOpen[ch] = false;
          if (units.length > 0 && !units[units.length - 1].isSpace) {
            units[units.length - 1].text += ch;
            units[units.length - 1].end = chEnd;
          } else {
            units.push({ text: pendingOpen + ch, start: pendingStart >= 0 ? pendingStart : chStart, end: chEnd, isSpace: false });
            pendingOpen = "";
            pendingStart = -1;
          }
        }
        continue;
      }

      if (isOpenBracket(ch)) {
        if (pendingStart < 0) pendingStart = chStart;
        pendingOpen += ch;
        continue;
      }

      if (isClosePunct(ch)) {
        if (pendingOpen) {
          // Rare case like 「ー
          pendingOpen += ch;
        } else if (units.length > 0 && !units[units.length - 1].isSpace) {
          units[units.length - 1].text += ch;
          units[units.length - 1].end = chEnd;
        } else {
          units.push({ text: ch, start: chStart, end: chEnd, isSpace: false });
        }
        continue;
      }

      // Normal character
      units.push({
        text: pendingOpen + ch,
        start: pendingStart >= 0 ? pendingStart : chStart,
        end: chEnd,
        isSpace: false
      });
      pendingOpen = "";
      pendingStart = -1;
    }

    if (pendingOpen) {
      units.push({ text: pendingOpen, start: pendingStart, end: rawPos, isSpace: false });
    }
    return units;
  }

  function tokenizeLyrics(rawText) {
    var text = rawText || "";
    var slots = ["", "", "", "", "", "", "", ""];
    var isSpaceSlot = [false, false, false, false, false, false, false, false];
    var cellToRaw = new Array(8);
    for (var k = 0; k < 8; k++) cellToRaw[k] = null;
    var rawToCell = new Array(text.length + 1);
    for (var r = 0; r <= text.length; r++) rawToCell[r] = 0;

    // Split on FIRST slash only (treat additional slashes cleanly as dividers/ignored)
    var slashIdx = -1;
    for (var i = 0; i < text.length; i++) {
      if (isSlashChar(text[i])) { slashIdx = i; break; }
    }

    var overflow = false;
    var firstHalfOverflow = false;
    var overflowText = "";

    function fillRange(units, startSlot, maxCount) {
      var ov = [];
      for (var u = 0; u < units.length; u++) {
        var unit = units[u];
        var target = startSlot + u;
        if (target < startSlot + maxCount && target < 8) {
          slots[target] = unit.isSpace ? "" : unit.text;
          isSpaceSlot[target] = unit.isSpace;
          cellToRaw[target] = { start: unit.start, end: unit.end };
          for (var p = unit.start; p <= unit.end && p <= text.length; p++) {
            rawToCell[p] = target;
          }
        } else {
          ov.push(unit);
        }
      }
      return ov;
    }

    if (slashIdx === -1) {
      var allUnits = tokenizeStreamToUnits(text, 0);
      var ovAll = fillRange(allUnits, 0, 8);
      if (ovAll.length > 0) {
        overflow = true;
        overflowText = text.slice(ovAll[0].start);
        for (var p1 = ovAll[0].start; p1 <= text.length; p1++) rawToCell[p1] = 7;
      } else if (allUnits.length > 0) {
        var lastEnd = allUnits[allUnits.length - 1].end;
        for (var p2 = lastEnd; p2 <= text.length; p2++) {
          rawToCell[p2] = Math.min(7, allUnits.length);
        }
      }
    } else {
      var firstStr = text.slice(0, slashIdx);
      var secondStr = text.slice(slashIdx + 1).replace(/[/／]/g, "");
      var firstUnits = tokenizeStreamToUnits(firstStr, 0);
      var secondUnits = tokenizeStreamToUnits(secondStr, slashIdx + 1);
      var ovFirst = fillRange(firstUnits, 0, 4);
      if (ovFirst.length > 0) {
        overflow = true;
        firstHalfOverflow = true;
      }
      rawToCell[slashIdx] = Math.min(3, firstUnits.length);
      rawToCell[slashIdx + 1] = 4;
      var ovSecond = fillRange(secondUnits, 4, 4);
      if (ovSecond.length > 0) {
        overflow = true;
        overflowText = text.slice(ovSecond[0].start);
        for (var p3 = ovSecond[0].start; p3 <= text.length; p3++) rawToCell[p3] = 7;
      } else if (secondUnits.length > 0) {
        var end2 = secondUnits[secondUnits.length - 1].end;
        for (var p4 = end2; p4 <= text.length; p4++) {
          rawToCell[p4] = Math.min(7, 4 + secondUnits.length);
        }
      }
    }

    return {
      slots: slots,
      isSpaceSlot: isSpaceSlot,
      cellToRaw: cellToRaw,
      rawToCell: rawToCell,
      overflow: overflow,
      firstHalfOverflow: firstHalfOverflow,
      overflowText: overflowText
    };
  }

  function slotsToEditableText(slots) {
    if (!slots || !slots.length) return "";
    var s = [];
    for (var i = 0; i < 8; i++) s.push(slots[i] || "");
    // Trim trailing empties
    var lastNonEmpty = -1;
    for (var j = 7; j >= 0; j--) {
      if (s[j] !== "") { lastNonEmpty = j; break; }
    }
    if (lastNonEmpty === -1) return "";
    // Convert empty slots before lastNonEmpty into half-width spaces
    var out = "";
    for (var k = 0; k <= lastNonEmpty; k++) {
      out += s[k] === "" ? " " : s[k];
    }
    return out;
  }

  function lyricLenClass(txt) {
    if (!txt) return "";
    var n = Array.from(txt).length;
    if (n <= 1) return "";
    if (n === 2) return "len-2";
    if (n === 3) return "len-3";
    return "len-4";
  }

  function formatRelativeDays(ts) {
    if (!ts) return "未実施";
    var diff = Date.now() - ts;
    if (diff < 0) return "たった今";
    var mins = Math.floor(diff / 60000);
    if (mins < 1) return "たった今";
    if (mins < 60) return mins + "分前";
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + "時間前";
    var days = Math.floor(hours / 24);
    if (days === 0) return "今日";
    return days + "日前";
  }

  window.GC.utils = {
    REST: REST,
    EMPTY: EMPTY,
    CONT: CONT,
    NOTES: NOTES,
    KEY_PALETTES: KEY_PALETTES,
    STROKE_MAP: STROKE_MAP,
    STROKE_CYCLE: STROKE_CYCLE,
    BUILTIN_STROKE_PRESETS: BUILTIN_STROKE_PRESETS,
    uid: uid,
    esc: esc,
    deepClone: deepClone,
    isSpecialChord: isSpecialChord,
    displayChordName: displayChordName,
    normalizeChordName: normalizeChordName,
    transposeChord: transposeChord,
    getEffectiveChord: getEffectiveChord,
    getPresetById: getPresetById,
    tokenizeLyrics: tokenizeLyrics,
    slotsToEditableText: slotsToEditableText,
    lyricLenClass: lyricLenClass,
    formatRelativeDays: formatRelativeDays
  };
})();
