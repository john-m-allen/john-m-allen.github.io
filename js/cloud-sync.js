/* Root Game Picker — Optional Google SSO & Google Drive appDataFolder Cloud Backup/Restore
 * Offline-first, zero external JS SDKs, zero popups (full-page OAuth 2.0 implicit redirect flow).
 */
(function (root) {
  'use strict';

  // ---- SINGLE PLACEHOLDER CONFIG (Replace with your Google Cloud OAuth 2.0 Web Client ID) ----
  var GOOGLE_CLIENT_ID = '889702864853-rc008k5b120iillkbf67b8pbf7v4ad0k.apps.googleusercontent.com';
  var REDIRECT_URI = (typeof window !== 'undefined' && window.location && window.location.origin)
    ? window.location.origin + '/'
    : '/';

  var OAUTH_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  var DRIVE_FILE_NAME = 'games-hub-saves-v1.json';
  var DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
  var DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
  var OAUTH_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
  var OAUTH_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

  var SESSION_KEY = 'games_hub_sync_session_v1';
  var STATE_KEY = 'games_hub_sync_oauth_state_v1';
  var HINT_KEY = 'games_hub_sync_hint_v1';
  var SCHEMA_VERSION = 1;

  var Tracker = (typeof window !== 'undefined' && window.GamesHubSaveTracker)
    ? window.GamesHubSaveTracker
    : (typeof require === 'function' ? require('../shared/save-tracker.js') : null);

  var GAME_SAVE_REGISTRY = Tracker ? Tracker.GAME_SAVE_REGISTRY : {};
  var META_KEY = Tracker ? Tracker.META_KEY : 'games_hub_sync_meta_v1';

  function isConfiguredClientId(id) {
    var s = String(id || '').trim();
    return s.length > 10 && s.indexOf('REPLACE_WITH_YOUR_') !== 0;
  }

  function computeHash(keysMap) {
    if (Tracker && Tracker.computeHash) return Tracker.computeHash(keysMap);
    var keys = Object.keys(keysMap || {}).sort();
    var h = 0x811c9dc5;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = keysMap[k];
      if (v === null || v === undefined) continue;
      var str = k + '=' + String(v) + '\n';
      for (var j = 0; j < str.length; j++) {
        h ^= str.charCodeAt(j);
        h = Math.imul(h, 0x01000193);
      }
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  // Build local backup envelope from localStorage + reconciled meta.
  function buildLocalEnvelope(storage, nowMs) {
    var meta = Tracker ? Tracker.reconcileMeta(storage, null, null, nowMs) : {};
    var games = {};
    Object.keys(GAME_SAVE_REGISTRY).forEach(function (gameId) {
      var keysMap = Tracker ? Tracker.readGameCoreKeys(storage, gameId) : {};
      var m = meta[gameId] || { updatedAt: 0, hash: computeHash(keysMap) };
      games[gameId] = {
        updatedAt: typeof m.updatedAt === 'number' && isFinite(m.updatedAt) ? m.updatedAt : 0,
        hash: computeHash(keysMap),
        keys: keysMap,
      };
    });
    return {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: new Date(typeof nowMs === 'number' ? nowMs : Date.now()).toISOString(),
      games: games,
    };
  }

  // Pure per-game timestamp-wins merge between local and remote envelopes.
  function mergeEnvelopes(localEnv, remoteEnv, nowMs) {
    var localGames = (localEnv && localEnv.games) || {};
    var remoteGames = (remoteEnv && remoteEnv.games) || {};
    var allIds = {};
    Object.keys(localGames).forEach(function (id) { allIds[id] = true; });
    Object.keys(remoteGames).forEach(function (id) { allIds[id] = true; });

    var mergedGames = {};
    var applyRemoteGameIds = [];
    var shouldUpload = false;

    Object.keys(allIds).sort().forEach(function (gameId) {
      var loc = localGames[gameId];
      var rem = remoteGames[gameId];

      var locTs = loc && typeof loc.updatedAt === 'number' ? loc.updatedAt : 0;
      var remTs = rem && typeof rem.updatedAt === 'number' ? rem.updatedAt : 0;
      var locKeys = (loc && loc.keys) || {};
      var remKeys = (rem && rem.keys) || {};
      var locHasData = Object.keys(locKeys).length > 0;
      var remHasData = Object.keys(remKeys).length > 0;
      var locHash = (loc && loc.hash) || computeHash(locKeys);
      var remHash = (rem && rem.hash) || computeHash(remKeys);

      if (!rem) {
        mergedGames[gameId] = { updatedAt: locTs, hash: locHash, keys: Object.assign({}, locKeys) };
        if (locHasData) shouldUpload = true;
        return;
      }
      if (!loc) {
        mergedGames[gameId] = { updatedAt: remTs, hash: remHash, keys: Object.assign({}, remKeys) };
        if (remHasData) applyRemoteGameIds.push(gameId);
        return;
      }

      if (locTs === remTs && locHash === remHash) {
        mergedGames[gameId] = { updatedAt: locTs, hash: locHash, keys: Object.assign({}, locKeys) };
        return;
      }

      if (remTs > locTs) {
        mergedGames[gameId] = { updatedAt: remTs, hash: remHash, keys: Object.assign({}, remKeys) };
        applyRemoteGameIds.push(gameId);
      } else {
        mergedGames[gameId] = { updatedAt: locTs, hash: locHash, keys: Object.assign({}, locKeys) };
        if (locHasData || remHash !== locHash) shouldUpload = true;
      }
    });

    if (!remoteEnv) shouldUpload = true;

    return {
      mergedEnvelope: {
        schemaVersion: SCHEMA_VERSION,
        updatedAt: new Date(typeof nowMs === 'number' ? nowMs : Date.now()).toISOString(),
        games: mergedGames,
      },
      applyRemoteGameIds: applyRemoteGameIds,
      shouldUpload: shouldUpload,
    };
  }

  // Write newer remote game saves straight into localStorage without triggering recursive tracker writes.
  function applyRemoteGamesToStorage(storage, mergedEnvelope, gameIds) {
    if (!storage || !mergedEnvelope || !gameIds || !gameIds.length) return;
    var proto = typeof Storage !== 'undefined' ? Storage.prototype : null;
    var rawSet = (proto && proto.__gamesHubRawSetItem) ? proto.__gamesHubRawSetItem : storage.setItem;
    var rawRemove = (proto && proto.__gamesHubRawRemoveItem) ? proto.__gamesHubRawRemoveItem : storage.removeItem;
    var rawGet = (proto && proto.__gamesHubRawGetItem) ? proto.__gamesHubRawGetItem : storage.getItem;

    var meta = Tracker ? Tracker.loadMeta(storage, rawGet) : {};
    gameIds.forEach(function (gameId) {
      var entry = mergedEnvelope.games[gameId];
      var def = GAME_SAVE_REGISTRY[gameId];
      if (!entry || !def) return;
      var newKeys = entry.keys || {};
      def.coreKeys.forEach(function (k) {
        try {
          if (Object.prototype.hasOwnProperty.call(newKeys, k)) {
            rawSet.call(storage, k, String(newKeys[k]));
          } else {
            rawRemove.call(storage, k);
          }
        } catch (_err) {
          // Ignore storage error
        }
      });
      meta[gameId] = { updatedAt: entry.updatedAt || 0, hash: entry.hash || computeHash(newKeys) };
    });

    try {
      rawSet.call(storage, META_KEY, JSON.stringify(meta));
    } catch (_err) {
      // Ignore quota error
    }
  }

  function makeRandomState() {
    var arr = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
    } else {
      for (var i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    var out = '';
    for (var j = 0; j < arr.length; j++) out += arr[j].toString(16).padStart(2, '0');
    return out;
  }

  function loadSession() {
    try {
      var raw = window.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      return (s && s.accessToken && typeof s.expiresAt === 'number') ? s : null;
    } catch (_err) {
      return null;
    }
  }

  function saveSession(session) {
    try {
      if (!session) window.sessionStorage.removeItem(SESSION_KEY);
      else window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (_err) {}
  }

  function loadHint() {
    try {
      var raw = window.localStorage.getItem(HINT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_err) {
      return null;
    }
  }

  function saveHint(hint) {
    try {
      if (!hint) window.localStorage.removeItem(HINT_KEY);
      else window.localStorage.setItem(HINT_KEY, JSON.stringify(hint));
    } catch (_err) {}
  }

  function isSessionValid(session) {
    return Boolean(session && session.accessToken && Date.now() < session.expiresAt - 60000);
  }

  function consumeOAuthRedirect() {
    if (typeof window === 'undefined' || !window.location || !window.location.hash) return null;
    var hash = window.location.hash.replace(/^#/, '');
    if (hash.indexOf('access_token=') < 0 && hash.indexOf('error=') < 0) return null;

    var params = new URLSearchParams(hash);
    // Immediately strip token/error from address bar!
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (_err) {}

    var expectedState = '';
    try {
      expectedState = window.sessionStorage.getItem(STATE_KEY) || '';
      window.sessionStorage.removeItem(STATE_KEY);
    } catch (_err) {}

    var gotState = params.get('state') || '';
    if (!expectedState || gotState !== expectedState) {
      return { ok: false, error: 'state_mismatch' };
    }

    var errParam = params.get('error');
    if (errParam) {
      return { ok: false, error: errParam };
    }

    var accessToken = params.get('access_token');
    var expiresIn = Number(params.get('expires_in') || '3600');
    if (!accessToken) {
      return { ok: false, error: 'missing_token' };
    }

    var session = {
      accessToken: accessToken,
      expiresAt: Date.now() + Math.max(60, expiresIn) * 1000,
      signedInAt: Date.now(),
    };
    saveSession(session);
    saveHint({ connected: true, lastConnectedAt: Date.now(), lastSyncedAt: null });
    return { ok: true, session: session };
  }

  function startSignIn() {
    if (!isConfiguredClientId(GOOGLE_CLIENT_ID)) return false;
    var state = makeRandomState();
    try {
      window.sessionStorage.setItem(STATE_KEY, state);
    } catch (_err) {}

    var query = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'token',
      scope: OAUTH_SCOPE,
      include_granted_scopes: 'true',
      prompt: 'select_account',
      state: state,
    });
    window.location.assign(OAUTH_AUTH_URL + '?' + query.toString());
    return true;
  }

  function signOut(onDone) {
    var session = loadSession();
    saveSession(null);
    saveHint(null);
    if (session && session.accessToken && typeof fetch === 'function') {
      fetch(OAUTH_REVOKE_URL + '?token=' + encodeURIComponent(session.accessToken), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }).catch(function () {}).finally(function () {
        if (typeof onDone === 'function') onDone();
      });
    } else if (typeof onDone === 'function') {
      onDone();
    }
  }

  async function findDriveFileId(accessToken) {
    var q = "name = '" + DRIVE_FILE_NAME + "' and trashed = false";
    var url = DRIVE_API_BASE + '/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=' + encodeURIComponent(q);
    var res = await fetch(url, {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
    if (res.status === 401) throw Object.assign(new Error('unauthorized'), { status: 401 });
    if (!res.ok) throw new Error('drive_list_failed_' + res.status);
    var data = await res.json();
    return (data && data.files && data.files[0]) ? data.files[0].id : null;
  }

  async function downloadDriveEnvelope(accessToken, fileId) {
    var url = DRIVE_API_BASE + '/files/' + encodeURIComponent(fileId) + '?alt=media';
    var res = await fetch(url, {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
    if (res.status === 401) throw Object.assign(new Error('unauthorized'), { status: 401 });
    if (!res.ok) throw new Error('drive_get_failed_' + res.status);
    return await res.json();
  }

  async function uploadDriveEnvelope(accessToken, fileId, envelope) {
    var boundary = '-------gameshubsync' + Date.now();
    var metadata = fileId
      ? { mimeType: 'application/json' }
      : { name: DRIVE_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };
    var body =
      '--' + boundary + '\r\n' +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) + '\r\n' +
      '--' + boundary + '\r\n' +
      'Content-Type: application/json\r\n\r\n' +
      JSON.stringify(envelope) + '\r\n' +
      '--' + boundary + '--';

    var url = fileId
      ? DRIVE_UPLOAD_BASE + '/files/' + encodeURIComponent(fileId) + '?uploadType=multipart&fields=id,modifiedTime'
      : DRIVE_UPLOAD_BASE + '/files?uploadType=multipart&fields=id,modifiedTime';

    var res = await fetch(url, {
      method: fileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'multipart/related; boundary=' + boundary,
      },
      body: body,
    });
    if (res.status === 401) throw Object.assign(new Error('unauthorized'), { status: 401 });
    if (!res.ok) throw new Error('drive_upload_failed_' + res.status);
    return await res.json();
  }

  async function syncNow() {
    var session = loadSession();
    if (!isSessionValid(session)) {
      return { ok: false, reason: 'auth_required' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, reason: 'offline' };
    }

    var localEnv = buildLocalEnvelope(window.localStorage, Date.now());
    try {
      var fileId = await findDriveFileId(session.accessToken);
      var remoteEnv = null;
      if (fileId) {
        try {
          remoteEnv = await downloadDriveEnvelope(session.accessToken, fileId);
        } catch (err) {
          if (err && err.status === 401) throw err;
          remoteEnv = null;
        }
      }

      var merged = mergeEnvelopes(localEnv, remoteEnv, Date.now());
      if (merged.applyRemoteGameIds.length > 0) {
        applyRemoteGamesToStorage(window.localStorage, merged.mergedEnvelope, merged.applyRemoteGameIds);
      }
      if (merged.shouldUpload || !fileId) {
        await uploadDriveEnvelope(session.accessToken, fileId, merged.mergedEnvelope);
      }

      var hint = loadHint() || { connected: true };
      hint.lastSyncedAt = Date.now();
      saveHint(hint);

      return {
        ok: true,
        updatedLocal: merged.applyRemoteGameIds.length,
        uploaded: Boolean(merged.shouldUpload || !fileId),
        lastSyncedAt: hint.lastSyncedAt,
      };
    } catch (err) {
      if (err && err.status === 401) {
        saveSession(null);
        return { ok: false, reason: 'auth_expired' };
      }
      return { ok: false, reason: 'network_error' };
    }
  }

  function formatRelativeTime(ts) {
    if (!ts) return 'Not synced yet';
    var diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 1) return 'Synced just now';
    if (diffMin < 60) return 'Synced ' + diffMin + 'm ago';
    var diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return 'Synced ' + diffHr + 'h ago';
    return 'Synced ' + Math.floor(diffHr / 24) + 'd ago';
  }

  function mountUi() {
    if (typeof document === 'undefined') return;
    var rootEl = document.getElementById('hub-cloud-sync');
    if (!rootEl) return;

    var statusEl = rootEl.querySelector('[data-sync-status]');
    var noteEl = rootEl.querySelector('[data-sync-note]');
    var btnSignIn = rootEl.querySelector('[data-sync-signin]');
    var btnSync = rootEl.querySelector('[data-sync-now]');
    var btnSignOut = rootEl.querySelector('[data-sync-signout]');

    var configured = isConfiguredClientId(GOOGLE_CLIENT_ID);
    var syncing = false;
    var lastStatus = '';

    function render(customNote) {
      var session = loadSession();
      var hint = loadHint();
      var valid = isSessionValid(session);
      var needsReconnect = Boolean(hint && hint.connected && !valid);
      var isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

      if (!configured) {
        statusEl.textContent = 'Local saves only';
        statusEl.className = 'sync-badge is-local';
        btnSignIn.classList.remove('hidden');
        btnSignIn.disabled = true;
        btnSignIn.textContent = 'Sign in with Google';
        btnSync.classList.add('hidden');
        btnSignOut.classList.add('hidden');
        noteEl.textContent = 'Setup hint: replace GOOGLE_CLIENT_ID in js/cloud-sync.js to enable Drive backup.';
        noteEl.classList.remove('hidden');
        return;
      }

      if (valid) {
        statusEl.textContent = syncing ? 'Syncing...' : (isOffline ? 'Offline (local)' : (lastStatus || formatRelativeTime(hint && hint.lastSyncedAt)));
        statusEl.className = 'sync-badge ' + (isOffline ? 'is-local' : 'is-connected');
        btnSignIn.classList.add('hidden');
        btnSync.classList.remove('hidden');
        btnSync.disabled = syncing || isOffline;
        btnSignOut.classList.remove('hidden');
        noteEl.textContent = customNote || 'Backups stay private in your Google Drive app folder.';
        noteEl.classList.toggle('hidden', !noteEl.textContent);
      } else if (needsReconnect) {
        statusEl.textContent = 'Reconnect needed';
        statusEl.className = 'sync-badge is-warn';
        btnSignIn.classList.remove('hidden');
        btnSignIn.disabled = isOffline;
        btnSignIn.textContent = 'Reconnect Cloud Sync';
        btnSync.classList.add('hidden');
        btnSignOut.classList.remove('hidden');
        noteEl.textContent = customNote || 'Session expired. Your local game saves are safe.';
        noteEl.classList.remove('hidden');
      } else {
        statusEl.textContent = 'Local saves only';
        statusEl.className = 'sync-badge is-local';
        btnSignIn.classList.remove('hidden');
        btnSignIn.disabled = isOffline;
        btnSignIn.textContent = 'Sign in with Google';
        btnSync.classList.add('hidden');
        btnSignOut.classList.add('hidden');
        noteEl.textContent = customNote || 'Optional: back up game progress to Google Drive.';
        noteEl.classList.toggle('hidden', !noteEl.textContent);
      }
    }

    async function runSync() {
      if (syncing) return;
      syncing = true;
      render();
      var res = await syncNow();
      syncing = false;
      if (res.ok) {
        lastStatus = res.updatedLocal > 0
          ? 'Restored ' + res.updatedLocal + ' game' + (res.updatedLocal > 1 ? 's' : '')
          : 'Backed up just now';
        render('All saves are backed up privately.');
      } else if (res.reason === 'auth_expired' || res.reason === 'auth_required') {
        lastStatus = '';
        render('Reconnect Cloud Sync to keep backing up.');
      } else if (res.reason === 'offline') {
        lastStatus = 'Offline (local)';
        render('Playing offline — local saves are safe.');
      } else {
        lastStatus = 'Sync paused';
        render('Could not reach Google Drive. Local saves are safe.');
      }
    }

    btnSignIn.addEventListener('click', function () {
      if (!configured) return;
      startSignIn();
    });
    btnSync.addEventListener('click', function () {
      runSync();
    });
    btnSignOut.addEventListener('click', function () {
      lastStatus = '';
      signOut(function () {
        render('Signed out. Local saves kept on this device.');
      });
    });

    window.addEventListener('online', function () { render(); });
    window.addEventListener('offline', function () { render(); });

    // Reconcile any pre-existing localStorage saves cleanly on hub load
    if (Tracker) {
      try { Tracker.reconcileMeta(window.localStorage); } catch (_err) {}
    }

    // Handle OAuth implicit redirect return (never auto-redirects!)
    var redirectRes = consumeOAuthRedirect();
    if (redirectRes && redirectRes.ok) {
      render('Signed in! Backing up saves...');
      runSync();
    } else if (redirectRes && !redirectRes.ok) {
      render('Sign-in was cancelled. Local saves are safe.');
    } else {
      render();
      if (isSessionValid(loadSession()) && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        runSync();
      }
    }
  }

  var api = {
    GOOGLE_CLIENT_ID: GOOGLE_CLIENT_ID,
    REDIRECT_URI: REDIRECT_URI,
    DRIVE_FILE_NAME: DRIVE_FILE_NAME,
    GAME_SAVE_REGISTRY: GAME_SAVE_REGISTRY,
    isConfiguredClientId: isConfiguredClientId,
    computeHash: computeHash,
    buildLocalEnvelope: buildLocalEnvelope,
    mergeEnvelopes: mergeEnvelopes,
    applyRemoteGamesToStorage: applyRemoteGamesToStorage,
    syncNow: syncNow,
    mountUi: mountUi,
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountUi);
    } else {
      mountUi();
    }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.GamesHubCloudSync = api;
})(typeof window !== 'undefined' ? window : globalThis);
