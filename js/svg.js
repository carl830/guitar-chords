/* =====================================================================
   ギター弾き語り練習帳 - js/svg.js
   Horizontal Guitar Chord Diagram SVG renderer matching user's design:
     - Left blue-grey vertical accent bar (#4A7B9D)
     - Bold black chord name at top
     - Thick black nut (baseFret=1) or thin bar + "Nfr" badge
     - 6 horizontal strings (TOP = 1弦 high e, BOTTOM = 6弦 low E)
     - 4 fret columns left -> right
     - Crisp black dots, hollow ○ (open), crisp × (mute), optional barre bar
   ===================================================================== */
window.GC = window.GC || {};

(function () {
  var u = window.GC.utils;
  var STRING_NAMES = ["e", "B", "G", "D", "A", "E"]; // top (1st) -> bottom (6th)
  var STRING_LABELS = ["①", "②", "③", "④", "⑤", "⑥"]; // 図の右側表示用

  function computeBaseFret(chordDef) {
    if (chordDef && chordDef.baseFret && chordDef.baseFret >= 1) {
      return chordDef.baseFret;
    }
    var frets = (chordDef && chordDef.frets) || [];
    var maxF = 0;
    var minPos = 99;
    for (var i = 0; i < frets.length; i++) {
      if (frets[i] > 0) {
        if (frets[i] > maxF) maxF = frets[i];
        if (frets[i] < minPos) minPos = frets[i];
      }
    }
    if (maxF <= 4) return 1;
    return minPos < 99 ? minPos : 1;
  }

  function renderChordSVG(chordName, chordDef, opts) {
    opts = opts || {};
    var showFretNums = opts.showFretNums !== false && !opts.mini;
    var showStringNames = !!opts.showStringNames && !opts.mini;
    var hideTitle = !!opts.hideTitle;

    // Special tokens
    if (!chordName || chordName === u.EMPTY) {
      return '<div class="chord-special-box is-empty">' + (opts.emptyLabel || "空白") + '</div>';
    }
    if (chordName === u.REST) {
      return '<div class="chord-special-box">休<span style="font-size:9px;font-weight:600;margin-top:1px;">N.C.</span></div>';
    }
    if (chordName === u.CONT) {
      return '<div class="chord-special-box is-cont">―</div>';
    }

    // Missing chord fallback
    if (!chordDef || !Array.isArray(chordDef.frets)) {
      return '<div class="chord-special-box" style="border-left-color:#dc2626;color:#b91c1c;background:#fee2e2;">' +
        '<span>' + u.esc(chordName) + '</span>' +
        '<span style="font-size:9px;font-weight:600;">未登録(?)</span></div>';
    }

    var baseFret = computeBaseFret(chordDef);
    var W = showStringNames ? 168 : 154;
    var topY = hideTitle ? 14 : 34;
    var gridX = 30;
    var fretW = 28;
    var gridW = fretW * 4; // 112
    var strGap = 15;
    var gridH = strGap * 5; // 75
    var bottomPad = showFretNums ? 18 : 8;
    var H = topY + gridH + bottomPad;

    var parts = [];
    parts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + u.esc(chordName) + '">');

    // Left vertical accent line (blue-grey)
    parts.push('<line x1="5" y1="6" x2="5" y2="' + (topY + gridH + 2) + '" stroke="var(--accent-bar, #4A7B9D)" stroke-width="2.6" stroke-linecap="round"/>');

    // Bold Chord Title
    if (!hideTitle) {
      var fontSize = chordName.length >= 6 ? 19 : (chordName.length >= 4 ? 22 : 25);
      parts.push('<text x="' + (gridX + gridW / 2) + '" y="24" text-anchor="middle" font-size="' + fontSize + '" font-weight="900" fill="var(--text, #111827)" font-family="-apple-system, Helvetica Neue, Arial, sans-serif">' + u.esc(chordName) + '</text>');
    }

    // baseFret indicator when shifted above fret 1
    if (baseFret > 1) {
      // 1弦に○や×が付くときは、記号と重ならないように少し上へずらす
      var frY = topY - (chordDef.frets[5] <= 0 ? 7 : 3);
      parts.push('<text x="' + (gridX - 2) + '" y="' + frY + '" text-anchor="end" font-size="10.5" font-weight="800" fill="var(--accent, #2f6f97)">' + baseFret + 'fr</text>');
    }

    // Horizontal strings (row 0 = 1弦e at top, row 5 = 6弦E at bottom)
    for (var s = 0; s < 6; s++) {
      var y = topY + s * strGap;
      parts.push('<line x1="' + gridX + '" y1="' + y + '" x2="' + (gridX + gridW) + '" y2="' + y + '" stroke="var(--text, #111827)" stroke-width="1.4"/>');
      if (showStringNames) {
        parts.push('<text x="' + (gridX + gridW + 7) + '" y="' + (y + 3.5) + '" font-size="10" font-weight="700" fill="var(--text-muted, #57606a)">' + STRING_LABELS[s] + '</text>');
      }
    }

    // Vertical fret lines (left line = nut when baseFret===1)
    for (var f = 0; f <= 4; f++) {
      var x = gridX + f * fretW;
      var sw = (f === 0 && baseFret === 1) ? 3.8 : 1.4;
      parts.push('<line x1="' + x + '" y1="' + topY + '" x2="' + x + '" y2="' + (topY + gridH) + '" stroke="var(--text, #111827)" stroke-width="' + sw + '" stroke-linecap="square"/>');
    }

    // Fret numbers below grid
    if (showFretNums) {
      for (var fn = 0; fn < 4; fn++) {
        var fx = gridX + fn * fretW + fretW / 2;
        parts.push('<text x="' + fx + '" y="' + (topY + gridH + 13) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--text-light, #8c959f)">' + (baseFret + fn) + '</text>');
      }
    }

    // Optional Barre bar (fromString & toString are 1..6, 6=low E, 1=high e)
    if (chordDef.barre && chordDef.barre.fret >= baseFret && chordDef.barre.fret <= baseFret + 3) {
      var bCol = chordDef.barre.fret - baseFret;
      var bx = gridX + bCol * fretW + fretW / 2;
      var rowA = chordDef.barre.fromString - 1;
      var rowB = chordDef.barre.toString - 1;
      var yMin = topY + Math.min(rowA, rowB) * strGap;
      var yMax = topY + Math.max(rowA, rowB) * strGap;
      parts.push('<rect x="' + (bx - 6.5) + '" y="' + (yMin - 6.5) + '" width="13" height="' + (yMax - yMin + 13) + '" rx="6.5" fill="var(--text, #111827)"/>');
    }

    // Notes: chordDef.frets is [6弦E, 5弦A, 4弦D, 3弦G, 2弦B, 1弦e]
    for (var row = 0; row < 6; row++) {
      var strIdx = 5 - row; // row 0 -> frets[5] (1弦e)
      var fretVal = chordDef.frets[strIdx];
      var sy = topY + row * strGap;

      if (fretVal === -1 || fretVal === "x" || fretVal === "X") {
        // Crisp X on left
        var cx = 18;
        parts.push('<line x1="' + (cx - 4.5) + '" y1="' + (sy - 4.5) + '" x2="' + (cx + 4.5) + '" y2="' + (sy + 4.5) + '" stroke="var(--text, #111827)" stroke-width="1.8" stroke-linecap="round"/>');
        parts.push('<line x1="' + (cx + 4.5) + '" y1="' + (sy - 4.5) + '" x2="' + (cx - 4.5) + '" y2="' + (sy + 4.5) + '" stroke="var(--text, #111827)" stroke-width="1.8" stroke-linecap="round"/>');
      } else if (fretVal === 0) {
        // Hollow circle ○ on left
        parts.push('<circle cx="18" cy="' + sy + '" r="5" fill="none" stroke="var(--text, #111827)" stroke-width="1.8"/>');
      } else if (typeof fretVal === "number" && fretVal > 0) {
        var col = fretVal - baseFret;
        if (col >= 0 && col < 4) {
          var dx = gridX + col * fretW + fretW / 2;
          parts.push('<circle cx="' + dx + '" cy="' + sy + '" r="6.8" fill="var(--text, #111827)"/>');
        }
      }
    }

    parts.push('</svg>');
    return parts.join("");
  }

  window.GC.svg = {
    renderChordSVG: renderChordSVG,
    computeBaseFret: computeBaseFret,
    STRING_NAMES: STRING_NAMES
  };
})();
