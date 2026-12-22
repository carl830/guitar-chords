/* =====================================================================
   ギター弾き語り練習帳 - js/player.js
   Pure silent tracking engine (ZERO Web Audio / ZERO sound output).
   16th-note internal resolution supports mixing 8-beat & 16-beat seamlessly.
   Includes 4-beat count-in, section loop, NOW/NEXT lookahead, wake lock.
   ===================================================================== */
window.GC = window.GC || {};

(function () {
  var u = window.GC.utils;

  var song = null;
  var flat = []; // [{ secIdx, mIdx, blockId, secName, capo, bpm, measure, isBlockEnd, nextBlockId, isLastInSong }]
  var curFlatIdx = 0;
  var curTick = 0; // 0..15 (16th note ticks per 4/4 measure)
  var isPlaying = false;
  var isCountingIn = false;
  var countInLeft = 0;
  var speed = 1;
  var loopSecIdx = null;
  var countInEnabled = true;

  var timerId = null;
  var nextTickTime = 0;
  var wakeLock = null;

  var callbacks = {
    onUpdate: function () {},
    onStatus: function () {},
    onCountIn: function () {}
  };

  function setCallbacks(cb) {
    callbacks = Object.assign({}, callbacks, cb || {});
  }

  function rebuildFlat() {
    flat = [];
    if (!song || !song.sections) return;
    var blockCounter = 0;
    for (var s = 0; s < song.sections.length; s++) {
      var sec = song.sections[s];
      var ms = sec.measures || [];
      for (var m = 0; m < ms.length; m++) {
        var blockIdxInSec = Math.floor(m / 4);
        var blockId = "blk_" + s + "_" + blockIdxInSec;
        var isBlockEnd = ((m % 4 === 3) || (m === ms.length - 1));
        flat.push({
          secIdx: s,
          mIdx: m,
          blockId: blockId,
          blockGlobalIdx: blockCounter + blockIdxInSec,
          secName: sec.name || ("セクション" + (s + 1)),
          capo: u.getEffectiveCapo(song, sec),
          bpm: (sec.bpm && sec.bpm >= 30) ? sec.bpm : (song.bpm || 100),
          measure: ms[m],
          isBlockEnd: isBlockEnd
        });
      }
      blockCounter += Math.ceil(ms.length / 4);
    }
    for (var i = 0; i < flat.length; i++) {
      flat[i].nextBlockId = (i + 1 < flat.length) ? flat[i + 1].blockId : null;
      flat[i].isLastInSong = (i === flat.length - 1);
    }
    if (curFlatIdx >= flat.length) curFlatIdx = 0;
  }

  function setSong(newSong, preservePos) {
    song = newSong;
    var prevSec = (!preservePos || !flat[curFlatIdx]) ? 0 : flat[curFlatIdx].secIdx;
    var prevM = (!preservePos || !flat[curFlatIdx]) ? 0 : flat[curFlatIdx].mIdx;
    rebuildFlat();
    if (preservePos) {
      var found = findFlatIndex(prevSec, prevM);
      curFlatIdx = found >= 0 ? found : 0;
    } else {
      curFlatIdx = 0;
      curTick = 0;
      loopSecIdx = null;
    }
    if (loopSecIdx !== null && (!song || !song.sections || loopSecIdx >= song.sections.length)) {
      loopSecIdx = null;
    }
    emitUpdate(false);
  }

  function findFlatIndex(secIdx, mIdx) {
    for (var i = 0; i < flat.length; i++) {
      if (flat[i].secIdx === secIdx && flat[i].mIdx === mIdx) return i;
    }
    return -1;
  }

  function findSectionStartFlatIdx(secIdx) {
    for (var i = 0; i < flat.length; i++) {
      if (flat[i].secIdx === secIdx) return i;
    }
    return 0;
  }

  function requestWakeLock() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request && !wakeLock) {
        navigator.wakeLock.request("screen").then(function (lock) {
          wakeLock = lock;
          lock.addEventListener("release", function () { wakeLock = null; });
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function releaseWakeLock() {
    try {
      if (wakeLock) {
        wakeLock.release().catch(function () {});
        wakeLock = null;
      }
    } catch (e) {}
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && isPlaying) {
      requestWakeLock();
    } else if (document.visibilityState !== "visible") {
      releaseWakeLock();
    }
  });

  function getNextFlatIdx(idx) {
    if (flat.length === 0) return -1;
    var cur = flat[idx];
    if (loopSecIdx !== null && cur && cur.secIdx === loopSecIdx) {
      if (idx + 1 < flat.length && flat[idx + 1].secIdx === loopSecIdx) {
        return idx + 1;
      }
      return findSectionStartFlatIdx(loopSecIdx);
    }
    if (idx + 1 < flat.length) return idx + 1;
    return -1;
  }

  function buildLookahead() {
    if (!flat.length) return null;
    var item = flat[curFlatIdx];
    var meas = item.measure;
    var isSplit = meas.chords && meas.chords.length === 2;
    var halfIdx = (isSplit && curTick >= 8) ? 1 : 0;
    var rawCur = (meas.chords && meas.chords[halfIdx]) || u.EMPTY;
    var effCur = rawCur === u.CONT ? u.getEffectiveChord(song, item.secIdx, item.mIdx, halfIdx) : rawCur;

    var seq = []; // upcoming chord transitions [{ chord, ticksFromNow, secIdx, capo, secName }]
    var remTicksInSlot = isSplit ? (halfIdx === 0 ? (8 - curTick) : (16 - curTick)) : (16 - curTick);

    if (isSplit && halfIdx === 0) {
      seq.push({
        chord: meas.chords[1] || u.EMPTY,
        ticksFromNow: remTicksInSlot,
        secIdx: item.secIdx,
        capo: item.capo,
        secName: item.secName
      });
    }

    var cursor = curFlatIdx;
    var accum = (isSplit && halfIdx === 0) ? (remTicksInSlot + 8) : remTicksInSlot;
    for (var step = 0; step < 3 && seq.length < 2; step++) {
      var nxt = getNextFlatIdx(cursor);
      if (nxt < 0) break;
      var ni = flat[nxt];
      var nc = ni.measure.chords || [u.EMPTY];
      seq.push({
        chord: nc[0] || u.EMPTY,
        ticksFromNow: accum,
        secIdx: ni.secIdx,
        capo: ni.capo,
        secName: ni.secName
      });
      if (nc.length === 2 && seq.length < 2) {
        seq.push({
          chord: nc[1] || u.EMPTY,
          ticksFromNow: accum + 8,
          secIdx: ni.secIdx,
          capo: ni.capo,
          secName: ni.secName
        });
      }
      accum += 16;
      cursor = nxt;
    }

    var nextInfo = seq[0] || null;
    var next2Info = seq[1] || null;
    var beatsUntil = Math.ceil(remTicksInSlot / 4);
    var res = (meas.stroke && meas.stroke.length === 16) ? 16 : 8;
    var strokeSlot = res === 16 ? curTick : Math.floor(curTick / 2);
    var lyricSlot = Math.floor(curTick / 2);

    var capoChange = null;
    var sectionChange = null;
    if (nextInfo && nextInfo.secIdx !== item.secIdx) {
      sectionChange = nextInfo.secName;
      if (nextInfo.capo !== item.capo) capoChange = nextInfo.capo;
    }

    // Should highlight next block & scroll smoothly during last 2 beats of 4-measure block
    var nearBlockEnd = item.isBlockEnd && curTick >= 8;

    return {
      isPlaying: isPlaying,
      isCountingIn: isCountingIn,
      countInLeft: countInLeft,
      flatIdx: curFlatIdx,
      secIdx: item.secIdx,
      mIdx: item.mIdx,
      secName: item.secName,
      capo: item.capo,
      bpm: item.bpm,
      speed: speed,
      loopSecIdx: loopSecIdx,
      blockId: item.blockId,
      nextBlockId: item.nextBlockId,
      nearBlockEnd: nearBlockEnd,
      tick: curTick,
      res: res,
      strokeSlot: strokeSlot,
      lyricSlot: lyricSlot,
      halfIdx: halfIdx,
      isSplit: isSplit,
      rawCurChord: rawCur,
      curChord: effCur,
      nextChord: nextInfo ? nextInfo.chord : null,
      next2Chord: next2Info ? next2Info.chord : null,
      beatsUntil: beatsUntil,
      capoChange: capoChange,
      sectionChange: sectionChange
    };
  }

  function emitUpdate(shouldScroll) {
    var st = buildLookahead();
    if (st) st.shouldScroll = !!shouldScroll;
    callbacks.onUpdate(st);
  }

  function getTickMs() {
    var bpm = (flat[curFlatIdx] && flat[curFlatIdx].bpm) || (song && song.bpm) || 100;
    var effBpm = Math.max(20, bpm * speed);
    // 1 beat = 4 ticks (16th notes)
    return (60000 / effBpm) / 4;
  }

  function scheduleNext() {
    if (!isPlaying) return;
    var now = performance.now();
    var delay = Math.max(4, nextTickTime - now);
    timerId = window.setTimeout(onTimerStep, delay);
  }

  function onTimerStep() {
    if (!isPlaying) return;

    if (isCountingIn) {
      countInLeft--;
      if (countInLeft <= 0) {
        isCountingIn = false;
        callbacks.onCountIn(0);
        // Emit tick 0 and immediately advance to tick 1 (avoids double-length first tick)
        nextTickTime = performance.now();
        onTimerStep();
      } else {
        callbacks.onCountIn(countInLeft);
        nextTickTime = performance.now() + (getTickMs() * 4);
        scheduleNext();
      }
      return;
    }

    var shouldScroll = (curTick === 0 || curTick === 8);
    emitUpdate(shouldScroll);

    // Advance 1 tick
    curTick++;
    if (curTick >= 16) {
      curTick = 0;
      var nxt = getNextFlatIdx(curFlatIdx);
      if (nxt < 0) {
        pause();
        curFlatIdx = 0;
        curTick = 0;
        emitUpdate(true);
        return;
      }
      curFlatIdx = nxt;
    }

    nextTickTime += getTickMs();
    if (nextTickTime < performance.now() - 200) {
      nextTickTime = performance.now() + getTickMs();
    }
    scheduleNext();
  }

  function play(secIdx, mIdx) {
    if (!flat.length) return;
    if (typeof secIdx === "number" && typeof mIdx === "number") {
      var fi = findFlatIndex(secIdx, mIdx);
      if (fi >= 0) { curFlatIdx = fi; curTick = 0; }
    }
    if (timerId) { window.clearTimeout(timerId); timerId = null; }
    isPlaying = true;
    requestWakeLock();
    callbacks.onStatus({ isPlaying: true, loopSecIdx: loopSecIdx });

    if (countInEnabled) {
      isCountingIn = true;
      countInLeft = 4;
      callbacks.onCountIn(4);
      emitUpdate(true);
      nextTickTime = performance.now() + (getTickMs() * 4);
      scheduleNext();
    } else {
      isCountingIn = false;
      callbacks.onCountIn(0);
      nextTickTime = performance.now();
      onTimerStep();
    }
  }

  function pause() {
    isPlaying = false;
    isCountingIn = false;
    if (timerId) { window.clearTimeout(timerId); timerId = null; }
    callbacks.onCountIn(0);
    releaseWakeLock();
    callbacks.onStatus({ isPlaying: false, loopSecIdx: loopSecIdx });
    emitUpdate(false);
  }

  function stop() {
    pause();
    curFlatIdx = (loopSecIdx !== null) ? findSectionStartFlatIdx(loopSecIdx) : 0;
    curTick = 0;
    emitUpdate(true);
  }

  function togglePlay() {
    if (isPlaying) pause();
    else play();
  }

  function jumpTo(secIdx, mIdx) {
    var fi = findFlatIndex(secIdx, mIdx);
    if (fi < 0) return;
    curFlatIdx = fi;
    curTick = 0;
    emitUpdate(true);
  }

  function setSpeed(mult) {
    speed = mult;
    emitUpdate(false);
  }

  function setLoopSection(secIdx) {
    loopSecIdx = (secIdx === null || secIdx === undefined) ? null : secIdx;
    if (loopSecIdx !== null && (!flat[curFlatIdx] || flat[curFlatIdx].secIdx !== loopSecIdx)) {
      curFlatIdx = findSectionStartFlatIdx(loopSecIdx);
      curTick = 0;
    }
    callbacks.onStatus({ isPlaying: isPlaying, loopSecIdx: loopSecIdx });
    emitUpdate(true);
  }

  function setCountIn(enabled) {
    countInEnabled = !!enabled;
  }

  function getState() {
    return buildLookahead();
  }

  function refreshBpm() {
    rebuildFlat();
    emitUpdate(false);
  }

  window.GC.player = {
    setCallbacks: setCallbacks,
    setSong: setSong,
    play: play,
    pause: pause,
    stop: stop,
    togglePlay: togglePlay,
    jumpTo: jumpTo,
    setSpeed: setSpeed,
    setLoopSection: setLoopSection,
    setCountIn: setCountIn,
    getState: getState,
    refreshBpm: refreshBpm
  };
})();
