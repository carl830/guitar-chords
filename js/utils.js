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
    "C":   ["C", "Dm", "Em", "F", "G", "Am", "E7", "G7", "Fmaj7", "Cm", "A#", "D7"],
    "Db":  ["C#", "D#m", "Fm", "F#", "G#", "A#m", "F7", "G#7", "F#maj7", "D#7", "B", "F#m"],
    "D":   ["D", "Em", "F#m", "G", "A", "Bm", "F#", "Dsus4", "E", "B7", "C", "Gmaj7"],
    "Eb":  ["D#", "Fm", "Gm", "G#", "A#", "Cm", "G7", "A#7", "G#maj7", "F7", "C#", "G#m"],
    "E":   ["E", "F#m", "G#m", "A", "B", "C#m", "B7", "Esus4", "D", "C#7", "F#", "G#"],
    "F":   ["F", "Gm", "Am", "A#", "C", "Dm", "A7", "C7", "Fmaj7", "D7", "G", "Em"],
    "F#":  ["F#", "G#m", "A#m", "B", "C#", "D#m", "A#7", "C#7", "Bmaj7", "G#7", "E", "Bm"],
    "G":   ["G", "Am", "Bm", "C", "D", "Em", "B7", "Dsus4", "A", "F", "C#", "F#m"],
    "Ab":  ["G#", "A#m", "Cm", "C#", "D#", "Fm", "C7", "D#7", "C#maj7", "A#7", "F#", "C#m"],
    "A":   ["A", "Bm", "C#m", "D", "E", "F#m", "C#", "B7", "G", "F", "Esus4", "F#"],
    "Bb":  ["A#", "Cm", "Dm", "D#", "F", "Gm", "D7", "F7", "D#maj7", "C7", "G#", "D#m"],
    "B":   ["B", "C#m", "D#m", "E", "F#", "G#m", "D#7", "F#7", "Emaj7", "C#7", "A", "Em"],
    "Am":  ["Am", "Dm", "Em", "F", "G", "C", "E7", "E", "Am7", "Fmaj7", "G7", "Bdim"],
    "Bbm": ["A#m", "D#m", "Fm", "F#", "G#", "C#", "F7", "F", "A#m7", "F#maj7", "G#7", "Cdim"],
    "Bm":  ["Bm", "Em", "F#7", "G", "A", "D", "F#m", "F#", "C#dim", "Bm7", "E", "C#"],
    "Cm":  ["Cm", "Fm", "Gm", "G#", "A#", "D#", "G7", "G", "Cm7", "G#maj7", "A#7", "Ddim"],
    "C#m": ["C#m", "F#m", "G#m", "A", "B", "E", "G#7", "G#", "C#m7", "Amaj7", "B7", "D#dim"],
    "Dm":  ["Dm", "Gm", "Am", "A#", "C", "F", "A7", "A", "Dm7", "A#maj7", "C7", "Edim"],
    "Ebm": ["D#m", "G#m", "A#m", "B", "C#", "F#", "A#7", "A#", "D#m7", "Bmaj7", "C#7", "Fdim"],
    "Em":  ["Em", "Am", "B7", "C", "D", "G", "Bm", "Em7", "F#m7b5", "A", "F", "Cadd9"],
    "Fm":  ["Fm", "A#m", "Cm", "C#", "D#", "G#", "C7", "C", "Fm7", "C#maj7", "D#7", "Gdim"],
    "F#m": ["F#m", "Bm", "C#m", "D", "E", "A", "C#7", "C#", "F#m7", "Dmaj7", "E7", "G#dim"],
    "Gm":  ["Gm", "Cm", "Dm", "D#", "F", "A#", "D7", "D", "Gm7", "D#maj7", "F7", "Adim"],
    "G#m": ["G#m", "C#m", "D#m", "E", "F#", "B", "D#7", "D#", "G#m7", "Emaj7", "F#7", "A#dim"]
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

  var LYRIC_MODES = [
    { id: "single", label: "1拍1文字", badge: "" },
    { id: "multi", label: "複数文字", badge: "複数文字" },
    { id: "english", label: "英語", badge: "英語歌詞" }
  ];

  function normalizeLyricMode(mode) {
    if (mode === "multi" || mode === "english") return mode;
    return "single";
  }

  function lyricModeLabel(mode) {
    var m = normalizeLyricMode(mode);
    for (var i = 0; i < LYRIC_MODES.length; i++) {
      if (LYRIC_MODES[i].id === m) return LYRIC_MODES[i].label;
    }
    return "1拍1文字";
  }

  var BUILTIN_STROKE_PRESETS = [
    { id: "whole", name: "全音符（白玉）", category: "伸ばし・4分", resolution: 8, pattern: ["D","-","-","-","-","-","-","-"] },
    { id: "quarter", name: "4分刻み", category: "伸ばし・4分", resolution: 8, pattern: ["D","-","D","-","D","-","D","-"] },
    { id: "rest_all", name: "休み（カウントのみ）", category: "伸ばし・4分", resolution: 8, pattern: ["_","_","_","_","_","_","_","_"] },

    { id: "8beat_royal", name: "8ビート", category: "8ビート", resolution: 8, pattern: ["D",".","D","U",".","U","D","U"] },
    { id: "8beat_all", name: "8ビート 基本(オール8分)", category: "8ビート", resolution: 8, pattern: ["D","U","D","U","D","U","D","U"] },

    { id: "16beat_royal", name: "16ビート", category: "16ビート", resolution: 16, pattern: ["D",".","D",".","D",".","D","U","D","U","D",".","D",".","D","U"] }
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

 var KEY_DISPLAY_ALIAS = {
    "C#": "Db", "D#": "Eb", "Gb": "F#", "G#": "Ab", "A#": "Bb",
    "Dbm": "C#m", "D#m": "Ebm", "Gbm": "F#m", "Abm": "G#m", "A#m": "Bbm"
  };

  function getPlayKey(originalKey, capo) {
    if (!originalKey) return "";
    var c = parseInt(capo, 10) || 0;
    var key = c === 0 ? originalKey : transposeChord(originalKey, -c);
    return KEY_DISPLAY_ALIAS[key] || key;
  }

 function getEffectiveCapo(song, sec) {
    if (sec && sec.capo !== null && sec.capo !== undefined && sec.capo !== "") {
      return parseInt(sec.capo, 10) || 0;
    }
    return (song && song.capo) ? (parseInt(song.capo, 10) || 0) : 0;
  }

  function formatKeyLabel(originalKey, capo) {
    if (!originalKey) return "Key -";
    var c = parseInt(capo, 10) || 0;
    if (c <= 0) return "Key " + originalKey;
    return "Key " + originalKey + " / C" + c + " (" + getPlayKey(originalKey, c) + ")";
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
    for (var j = 0; j < BUILTIN_STROKE_PRESETS.length; j++) {
      if (BUILTIN_STROKE_PRESETS[j].id === "8beat_royal") return BUILTIN_STROKE_PRESETS[j];
    }
    return BUILTIN_STROKE_PRESETS[0];
  }

  // ===== Lyric Tokenizer =====
  // Rules:
  // - 1 char = 1 beat
  // - space (half/full) = 1 blank beat cell (" ")
  // - "/" or "／" = jump to slot 4 (2nd half head)
  // - Opening brackets attach to next char; closing/punctuation attach to prev char
  // - Straight quotes "" / '' alternate open/close cleanly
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

  function tokenizeStreamToUnits(rawStr, baseOffset, skipSlashes) {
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

      if (skipSlashes && isSlashChar(ch)) {
        continue;
      }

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

  function tokenizeSpaceModeStream(rawStr, baseOffset, mode, skipSlashes) {
    var units = [];
    var curToken = []; // { text, start, end, isHyphenSplit, isBracketed, isEscaped }

    function flushToken() {
      if (!curToken.length) return;

      // 単独・非ブラケット・非エスケープの "_" / "＿" のみ空拍
      if (
        curToken.length === 1 &&
        !curToken[0].isBracketed &&
        !curToken[0].isEscaped &&
        (curToken[0].text === "_" || curToken[0].text === "＿")
      ) {
        units.push({ text: "", start: curToken[0].start, end: curToken[0].end, isSpace: true });
        curToken = [];
        return;
      }

      if (mode !== "english") {
        var joined = "";
        for (var j = 0; j < curToken.length; j++) joined += curToken[j].text;
        if (joined !== "") {
          units.push({
            text: joined,
            start: curToken[0].start,
            end: curToken[curToken.length - 1].end,
            isSpace: false
          });
        }
        curToken = [];
        return;
      }

      // english モードのみ：非ハイフン要素に挟まれた語中 "-" のみ分割し表示から除去
      var firstNon = -1;
      var lastNon = -1;
      for (var k = 0; k < curToken.length; k++) {
        if (!curToken[k].isHyphenSplit) {
          if (firstNon === -1) firstNon = k;
          lastNon = k;
        }
      }

      if (firstNon === -1) {
        var allDash = "";
        for (var d = 0; d < curToken.length; d++) allDash += curToken[d].text;
        if (allDash !== "") {
          units.push({
            text: allDash,
            start: curToken[0].start,
            end: curToken[curToken.length - 1].end,
            isSpace: false
          });
        }
        curToken = [];
        return;
      }

      var segText = "";
      var segStart = -1;
      var segEnd = -1;
      function emitSeg() {
        if (segText !== "") {
          units.push({ text: segText, start: segStart, end: segEnd, isSpace: false });
          segText = "";
          segStart = -1;
          segEnd = -1;
        }
      }

      for (var m = 0; m < curToken.length; m++) {
        var chObj = curToken[m];
        if (chObj.isHyphenSplit && m > firstNon && m < lastNon) {
          emitSeg();
        } else {
          if (segStart < 0) segStart = chObj.start;
          segText += chObj.text;
          segEnd = chObj.end;
        }
      }
      emitSeg();
      curToken = [];
    }

    var i = 0;
    while (i < rawStr.length) {
      var code = rawStr.codePointAt(i);
      var ch = String.fromCodePoint(code);
      var chLen = ch.length;
      var chStart = baseOffset + i;
      var chEnd = baseOffset + i + chLen;

      if (skipSlashes && isSlashChar(ch)) {
        i += chLen;
        continue;
      }

      if (isSpaceChar(ch)) {
        flushToken();
        i += chLen;
        continue;
      }

      // [...] 囲み（同じ半小節内に閉じ "]" がある場合のみグループ化）
      if (ch === "[") {
        var closeIdx = rawStr.indexOf("]", i + 1);
        if (closeIdx !== -1) {
          var inner = rawStr.slice(i + 1, closeIdx);
          if (skipSlashes) inner = inner.replace(/[\/／]/g, "");
          inner = inner.replace(/[\u3000\t]+/g, " ").replace(/ {2,}/g, " ").replace(/^ +| +$/g, "");
          if (inner !== "") {
            curToken.push({
              text: inner,
              start: chStart,
              end: baseOffset + closeIdx + 1,
              isHyphenSplit: false,
              isBracketed: true,
              isEscaped: false
            });
          }
          i = closeIdx + 1;
          continue;
        }
      }

      // english モードのみ "\-" でハイフンをリテラル文字として保持
      if (mode === "english" && ch === "\\" && i + 1 < rawStr.length && rawStr[i + 1] === "-") {
        curToken.push({
          text: "-",
          start: chStart,
          end: baseOffset + i + 2,
          isHyphenSplit: false,
          isBracketed: false,
          isEscaped: true
        });
        i += 2;
        continue;
      }

      curToken.push({
        text: ch,
        start: chStart,
        end: chEnd,
        isHyphenSplit: (mode === "english" && ch === "-"),
        isBracketed: false,
        isEscaped: false
      });
      i += chLen;
    }

    flushToken();
    return units;
  }

  function tokenizeLyrics(rawText, mode) {
    var lyricMode = normalizeLyricMode(mode);
    var text = rawText || "";
    var slots = ["", "", "", "", "", "", "", ""];
    var isSpaceSlot = [false, false, false, false, false, false, false, false];
    var cellToRaw = new Array(8);
    for (var k = 0; k < 8; k++) cellToRaw[k] = null;
    var rawToCell = new Array(text.length + 1);
    var rawAssigned = new Array(text.length + 1);
    for (var r = 0; r <= text.length; r++) {
      rawToCell[r] = 0;
      rawAssigned[r] = false;
    }

    // Split on FIRST slash only (skip additional slashes while preserving raw offsets)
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
            rawAssigned[p] = true;
          }
        } else {
          ov.push(unit);
        }
      }
      return ov;
    }

    if (slashIdx === -1) {
      var allUnits = (lyricMode === "single")
        ? tokenizeStreamToUnits(text, 0, false)
        : tokenizeSpaceModeStream(text, 0, lyricMode, false);
      var ovAll = fillRange(allUnits, 0, 8);
      if (ovAll.length > 0) {
        overflow = true;
        overflowText = text.slice(ovAll[0].start);
        for (var p1 = ovAll[0].start; p1 <= text.length; p1++) {
          rawToCell[p1] = 7;
          rawAssigned[p1] = true;
        }
      } else if (allUnits.length > 0) {
        var lastEnd = allUnits[allUnits.length - 1].end;
        for (var p2 = lastEnd; p2 <= text.length; p2++) {
          rawToCell[p2] = Math.min(7, allUnits.length);
          rawAssigned[p2] = true;
        }
      }
      if (lyricMode !== "single") {
        var fillAll = 0;
        for (var ra = 0; ra <= text.length; ra++) {
          if (rawAssigned[ra]) fillAll = rawToCell[ra];
          else rawToCell[ra] = fillAll;
        }
      }
    } else {
      var firstStr = text.slice(0, slashIdx);
      var secondStr = text.slice(slashIdx + 1);
      var firstUnits = (lyricMode === "single")
        ? tokenizeStreamToUnits(firstStr, 0, false)
        : tokenizeSpaceModeStream(firstStr, 0, lyricMode, false);
      var secondUnits = (lyricMode === "single")
        ? tokenizeStreamToUnits(secondStr, slashIdx + 1, true)
        : tokenizeSpaceModeStream(secondStr, slashIdx + 1, lyricMode, true);
      var ovFirst = fillRange(firstUnits, 0, 4);
      if (ovFirst.length > 0) {
        overflow = true;
        firstHalfOverflow = true;
        for (var pf = ovFirst[0].start; pf < slashIdx; pf++) {
          rawToCell[pf] = 3;
          rawAssigned[pf] = true;
        }
      }
      if (lyricMode !== "single") {
        var fillFirst = 0;
        for (var rf = 0; rf < slashIdx; rf++) {
          if (rawAssigned[rf]) fillFirst = rawToCell[rf];
          else rawToCell[rf] = fillFirst;
        }
      }
      rawToCell[slashIdx] = Math.min(3, firstUnits.length);
      rawAssigned[slashIdx] = true;
      var ovSecond = fillRange(secondUnits, 4, 4);
      if (ovSecond.length > 0) {
        overflow = true;
        overflowText = text.slice(ovSecond[0].start);
        for (var p3 = ovSecond[0].start; p3 <= text.length; p3++) {
          rawToCell[p3] = 7;
          rawAssigned[p3] = true;
        }
      } else if (secondUnits.length > 0) {
        var end2 = secondUnits[secondUnits.length - 1].end;
        for (var p4 = end2; p4 <= text.length; p4++) {
          rawToCell[p4] = Math.min(7, 4 + secondUnits.length);
          rawAssigned[p4] = true;
        }
      }
      // Forward-fill unassigned positions (e.g., consecutive ignored slashes / spaces) from slot 4
      var fillCell = 4;
      for (var rs = slashIdx + 1; rs <= text.length; rs++) {
        if (rawAssigned[rs]) {
          fillCell = rawToCell[rs];
        } else {
          rawToCell[rs] = fillCell;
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

  function escapeEnglishMidHyphens(txt) {
    var firstNon = -1;
    var lastNon = -1;
    for (var i = 0; i < txt.length; i++) {
      if (txt[i] !== "-") {
        if (firstNon === -1) firstNon = i;
        lastNon = i;
      }
    }
    if (firstNon === -1 || firstNon === lastNon) return txt;
    return txt.slice(0, firstNon) +
      txt.slice(firstNon, lastNon + 1).replace(/-/g, "\\-") +
      txt.slice(lastNon + 1);
  }

  function encodeMultiSlot(txt, mode) {
    if (!txt) return "_";
    if (txt === "_" || txt === "＿") return "[" + txt + "]";
    if (/[ \u3000\t]/.test(txt)) {
      return "[" + txt.replace(/[\u3000\t]+/g, " ") + "]";
    }
    if (mode === "english") {
      return escapeEnglishMidHyphens(txt);
    }
    return txt;
  }

  function encodeSlotRange(arr, start, end, mode) {
    var lastNonEmpty = -1;
    for (var j = end; j >= start; j--) {
      if (arr[j] !== "") { lastNonEmpty = j; break; }
    }
    if (lastNonEmpty === -1) return "";
    var parts = [];
    for (var k = start; k <= lastNonEmpty; k++) {
      parts.push(encodeMultiSlot(arr[k], mode));
    }
    return parts.join(" ");
  }

  function slotsToEditableText(slots, mode, measureChords) {
    if (!slots || !slots.length) return "";
    var s = [];
    for (var i = 0; i < 8; i++) s.push(slots[i] || "");
    var m = normalizeLyricMode(mode);

    if (m === "single") {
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

    var isSplit = Array.isArray(measureChords) && measureChords.length === 2;
    var hasSecondHalf = false;
    for (var h = 4; h < 8; h++) {
      if (s[h] !== "") { hasSecondHalf = true; break; }
    }

    if (isSplit && hasSecondHalf) {
      var firstPart = encodeSlotRange(s, 0, 3, m);
      var secondPart = encodeSlotRange(s, 4, 7, m);
      return (firstPart ? firstPart + " " : "") + "/ " + secondPart;
    }
    return encodeSlotRange(s, 0, 7, m);
  }

  function lyricVisualWidth(txt) {
    if (!txt) return 0;
    var chars = Array.from(txt);
    var w = 0;
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var code = ch.codePointAt(0);
      if (ch === " ") {
        w += 0.35;
      } else if (code >= 0x41 && code <= 0x5A) {
        w += 0.65;
      } else if ((code >= 0x20 && code <= 0x7E) || (code >= 0xFF61 && code <= 0xFF9F)) {
        w += 0.55;
      } else {
        w += 1.0;
      }
    }
    return w;
  }

  function lyricLenClass(txt, mode) {
    if (!txt) return "";
    var m = normalizeLyricMode(mode);
    if (m === "single") {
      var n = Array.from(txt).length;
      if (n <= 1) return "";
      if (n === 2) return "len-2";
      if (n === 3) return "len-3";
      return "len-4";
    }
    var w = lyricVisualWidth(txt);
    if (w <= 1.25) return "";
    if (w <= 2.25) return "len-2";
    if (w <= 3.35) return "len-3";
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
    LYRIC_MODES: LYRIC_MODES,
    BUILTIN_STROKE_PRESETS: BUILTIN_STROKE_PRESETS,
    uid: uid,
    esc: esc,
    deepClone: deepClone,
    isSpecialChord: isSpecialChord,
    displayChordName: displayChordName,
    normalizeChordName: normalizeChordName,
    transposeChord: transposeChord,
    getPlayKey: getPlayKey,
    getEffectiveCapo: getEffectiveCapo,
    formatKeyLabel: formatKeyLabel,
    getEffectiveChord: getEffectiveChord,
    getPresetById: getPresetById,
    normalizeLyricMode: normalizeLyricMode,
    lyricModeLabel: lyricModeLabel,
    tokenizeLyrics: tokenizeLyrics,
    slotsToEditableText: slotsToEditableText,
    lyricVisualWidth: lyricVisualWidth,
    lyricLenClass: lyricLenClass,
    formatRelativeDays: formatRelativeDays
  };
})();
