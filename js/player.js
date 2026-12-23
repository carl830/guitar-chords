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
  var metronomeEnabled = false;
  var metronomeVolume = 0.7;      // 0.0 .. 1.0
  var metronomeSubdiv = "4";      // "4" | "8" | "16"
  var metronomeAccent = true;
  var metronomeCountInOnly = false;
  var loopGapBeats = 0; // ループ間の待機拍数（0〜16拍、0.5拍刻み）
  var isLoopWaiting = false;
  var loopGapTicksLeft = 0;
  var loopGapTotalTicks = 0;
  var audioCtx = null;

  var timerId = null;
  var nextTickTime = 0;
  var wakeLock = null;

  function ensureAudioCtx() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  // kind: "accent" | "beat" | "sub8" | "sub16"
  function playClick(kind, duringCountIn) {
    if (!metronomeEnabled) return;
    if (metronomeCountInOnly && !duringCountIn) return;
    if (metronomeVolume <= 0) return;
    var ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var freq = 860;
      var baseGain = 0.5;
      var dur = 0.045;

      if (kind === "accent" && metronomeAccent) {
        freq = 1280;
        baseGain = 0.75;
        dur = 0.05;
      } else if (kind === "sub8") {
        freq = 640;
        baseGain = 0.3;
        dur = 0.032;
      } else if (kind === "sub16") {
        freq = 520;
        baseGain = 0.2;
        dur = 0.025;
      }

      var vol = baseGain * metronomeVolume;
      if (vol <= 0.001) return;

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch (e) {}
  }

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
    var nextFlatForBlock = getNextFlatIdx(curFlatIdx);
    var nextBlockId = (nextFlatForBlock >= 0) ? flat[nextFlatForBlock].blockId : null;

    return {
      isPlaying: isPlaying,
      isCountingIn: isCountingIn || isLoopWaiting,
      countInLeft: isLoopWaiting ? Math.ceil(loopGapTicksLeft / 4) : countInLeft,
      flatIdx: curFlatIdx,
      secIdx: item.secIdx,
      mIdx: item.mIdx,
      secName: item.secName,
      capo: item.capo,
      bpm: item.bpm,
      speed: speed,
      loopSecIdx: loopSecIdx,
      blockId: item.blockId,
      nextBlockId: nextBlockId,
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
        playClick(countInLeft === 4 ? "accent" : "beat", true);
        nextTickTime = performance.now() + (getTickMs() * 4);
        scheduleNext();
      }
      return;
    }

    if (isLoopWaiting) {
      if (loopGapTicksLeft <= 0) {
        isLoopWaiting = false;
        loopGapTotalTicks = 0;
        callbacks.onCountIn(0);
      } else {
        var elapsed = loopGapTotalTicks - loopGapTicksLeft;
        if (elapsed % 4 === 0) {
          var dispBeat = Math.ceil(loopGapTicksLeft / 4);
          callbacks.onCountIn(dispBeat);
          playClick(elapsed === 0 ? "accent" : "beat", true);
          emitUpdate(elapsed === 0);
        }
        loopGapTicksLeft--;
        nextTickTime += getTickMs();
        if (nextTickTime < performance.now() - 200) {
          nextTickTime = performance.now() + getTickMs();
        }
        scheduleNext();
        return;
      }
    }

    if (curTick % 4 === 0) {
      playClick(curTick === 0 ? "accent" : "beat", false);
    } else if (curTick % 4 === 2) {
      if (metronomeSubdiv === "8" || metronomeSubdiv === "16") {
        playClick("sub8", false);
      }
    } else if (metronomeSubdiv === "16") {
      playClick("sub16", false);
    }

    var shouldScroll = (curTick === 0 || curTick === 8);
    emitUpdate(shouldScroll);

    // Advance 1 tick
    curTick++;
    if (curTick >= 16) {
      curTick = 0;
      var prevFlatIdx = curFlatIdx;
      var nxt = getNextFlatIdx(prevFlatIdx);
      if (nxt < 0) {
        pause();
        curFlatIdx = 0;
        curTick = 0;
        emitUpdate(true);
        return;
      }
      var isLoopWrap = (loopSecIdx !== null && flat[prevFlatIdx] && flat[prevFlatIdx].secIdx === loopSecIdx && nxt <= prevFlatIdx);
      curFlatIdx = nxt;
      if (isLoopWrap && loopGapBeats > 0) {
        isLoopWaiting = true;
        loopGapTotalTicks = Math.round(loopGapBeats * 4);
        loopGapTicksLeft = loopGapTotalTicks;
      }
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
    isLoopWaiting = false;
    loopGapTicksLeft = 0;
    loopGapTotalTicks = 0;
    requestWakeLock();
    callbacks.onStatus({ isPlaying: true, loopSecIdx: loopSecIdx });

    if (metronomeEnabled) ensureAudioCtx();
    if (countInEnabled) {
      isCountingIn = true;
      countInLeft = 4;
      callbacks.onCountIn(4);
      playClick("accent", true);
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
    isLoopWaiting = false;
    loopGapTicksLeft = 0;
    loopGapTotalTicks = 0;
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
    if (isLoopWaiting) {
      isLoopWaiting = false;
      loopGapTicksLeft = 0;
      loopGapTotalTicks = 0;
      callbacks.onCountIn(0);
    }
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
    if (isLoopWaiting) {
      isLoopWaiting = false;
      loopGapTicksLeft = 0;
      loopGapTotalTicks = 0;
      callbacks.onCountIn(0);
    }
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

  function setMetronome(enabled) {
    metronomeEnabled = !!enabled;
    if (metronomeEnabled) ensureAudioCtx();
  }

  function setMetronomeVolume(vol) {
    var v = parseFloat(vol);
    metronomeVolume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7;
  }

  function setMetronomeSubdiv(subdiv) {
    var s = String(subdiv || "4");
    metronomeSubdiv = (s === "8" || s === "16") ? s : "4";
  }

  function setMetronomeAccent(enabled) {
    metronomeAccent = !!enabled;
  }

  function setMetronomeCountInOnly(enabled) {
    metronomeCountInOnly = !!enabled;
  }

  function setLoopGapBeats(beats) {
    var b = parseFloat(beats);
    loopGapBeats = Number.isFinite(b) ? Math.min(16, Math.max(0, Math.round(b * 2) / 2)) : 0;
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
    setMetronome: setMetronome,
    setMetronomeVolume: setMetronomeVolume,
    setMetronomeSubdiv: setMetronomeSubdiv,
    setMetronomeAccent: setMetronomeAccent,
    setMetronomeCountInOnly: setMetronomeCountInOnly,
    setLoopGapBeats: setLoopGapBeats,
    getState: getState,
    refreshBpm: refreshBpm
  };
})();
