// Sign in, home and scoring screens for academics, mentors, student groups and volunteers.
(function () {
  'use strict';
  var A = window.App, esc = A.esc;
  A.state = null;       // the last answer of evaluator_state, also kept on the phone for offline use
  A.offline = false;

  // ------------------------------------------------------------ sign in
  var note = '';
  A.signInScreen = function () {
    var cam = navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    return '<main class="signin"><svg class="arcs" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-60 560C260 250 760 120 1270 330C800 190 330 300-60 560z"></path><path d="M-40 690C330 470 800 430 1260 560C810 480 350 530-40 690z"></path></svg>' +
      '<div class="signin-box"><img class="logo" src="img/logo.png" alt="BizHackathon" width="280" height="77">' +
      '<div class="panel"><h1>Welcome to BizHackathon3</h1><p class="lead">Enter the code you were given for the event.</p>' +
      '<form data-submit="sign-in"><label for="code">Access code</label>' +
      '<input id="code" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="ABCD-2345" maxlength="12" aria-describedby="se">' +
      '<p id="se" class="error" role="alert">' + esc(note) + '</p>' +
      '<button type="submit" class="btn wide big" id="go">Sign in</button>' +
      (cam ? '<button type="button" class="btn line wide big" data-do="scan">' + A.i('qr-code') + 'Scan QR code</button>' : '') + '</form>' +
      '<p class="soft help">Lost your code? Ask an admin at the event for a new one.</p></div>' +
      '<div class="host"><img src="img/uiu-logo.png" alt="" width="52" height="47"><p><b>Website and business model competition</b><br>Organized by E-Business, United International University</p></div>' +
      (/Android/.test(navigator.userAgent) && !A.inApp ? '<p class="get"><a href="BizHackathon.apk" download>' + A.i('smartphone', 18) + 'Get the Android app</a></p>' : '') + '</div></main>';
  };
  A.does['sign-in'] = function () { A.signIn(A.$('#code').value); };
  A.signIn = function (code) {
    code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) { A.$('#se').textContent = code ? 'A code has 8 letters and numbers, like ABCD-2345.' : 'Type your code first.'; A.$('#code').focus(); return; }
    var b = A.$('#go'); b.disabled = true; b.textContent = 'Signing in';
    A.call('sign_in', { p_code: code }, function (err, r) {
      if (err || r.error) {
        b.disabled = false; b.textContent = 'Sign in';
        A.$('#se').textContent = err ? err.text + (err.net ? ' Check your internet and try again.' : '') : r.error;
        return;
      }
      note = '';
      A.set('token', r.token); A.set('role', r.role); A.set('state', null); A.state = null; A.adm = null;
      A.go(''); A.refresh();
    });
  };
  A.signedOut = function (why) {
    note = why || '';
    A.set('token', null); A.set('role', null); A.set('state', null); A.state = null; A.adm = null;
    if (A.resetAdmin) A.resetAdmin();
    A.go('');
  };
  A.does['sign-out'] = function () {
    var waiting = A.pending().length;
    A.ask({ title: 'Sign out?', ok: 'Sign out', danger: waiting > 0,
      text: waiting ? A.plural(waiting, 'score is', 'scores are') + ' not sent yet. Connect to the internet first, or they stay on this phone until you sign in here again.' : 'You will need your code to sign in again.' },
      function () { A.call('sign_out', { p_token: A.get('token') }, function () {}); A.signedOut(); });
  };

  // ------------------------------------------------------------ QR camera
  var stream = null, scanning = false;
  A.stopCamera = function () {
    scanning = false;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
  };
  A.does['stop-scan'] = function () { A.stopCamera(); A.closeDialog(); };
  A.does.scan = function () {
    A.$('#layer').innerHTML = '<div class="shade"><div class="dialog" role="dialog" aria-modal="true" aria-label="Scan QR code"><h2>Point the camera at your QR code</h2>' +
      '<video id="cam" playsinline muted></video><p id="de" class="error" role="alert"></p><div class="row end"><button type="button" class="btn line" data-do="stop-scan">Type the code instead</button></div></div></div>';
    A.$('#layer button').focus();
    scanning = true;
    function fail(t) { A.stopCamera(); A.dialogError(t); }
    function begin() {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (s) {
        stream = s;
        if (!scanning) return A.stopCamera();
        var v = A.$('#cam'), c = document.createElement('canvas'), x = c.getContext('2d');
        v.srcObject = s; v.play();
        (function look() {
          if (!scanning) return;
          if (v.videoWidth) {
            var k = Math.min(1, 640 / v.videoWidth);
            c.width = v.videoWidth * k; c.height = v.videoHeight * k;
            x.drawImage(v, 0, 0, c.width, c.height);
            var q = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
            var code = q && A.codeIn(q.data);
            if (code) { A.stopCamera(); A.closeDialog(); A.$('#code').value = code; return A.signIn(code); }
            if (q && q.data) A.dialogError('That QR code is not for this event.');
          }
          setTimeout(look, 200);
        })();
      }, function (e) { fail(e && e.name === 'NotAllowedError' ? 'Camera access is off. Allow it, or type the code instead.' : 'The camera could not start. Type the code instead.'); });
    }
    if (window.jsQR) begin(); else A.loadScript('vendor/jsqr.js', function (err) { if (err) fail('The scanner could not load. Type the code instead.'); else begin(); });
  };
  A.codeIn = function (text) {
    var m = /(?:#code=|^)([A-Z2-9]{4})-?([A-Z2-9]{4})$/i.exec((text || '').trim());
    return m ? (m[1] + '-' + m[2]).toUpperCase() : '';
  };

  // ------------------------------------------------------------ scores waiting on this phone
  function mine() { return A.state ? A.state.me.role + ':' + A.state.me.name : ''; }
  A.pending = function () { return (A.get('pending') || []).filter(function (p) { return p.who === mine(); }); };
  function keep(item) {
    var list = (A.get('pending') || []).filter(function (p) { return !(p.who === item.who && p.group === item.group); });
    list.push(item);
    return A.set('pending', list);
  }
  function drop(item) {
    A.set('pending', (A.get('pending') || []).filter(function (p) { return !(p.who === item.who && p.group === item.group && p.at === item.at); }));
  }
  function waitingFor(id) { return A.find(A.pending(), function (p) { return p.group === id; }); }
  // fresh: sent the moment it was written, so the server's own clock is used.
  function send(item, fresh, done) {
    A.call('save_review', { p_token: A.get('token'), p_group: item.group, p_levels: item.levels, p_comment: item.comment, p_written_at: fresh ? null : item.at }, function (err, r) {
      if (!err) { drop(item); clearDraft(item.group); remember(item, r); }
      done(err, r);
    });
  }
  function remember(item, r) {   // show it as scored at once, before the next refresh
    var g = A.byId(A.state.groups, item.group);
    if (g && r && r.saved) { g.review = { levels: item.levels, comment: item.comment, written_at: item.at }; A.set('state', A.state); }
  }
  var sending = false;
  A.sendWaiting = function () {
    if (sending || !A.state) return;
    var next = A.find(A.pending(), function (p) { var g = A.byId(A.state.groups, p.group); return !g || !g.blocked; });
    if (!next) return;
    sending = true;
    send(next, false, function (err) {
      sending = false;
      if (err && err.signedOut) return A.signedOut('You were signed out. Your scores are safe on this phone. Sign in with your new code to send them.');
      if (err && (err.net || err.refused)) return;      // try again on a later refresh
      if (err) { drop(next); draft(next.group, { levels: next.levels, comment: next.comment }); A.toast('Group ' + next.code + ' was not saved. ' + err.text, true); }
      A.render();
      A.sendWaiting();
    });
  };

  // ------------------------------------------------------------ home
  var showAll = false;
  function scored(g) { return !!(g.review || waitingFor(g.id)); }
  function banner() {
    var w = A.pending(), out = '';
    if (A.offline) out += '<p class="note warn" role="status">' + A.i('wifi-off') + '<span>No internet. You can keep scoring. Your scores are kept on this phone and sent when the internet is back.</span></p>';
    if (w.length) {
      var stuck = w.map(function (p) { var g = A.byId(A.state.groups, p.group); return g && g.blocked ? 'Group ' + p.code + ': ' + g.blocked : ''; }).filter(Boolean);
      out += '<p class="note warn" role="status">' + A.i('send') + '<span><b>' + A.plural(w.length, 'score', 'scores') + ' waiting to be sent.</b> ' +
        (stuck.length && !A.offline ? esc(stuck.join(' ')) + ' Ask an admin to let you send it.' : 'Keep this app open.') + '</span></p>';
    }
    return out;
  }
  function row(g, nextId) {
    var done = scored(g), can = !g.blocked && !g.own, state;
    if (g.own) state = A.badge('plain', '', 'Your group');
    else if (waitingFor(g.id)) state = A.badge('warn', 'clock', 'Waiting to send');
    else if (done) state = A.badge('good', 'check', 'Scored');
    else if (can) state = A.badge('hot', '', 'Not scored yet');
    else if (g.id === nextId) state = A.badge('plain', '', 'Up next');
    else if (!g.expected) state = A.badge('plain', '', 'Not yours to score');
    else state = A.badge('plain', g.opened ? 'lock' : '', g.opened ? 'Closed' : 'Not presented yet');
    var body = '<span class="code">' + esc(g.code) + '</span><span class="what"><b>' + esc(g.idea || 'No title yet') + '</b><span class="tags">' + state + (g.mentored ? A.badge('plain', '', 'You mentor this group') : '') + '</span></span>';
    if (!can) return '<li><div class="g-row">' + body + '</div></li>';
    return '<li><button type="button" class="g-row tap" data-do="score" data-x="' + g.id + '" data-key="r' + g.id + '" aria-label="' + (done ? 'Edit score for Group ' : 'Score Group ') + esc(g.code) + '">' + body +
      '<span class="go">' + (done ? 'Edit' : 'Score') + A.i('chevron-right', 18) + '</span></button></li>';
  }
  function home() {
    var s = A.state, gs = s.groups, e = s.event;
    var expected = gs.filter(function (g) { return g.expected; }), done = expected.filter(scored);
    var at = -1; gs.forEach(function (g, i) { if (g.id === e.current) at = i; });
    var now = gs[at], next = gs[at + 1], h = '';
    h += '<div class="app-bar"><img src="img/logo.png" alt="BizHackathon" width="138" height="38"><button type="button" class="btn ghost" data-do="sign-out">' + A.i('log-out', 18) + 'Sign out</button></div>';
    h += '<main class="page"><div class="hello"><span class="avatar" aria-hidden="true">' + (s.me.group ? esc(s.me.group) : A.person(s.me.name)) + '</span><div><h1>Hello, ' + esc(s.me.name) + '</h1><p class="soft">' + esc(A.roles[s.me.role][0]) + ', ' + esc(e.name) + '</p></div></div>';
    h += banner();
    if (e.locked) h += hero('lock', 'Scores locked', '', 'Thank you for scoring', 'All scores are locked. The results are with the organizers.', '', now && now.blocked === null ? now : null);
    else if (!now) h += hero('clock', 'Waiting to start', '', 'Nobody is presenting yet', 'This screen changes by itself when the first group starts.');
    else {
      var open = !now.blocked, line = now.own ? 'Your group is presenting. Good luck!' : !now.expected ? now.blocked : '';
      h += hero(open || e.open ? 'live' : 'clock', e.open || open ? 'Scoring is open' : now.opened ? 'Scoring is closed' : 'Scoring opens soon', now.code, now.idea || 'No title yet', line, now.mentored ? 'You mentor this group' : '', open ? now : null);
    }
    if (expected.length) h += '<section class="panel prog"><div class="spread"><h2>Your progress</h2><p><b>' + done.length + '</b> of ' + expected.length + ' scored</p></div>' +
      A.meter('mine', done.length, expected.length, done.length + ' of ' + expected.length + ' groups scored') + '</section>';
    var opened = gs.filter(function (g, i) { return i !== at && (g.opened || g.own); }).reverse();
    var missed = expected.filter(function (g) { return g.id !== e.current && !scored(g) && !g.blocked; });
    if (missed.length) h += '<p class="note">' + A.i('info') + '<span><b>' + A.plural(missed.length, 'group', 'groups') + ' still ' + (missed.length === 1 ? 'needs' : 'need') + ' your score:</b> ' +
      esc(missed.map(function (g) { return g.code; }).join(', ')) + '</span></p>';
    var list = showAll ? gs : missed.concat(opened.filter(function (g) { return missed.indexOf(g) < 0; })).slice(0, 5);
    if (!showAll && next && list.indexOf(next) < 0) list = list.concat([next]);
    h += '<section class="panel flush"><h2>' + (showAll ? 'All groups' : 'Other groups') + '</h2><ul class="groups">' + list.map(function (g) { return row(g, next && next.id); }).join('') + '</ul>' +
      (gs.length > list.length || showAll ? '<button type="button" class="more-btn" data-do="show-all" data-key="all">' + (showAll ? 'Show fewer' : 'Show all ' + gs.length + ' groups') + '</button>' : '') + '</section>';
    return h + '<p class="soft foot">' + esc(e.name) + ', ' + esc(e.dates) + '</p></main>';
  }
  var ARC = '<svg class="arc" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 200C110 70 270 10 400 62C280 34 130 90 0 200z"></path></svg>';
  A.arc = ARC;
  function hero(icon, state, code, title, line, extra, open) {
    return '<section class="now">' + ARC + '<div class="now-top"><span>' + (code ? 'Presenting now' : '&nbsp;') + '</span>' +
      '<span class="pill' + (icon === 'live' ? ' live' : '') + '" role="status">' + (icon === 'live' ? '<i class="dot"></i>' : A.i(icon, 14)) + esc(state) + '</span></div>' +
      (code ? '<p class="now-code">' + esc(code) + '</p>' : '') + '<h2>' + esc(title) + '</h2>' + (line ? '<p>' + esc(line) + '</p>' : '') + (extra ? '<p class="now-extra">' + esc(extra) + '</p>' : '') +
      (open ? '<button type="button" class="btn wide big" data-do="score" data-x="' + open.id + '" data-key="hero">' + (scored(open) ? 'Change my score' : 'Score Group ' + esc(open.code)) + A.i('arrow-right', 20, true) + '</button>' : '') + '</section>';
  }
  A.does['show-all'] = function () { showAll = !showAll; A.render(); };
  A.does.score = function (id) { form = null; A.go('score/' + id); };

  // ------------------------------------------------------------ scoring form
  var form = null;   // {id, levels, comment, open, saved, error}
  function draftKey(id) { return 'draft:' + mine() + ':' + id; }
  function draft(id, v) { A.set(draftKey(id), v); }
  function clearDraft(id) { A.set(draftKey(id), null); }
  function startForm(g) {
    var from = A.get(draftKey(g.id)) || waitingFor(g.id) || g.review || { levels: {}, comment: '' }, levels = {};
    A.state.criteria.forEach(function (c) { if (from.levels[c.id]) levels[c.id] = from.levels[c.id]; });
    form = { id: g.id, levels: levels, comment: from.comment || '', open: null, saved: '', error: '' };
    form.open = firstLeft() || (g.review ? null : A.state.criteria.length && A.state.criteria[0].id);
  }
  function left() { return A.state.criteria.filter(function (c) { return !form.levels[c.id]; }); }
  function firstLeft(after) {
    var cs = A.state.criteria, i = 0;
    if (after) { cs.forEach(function (c, k) { if (c.id === after) i = k + 1; }); }
    for (var k = 0; k < cs.length; k++) { var c = cs[(i + k) % cs.length]; if (!form.levels[c.id]) return c.id; }
    return null;
  }
  function bars(j) {
    var o = '<span class="bars" aria-hidden="true">';
    for (var k = 0; k < 4; k++) o += '<i class="b' + k + (k <= 3 - j ? ' f' : '') + '"></i>';
    return o + '</span>';
  }
  function scoreScreen(id) {
    var g = A.byId(A.state.groups, id);
    if (!g) return '<main class="page done"><h1>That group is not here any more</h1><button class="btn wide big" type="button" data-do="home">Back to all groups</button></main>';
    if (!form || form.id !== id) startForm(g);
    var site = A.safeLink(g.website), n = left().length, all = A.state.criteria.length;
    var h = '<div class="s-head"><div class="s-bar"><button type="button" class="icon-btn" data-do="home" aria-label="Back to all groups">' + A.i('arrow-left', 22) + '</button>' +
      '<div class="s-title"><h1>Group ' + esc(g.code) + '</h1><p>' + esc(g.idea || 'No title yet') + '</p></div>' +
      (site && !form.saved ? '<a class="btn line small" href="' + esc(site) + '" target="_blank" rel="noopener noreferrer">' + A.i('globe', 16) + 'Website</a>' : '') + '</div>';
    if (form.saved) {
      var sent = form.saved === 'sent';
      return h + '</div><main class="page done"><span class="ring' + (sent ? '' : ' wait') + '">' + A.i(sent ? 'check' : 'clock', 44) + '</span><p class="done-code">' + esc(g.code) + '</p>' +
        '<h2>Group ' + esc(g.code) + (sent ? ' is scored' : ' is saved on this phone') + '</h2><p>' +
        (sent ? 'Your evaluation is saved. You can change it until the admin locks the scores.' : 'It will be sent when the internet is back. Keep this app open.') + '</p>' +
        '<button type="button" class="btn wide big" data-do="home">Back to all groups</button><button type="button" class="btn line wide big" data-do="change">' + A.i('pencil', 18) + 'Change my score</button></main>';
    }
    if (g.blocked && !waitingFor(g.id) && !Object.keys(form.levels).length) {
      return h + '</div><main class="page done"><span class="ring wait">' + A.i('lock', 40) + '</span><h2>' + esc(g.blocked) + '</h2><button type="button" class="btn wide big" data-do="home">Back to all groups</button></main>';
    }
    h += '<div class="s-prog"><span>' + (all - n) + ' of ' + all + ' completed</span>' + A.meter('form' + g.id, all - n, all, (all - n) + ' of ' + all + ' criteria completed') + '</div></div><main class="page score">';
    A.state.criteria.forEach(function (c) {
      var pick = form.levels[c.id];
      if (form.open !== c.id) {
        h += '<div class="part' + (pick ? ' ok' : '') + '"><button type="button" class="part-row" data-do="open-part" data-x="' + c.id + '" aria-expanded="false" data-key="p' + c.id + '"><span class="tick">' + (pick ? A.i('check', 14) : '') + '</span><b>' + esc(c.name) + '</b>' +
          (pick ? '<span class="picked">' + A.levels[pick - 1] + '</span>' : '<span class="soft">Not scored</span>') + A.i('chevron-down', 18) + '</button></div>';
      } else {
        h += '<div class="part open" id="open"><h2>' + esc(c.name) + '</h2><p class="soft">Choose the level that fits best.</p>' + c.levels.map(function (text, j) {
          return '<button type="button" class="level' + (pick === j + 1 ? ' on' : '') + '" aria-pressed="' + (pick === j + 1) + '" data-do="pick" data-x="' + c.id + ':' + (j + 1) + '" data-key="l' + c.id + j + '">' +
            bars(j) + '<span class="l-text"><b>' + A.levels[j] + '</b>' + (text ? '<span>' + esc(text) + '</span>' : '') + '</span><span class="radio">' + (pick === j + 1 ? A.i('check', 14) : '') + '</span></button>';
        }).join('') + '</div>';
      }
    });
    h += '<div class="part comment"><label for="comment">Comment <span class="soft">(optional)</span></label><textarea id="comment" rows="3" maxlength="600" placeholder="One strength and one thing to improve">' + esc(form.comment) + '</textarea>' +
      '<p class="soft">Only the organizers can read comments.</p></div></main>';
    h += '<div class="bar">' + (form.error ? '<p class="error" role="alert">' + esc(form.error) + '</p>' : '') + '<div><span role="status">' + (n ? (n === 1 ? '1 criterion left' : n + ' criteria left') : 'Ready to save') + '</span>' +
      '<button type="button" class="btn big" id="save" data-do="save"' + (n || form.busy ? ' disabled' : '') + ' data-key="save">' + (form.busy ? 'Saving' : 'Save evaluation') + '</button></div></div>';
    return h;
  }
  function keepComment() { if (form) { var c = A.$('#comment'); if (c) form.comment = c.value; } }
  document.addEventListener('input', function (e) {
    if (e.target.id === 'comment' && form) { form.comment = e.target.value; draft(form.id, { levels: form.levels, comment: form.comment }); }
  });
  A.does.home = function () { form = null; A.go(''); };
  A.does['open-part'] = function (id) { keepComment(); form.open = id; A.render(); bringUp(); };
  A.does.pick = function (x) {
    keepComment();
    var p = x.split(':'), was = form.levels[p[0]];
    form.levels[p[0]] = +p[1]; form.error = '';
    draft(form.id, { levels: form.levels, comment: form.comment });
    form.open = was ? p[0] : firstLeft(p[0]);
    A.render(); bringUp();
  };
  function bringUp() {   // keep the open part in view after the list above it folds
    var el = A.$('#open') || (left().length ? null : A.$('.comment'));
    if (!el) return;
    var r = el.getBoundingClientRect();
    if (r.top < 120 || r.bottom > window.innerHeight - 90) window.scrollTo(0, Math.max(0, window.pageYOffset + r.top - 132));
  }
  A.does.change = function () { var g = A.byId(A.state.groups, form.id); form = null; startForm(g); A.render(true); };
  A.does.save = function () {
    keepComment();
    var g = A.byId(A.state.groups, form.id), f = form;
    if (left().length || f.busy) return;
    var item = { who: mine(), group: g.id, code: g.code, levels: f.levels, comment: f.comment, at: new Date().toISOString() };
    var kept = keep(item);
    f.busy = true; f.error = ''; A.render();
    send(item, true, function (err, r) {
      f.busy = false;
      if (!err) { f.saved = 'sent'; if (r && !r.saved) A.toast('A newer score from this login was already saved.'); }
      else if (err.signedOut) return A.signedOut('You were signed out. Your score is safe on this phone. Sign in with your new code to send it.');
      else if (err.net && kept) { f.saved = 'phone'; A.offline = true; }
      else if (err.net) f.error = 'No internet, and this phone cannot keep the score. Stay here and press Save again in a moment.';
      else { f.error = err.text; if (!err.refused) drop(item); else f.error += ' Your score is kept on this phone. Ask an admin to let you send it.'; }
      if (form === f) { A.render(!!f.saved); if (f.saved) window.scrollTo(0, 0); }
    });
  };

  // ------------------------------------------------------------
  A.evaluatorScreen = function () {
    if (!A.state) {
      return '<div class="app-bar"><img src="img/logo.png" alt="BizHackathon" width="138" height="38"></div><main class="page">' + (A.offline ?
        '<div class="empty">' + A.i('wifi-off', 32) + '<h1>No internet connection</h1><p role="status">Trying again by itself.</p><button type="button" class="btn" data-do="retry">Try now</button></div>' :
        '<p class="hide" role="status">Loading</p><div class="bone" style="height:48px;width:70%"></div><div class="bone" style="height:300px"></div><div class="bone" style="height:88px"></div><div class="bone" style="height:220px"></div>') + '</main>';
    }
    var p = A.path();
    if (p[0] === 'score') return scoreScreen(p[1]);
    return home();
  };
  A.does.retry = function () { A.refresh(); };
})();
