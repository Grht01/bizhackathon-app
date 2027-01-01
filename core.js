// Shared pieces: storage, server calls, routing, dialogs. Written in old-style JavaScript on purpose,
// so it also runs in the browser that came with Android 6.
(function () {
  'use strict';
  var A = window.App = {};

  // ------------------------------------------------------------ small helpers
  A.esc = function (v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  A.$ = function (sel, root) { return (root || document).querySelector(sel); };
  A.all = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  A.find = function (list, fn) { for (var i = 0; i < list.length; i++) if (fn(list[i])) return list[i]; return null; };
  A.byId = function (list, id) { return A.find(list, function (x) { return x.id === id; }); };
  A.plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };
  A.inApp = /BizHackathonApp/.test(navigator.userAgent);
  A.safeLink = function (url) { return /^https?:\/\//i.test(url || '') ? url : ''; };

  // ------------------------------------------------------------ storage on this phone
  var memory = {};
  A.get = function (key) {
    try { var v = localStorage.getItem('bh:' + key); return v === null ? null : JSON.parse(v); } catch (e) { return memory[key] === undefined ? null : memory[key]; }
  };
  A.set = function (key, value) {
    memory[key] = value;
    try { if (value === null) localStorage.removeItem('bh:' + key); else localStorage.setItem('bh:' + key, JSON.stringify(value)); return true; } catch (e) { return false; }
  };

  // ------------------------------------------------------------ server calls
  // done(error, data). error.net: no connection. error.signedOut: the code was replaced. error.text: what to show.
  A.call = function (fn, args, done) {
    var x = new XMLHttpRequest(), over = false;
    function end(err, data) { if (!over) { over = true; done(err, data); } }
    x.open('POST', CONFIG.url + '/rest/v1/rpc/' + fn, true);
    x.timeout = 15000;
    x.setRequestHeader('Content-Type', 'application/json');
    x.setRequestHeader('apikey', CONFIG.key);
    x.onload = function () {
      var data = null;
      try { data = x.responseText ? JSON.parse(x.responseText) : null; } catch (e) { return end({ net: true, text: 'The server did not answer. Trying again soon.' }); }
      if (x.status >= 200 && x.status < 300) return end(null, data);
      if (x.status >= 500 || x.status === 429 || x.status === 408) return end({ net: true, text: 'The server is busy. Trying again soon.' });
      var msg = data && data.message || 'Something went wrong.';
      end({ signedOut: msg === 'NOT_SIGNED_IN', refused: data && data.code === '42501', text: A.plain(msg) });
    };
    x.onerror = x.ontimeout = x.onabort = function () { end({ net: true, text: 'No internet connection.' }); };
    x.send(JSON.stringify(args || {}));
  };
  // Database rules speak in codes. Turn the likely ones into words.
  A.plain = function (msg) {
    if (/website/i.test(msg) && /constraint/i.test(msg)) return 'A website link must start with http:// or https://';
    if (/duplicate key/i.test(msg)) return 'That name or number is already used.';
    if (/points/i.test(msg) && /constraint/i.test(msg)) return 'Points must be more than 0.';
    if (/constraint|invalid input syntax/i.test(msg)) return 'Some of this is missing or not in the right form. Check it and try again.';
    return msg;
  };

  // ------------------------------------------------------------ routing: #/score/ID and so on
  A.path = function () { return (location.hash || '#/').replace(/^#\/?/, '').split('/'); };
  A.go = function (path) { if (location.hash === '#/' + path) A.route(); else location.hash = '#/' + path; };
  A.route = function () {
    A.closeDialog();
    window.scrollTo(0, 0);
    A.render(true);
  };

  // Replaces the screen only when it really changed, so polling never disturbs a tap or a scroll.
  var shown = '';
  // While someone types, a refresh waits for the next round.
  A.show = function (html, force, poll) {
    if (!force && html === shown) return;
    var at = document.activeElement;
    if (poll && at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) && A.$('#app').contains(at)) return;
    var focus = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-key');
    shown = html;
    A.$('#app').innerHTML = html;
    A.$('#tip').className = '';
    glide();
    if (force) { var box = A.$('#app'); box.className = ''; box.offsetWidth; box.className = 'enter'; }
    if (focus && !force) { var el = A.$('[data-key="' + focus + '"]'); if (el) el.focus(); }
    if (force) { var h = A.$('#app h1'); if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { /* old browser */ } } }
  };

  // ------------------------------------------------------------ taps: data-do="name" data-x="value"
  A.does = {};
  document.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el !== document) {
      if (el.getAttribute && el.getAttribute('data-do')) {
        if (el.disabled) return;
        if (el.tagName !== 'INPUT') e.preventDefault();
        var f = A.does[el.getAttribute('data-do')];
        if (f) f(el.getAttribute('data-x'), el);
        return;
      }
      el = el.parentNode;
    }
  });
  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = A.does[e.target.getAttribute('data-submit')];
    if (f) f(e.target);
  });

  // ------------------------------------------------------------ messages and dialogs
  var toastTimer;
  A.toast = function (text, bad) {
    var t = A.$('#toast');
    t.innerHTML = A.i(bad ? 'triangle-alert' : 'circle-check', 20) + '<span></span>';
    t.lastChild.textContent = text;
    t.className = 'on' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = ''; }, bad ? 7000 : 3500);
  };
  var before = null, mustAnswer = false;
  // A.ask({title, text, ok, cancel, danger, field, html}, function (value) {...}). Runs only when the person agrees.
  A.ask = function (o, yes) {
    before = document.activeElement; mustAnswer = o.cancel === false;
    A.$('#layer').innerHTML = '<div class="shade"><form class="dialog" role="dialog" aria-modal="true" aria-labelledby="dt" data-submit="dialog-ok">' +
      '<h2 id="dt">' + A.esc(o.title) + '</h2>' + (o.text ? '<p>' + A.esc(o.text) + '</p>' : '') + (o.html || '') +
      (o.field ? '<label for="df">' + A.esc(o.field) + '</label><input id="df" autocomplete="off">' : '') +
      '<p id="de" class="error" role="alert"></p><div class="row end">' +
      (o.cancel === false ? '' : '<button type="button" class="btn line" data-do="dialog-close">' + A.esc(o.cancel || 'Cancel') + '</button>') +
      '<button type="submit" class="btn' + (o.danger ? ' danger' : '') + '">' + A.esc(o.ok || 'OK') + '</button></div></form></div>';
    A.does['dialog-ok'] = function (form) {
      var f = A.$('#df', form);
      if (!yes) return A.closeDialog();
      if (yes(f ? f.value : form) !== false) A.closeDialog();
    };
    var first = A.$('#layer input, #layer select, #layer textarea') || A.$('#layer button[type=submit]');
    if (first) first.focus();
  };
  A.dialogError = function (text) { var d = A.$('#de'); if (d) d.textContent = text; else A.toast(text, true); };
  A.closeDialog = function () {
    if (!A.$('#layer').innerHTML) return;
    A.$('#layer').innerHTML = '';
    if (before && document.body.contains(before)) try { before.focus(); } catch (e) { /* gone */ }
  };
  A.does['dialog-close'] = A.closeDialog;
  document.addEventListener('keydown', function (e) {
    var layer = A.$('#layer');
    if (!layer.innerHTML) return;
    if (e.keyCode === 27 && !mustAnswer) { if (A.stopCamera) A.stopCamera(); A.closeDialog(); }
    if (e.keyCode === 9) {   // keep the keyboard inside the dialog
      var f = A.all('input, button, select, textarea', layer), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  // The admin menu on small screens slides in from the side.
  A.menuOpen = function () { return / menu-open/.test(document.body.className); };
  A.does.menu = function () {
    var open = !A.menuOpen();
    document.body.className = document.body.className.replace(' menu-open', '') + (open ? ' menu-open' : '');
    var el = A.$(open ? '.side a[aria-current]' : '.burger'); if (el) el.focus();
  };
  // The Android app asks this when someone presses Back. False means: leave the app.
  window.appBack = function () {
    if (A.$('#layer').innerHTML) { if (!mustAnswer) { if (A.stopCamera) A.stopCamera(); A.closeDialog(); } return true; }
    if (A.menuOpen()) { A.does.menu(); return true; }
    var p = A.path()[0], admin = A.get('role') === 'admin' && A.get('token');
    if (!p || (admin && p === 'overview')) return false;
    if (admin) A.go('overview'); else A.does.home();
    return true;
  };
  A.loadScript = function (src, done) {
    var s = document.createElement('script');
    s.src = src; s.onload = function () { done(null); }; s.onerror = function () { done(true); };
    document.head.appendChild(s);
  };

  // ------------------------------------------------------------ small building blocks used by every screen
  A.i = function (name, size, after) {
    return '<svg class="i' + (after ? ' after' : '') + '" width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + window.ICONS[name] + '</svg>';
  };
  A.badge = function (kind, icon, text) { return '<span class="badge ' + kind + '">' + (icon ? A.i(icon, 14) : '') + A.esc(text) + '</span>'; };
  // A progress bar that glides from its last value. key: a name that stays the same between refreshes.
  A.meter = function (key, done, all, label, kind) {
    var v = all ? Math.round(done / all * 100) : 0;
    return '<div class="meter ' + (kind || '') + '" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + v + '" aria-label="' + A.esc(label) + '"><i data-w="' + v + '" data-m="' + key + '"></i></div>';
  };
  var last = {};
  A.glide = glide;
  function glide() {
    A.all('[data-w]').forEach(function (el) {
      var k = el.getAttribute('data-m'), to = el.getAttribute('data-w');
      el.style.width = (last[k] === undefined ? to : last[k]) + '%';
      if (last[k] !== undefined && last[k] !== to) { el.offsetWidth; el.style.width = to + '%'; }
      last[k] = to;
    });
  }
  A.person = function (name) {   // the letters in a round profile mark
    var w = String(name || '').trim().split(/\s+/);
    return A.esc(((w[0] || '').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase());
  };
  A.levels = ['Excellent', 'Good', 'Fair', 'Weak'];
  A.roles = { academic: ['Academic', 'Academics'], mentor: ['Mentor', 'Mentors'], volunteer: ['Volunteer', 'Volunteers'], admin: ['Administrator', 'Administrators'], student: ['Student group', 'Student groups'] };

  // ------------------------------------------------------------ a small label beside the pointer, for charts
  function tip(e) {
    var el = e.target, t = A.$('#tip');
    while (el && el !== document) { if (el.getAttribute && el.getAttribute('data-tip')) break; el = el.parentNode; }
    if (!el || el === document) { t.className = ''; return; }
    t.textContent = el.getAttribute('data-tip'); t.className = 'on';
    var r = el.getBoundingClientRect(), x = r.left + r.width / 2 - t.offsetWidth / 2;
    t.style.left = Math.max(8, Math.min(x, window.innerWidth - t.offsetWidth - 8)) + 'px';
    t.style.top = Math.max(8, r.top - t.offsetHeight - 8) + 'px';
  }
  document.addEventListener('mouseover', tip);
  document.addEventListener('focusin', tip);
})();
