/* =====================================================================
   ギター弾き語り練習帳 - js/auth.js
   Googleアカウントでのログイン（Firebase Authentication）。
   Firebaseを読み込めないときも、アプリ本体は今までどおり動く。
   ===================================================================== */
window.GC = window.GC || {};

(function () {
  var SDK_BASE = "https://www.gstatic.com/firebasejs/13.5.1/";

  var ed = window.GC.editor;

  // off: 未設定 / loading: 読み込み中 / ready: 利用可 / error: 読み込み失敗
  var status = "off";
  var user = null;
  var busy = false;
  var errorMessage = "";
  var sdk = null;
  var auth = null;
  var panelEl = null;

  function $(id) { return document.getElementById(id); }

  function init() {
    if (!window.GC_FIREBASE_CONFIG) return;
    $("btn-account").hidden = false;
    $("btn-account").addEventListener("click", openAccountModal);
    load();
  }

  // ログイン用の小窓は、タップ直後に開かないとブロックされやすいため、先に読み込んでおく
  function load() {
    status = "loading";
    render();
    Promise.all([
      import(SDK_BASE + "firebase-app.js"),
      import(SDK_BASE + "firebase-auth.js")
    ]).then(function (mods) {
      sdk = mods[1];
      auth = sdk.getAuth(mods[0].initializeApp(window.GC_FIREBASE_CONFIG));
      auth.languageCode = "ja";
      sdk.onAuthStateChanged(auth, function (nextUser) {
        user = nextUser;
        status = "ready";
        render();
      });
    }).catch(function (e) {
      console.error("Firebaseの読み込みに失敗:", e);
      status = "error";
      render();
    });
  }

  function signIn() {
    if (busy || status !== "ready") return;
    errorMessage = "";
    var provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    var pending = sdk.signInWithPopup(auth, provider);
    busy = true;
    render();
    pending.then(function () {
      ed.toast("ログインしました");
    }).catch(function (e) {
      errorMessage = describeError(e);
    }).then(finish);
  }

  function signOut() {
    if (busy || status !== "ready") return;
    errorMessage = "";
    busy = true;
    render();
    sdk.signOut(auth).then(function () {
      ed.toast("ログアウトしました");
    }).catch(function (e) {
      errorMessage = describeError(e);
    }).then(finish);
  }

  function finish() {
    busy = false;
    render();
  }

  function describeError(e) {
    var code = (e && e.code) || "unknown";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return "ログインが途中で閉じられました。";
    }
    if (code === "auth/popup-blocked") {
      return "ログイン用の小窓がブロックされました。ブラウザの設定でポップアップを許可してください。";
    }
    if (code === "auth/network-request-failed") {
      return "通信できませんでした。接続を確認して、もう一度お試しください。";
    }
    if (code === "auth/unauthorized-domain") {
      return "このページのドメインがFirebaseに登録されていません（Authorized domains）。";
    }
    return "ログインの処理に失敗しました（" + code + "）。";
  }

  function openAccountModal() {
    panelEl = document.createElement("div");
    panelEl.className = "account-panel";
    render();
    ed.openModal("アカウント", panelEl, [
      { label: "閉じる", cls: "btn-ghost btn-sm", onClick: ed.closeModal }
    ], "modal-sm", function () {
      panelEl = null;
      errorMessage = "";
    });
  }

  function addText(text, cls) {
    var p = document.createElement("p");
    p.textContent = text;
    if (cls) p.className = cls;
    panelEl.appendChild(p);
  }

  function addButton(label, cls, onClick) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-sm " + cls;
    btn.textContent = label;
    btn.disabled = busy;
    btn.addEventListener("click", onClick);
    panelEl.appendChild(btn);
  }

  function render() {
    $("btn-account").textContent = user ? "ログイン中" : "ログイン";
    if (!panelEl) return;

    panelEl.innerHTML = "";
    if (status === "loading") {
      addText("準備しています…");
    } else if (status === "error") {
      addText("ログイン機能を読み込めませんでした。通信状態を確認して、ページを再読み込みしてください。", "account-error");
    } else if (user) {
      addText("ログイン中: " + (user.email || user.displayName || ""));
      addButton("ログアウト", "btn-outline", signOut);
    } else {
      addText("Googleアカウントでログインします。");
      addButton("Googleでログイン", "btn-primary", signIn);
    }
    if (errorMessage) addText(errorMessage, "account-error");
    addText("データの同期は準備中です。曲は今までどおり、この端末だけに保存されます。", "account-note");
  }

  window.GC.auth = { init: init };
})();
