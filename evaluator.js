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
    return '<main class="signin"><img class="uiu" src="img/uiu-logo.png" alt="United International University" width="132" height="120">' +
      '<h1><img src="img/bizhackathon3-logo.png" alt="BizHackathon3 scoring" width="412" height="136"></h1><p class="lead">Enter the code you were given for the event.</p>' +
      '<form data-submit="sign-in"><label for="code">Your code</label>' +
      '<input id="code" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="ABCD-2345" maxlength="12" aria-describedby="se">' +
      '<p id="se" class="error" role="alert">' + esc(note) + '</p>' +
      '<button type="submit" class="btn wide" id="go">Sign in</button>' +
      (cam ? '<button type="button" class="btn line wide" data-do="scan">' + A.icon.qr + 'Scan QR code</button>' : '') + '</form>' +
      (/Android/.test(navigator.userAgent) && !A.inApp ? '<p class="get"><a href="BizHackathon.apk" download>Get the Android app</a></p>' : '') +
      '<p class="soft foot">Lost your code? Ask an admin at the event for a new one.</p></main>';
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
      '<video id="cam" playsinline muted></video><p id="de" class="error" role="alert"></p><div class="row end"><button type="button" class="btn quiet" data-do="stop-scan">Type the code instead</button></div></div></div>';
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
    if (A.offline) out += '<p class="note warn" role="status">No internet. You can keep scoring. Your scores are kept on this phone and sent when the internet is back.</p>';
    if (w.length) {
      var stuck = w.map(function (p) { var g = A.byId(A.state.groups, p.group); return g && g.blocked ? 'Group ' + p.code + ': ' + g.blocked : ''; }).filter(Boolean);
      out += '<p class="note warn" role="status"><b>' + A.plural(w.length, 'score', 'scores') + ' waiting to be sent.</b> ' +
        (stuck.length && !A.offline ? esc(stuck.join(' ')) + ' Ask an admin to let you send it.' : 'Keep this app open.') + '</p>';
    }
    return out;
  }
  function row(g, nextId) {
    var end = '';
    if (g.own) end = '<span class="soft">Your group</span>';
    else if (scored(g)) end = g.blocked ? '<span class="tag">' + A.icon.done + 'Scored</span>'
      : '<button type="button" class="link" data-do="score" data-x="' + g.id + '" data-key="r' + g.id + '" aria-label="Edit score for Group ' + esc(g.code) + '">' + A.icon.done + 'Edit</button>';
    else if (!g.blocked) end = '<button type="button" class="btn small" data-do="score" data-x="' + g.id + '" data-key="r' + g.id + '" aria-label="Score Group ' + esc(g.code) + '">Score</button>';
    else if (g.id === nextId) end = '<span class="soft">Up next</span>';
    else if (!g.expected) end = '<span class="soft">Not yours</span>';
    else if (g.opened) end = '<span class="soft">Closed</span>';
    return '<li class="' + (scored(g) || !g.blocked ? '' : 'dim') + '"><span class="code">' + esc(g.code) + '</span><span class="idea">' + esc(g.idea || 'No title yet') +
      (g.mentored ? '<small>You mentor this group</small>' : '') + '</span>' + end + '</li>';
  }
  function home() {
    var s = A.state, gs = s.groups, e = s.event;
    var expected = gs.filter(function (g) { return g.expected; }), done = expected.filter(scored);
    var at = -1; gs.forEach(function (g, i) { if (g.id === e.current) at = i; });
    var now = gs[at], next = gs[at + 1], h = '';
    h += '<main class="page"><div class="top"><h1>Hello, ' + esc(s.me.name) + '</h1>' + (expected.length ? '<b class="count">' + done.length + ' of ' + expected.length + ' scored</b>' : '') + '</div>';
    if (expected.length) h += '<div class="pips" role="img" aria-label="' + done.length + ' of ' + expected.length + ' groups scored">' +
      expected.map(function (g, i) { return '<i class="' + (i < done.length ? 'on' : '') + '"></i>'; }).join('') + '</div>';
    h += banner();
    if (e.locked) h += hero('Scoring is finished', '', 'Thank you', 'All scores are locked. The results are with the organizers.', '', now && now.blocked === null ? now : null);
    else if (!now) h += hero('Waiting to start', '', 'Nobody is presenting yet', 'This screen changes by itself when the first group starts.');
    else {
      var line = now.own ? 'Your group is presenting. Good luck!' : !now.expected ? now.blocked : !now.blocked ? 'Scoring is open' : now.opened ? 'Scoring is closed' : 'Scoring opens soon';
      h += hero('Presenting now', now.code, now.idea || 'No title yet', line, now.mentored ? 'You mentor this group' : '', now.blocked ? null : now);
    }
    var opened = gs.filter(function (g, i) { return i !== at && (g.opened || g.own); }).reverse();
    var missed = expected.filter(function (g) { return g.id !== e.current && !scored(g) && !g.blocked; });
    if (missed.length) h += '<p class="note"><b>' + A.plural(missed.length, 'group', 'groups') + ' still ' + (missed.length === 1 ? 'needs' : 'need') + ' your score:</b> ' +
      esc(missed.map(function (g) { return g.code; }).join(', ')) + '</p>';
    var list = showAll ? gs : missed.concat(opened.filter(function (g) { return missed.indexOf(g) < 0; })).slice(0, 5);
    if (!showAll && next && list.indexOf(next) < 0) list = list.concat([next]);
    h += '<h2>' + (showAll ? 'All groups' : 'Other groups') + '</h2><ul class="groups">' + list.map(function (g) { return row(g, next && next.id); }).join('') + '</ul>';
    if (gs.length > list.length || showAll) h += '<button type="button" class="btn line wide" data-do="show-all" data-key="all">' + (showAll ? 'Show fewer' : 'Show all ' + gs.length + ' groups') + '</button>';
    h += '<div class="foot row"><span class="soft">' + esc(e.name) + ', ' + esc(e.dates) + '</span><button type="button" class="link" data-do="sign-out">Sign out</button></div></main>';
    return h;
  }
  function hero(top, code, title, line, extra, open) {
    return '<section class="shield"><div><p class="s-top">' + esc(top) + '</p>' + (code ? '<p class="s-code">' + esc(code) + '</p>' : '') +
      '<h2 class="' + (code ? '' : 's-only') + '">' + esc(title) + '</h2><p>' + esc(line) + '</p>' + (extra ? '<p class="s-extra">' + esc(extra) + '</p>' : '') +
      (open ? '<button type="button" class="btn ink" data-do="score" data-x="' + open.id + '" data-key="hero">' + (scored(open) ? 'Change my score' : 'Score Group ' + esc(open.code)) + '</button>' : '') + '</div></section>';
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
  function bars(j, on) {
    var o = '<span class="bars" aria-hidden="true">';
    for (var k = 0; k < 4; k++) o += '<i class="b' + k + (k <= 3 - j ? ' f' : '') + '"></i>';
    return o + '</span>';
  }
  function scoreScreen(id) {
    var g = A.byId(A.state.groups, id);
    if (!g) return '<main class="page"><h1>That group is not here any more</h1><button class="btn wide" type="button" data-do="home">Back to all groups</button></main>';
    if (!form || form.id !== id) startForm(g);
    var site = A.safeLink(g.website), n = left().length;
    var h = '<main class="score"><header class="s-head"><button type="button" class="back" data-do="home">' + A.icon.back + 'All groups</button>' +
      '<div><span class="s-num">' + esc(g.code) + '</span><h1>' + esc(g.idea || 'No title yet') + '</h1></div>' +
      (site && !form.saved ? '<a class="btn outline" href="' + esc(site) + '" target="_blank" rel="noopener noreferrer">Open website</a>' : '') + '</header>';
    if (form.saved) {
      return h + '<section class="done"><svg width="148" height="168" viewBox="0 0 148 168" aria-hidden="true"><path d="M4 4h140v90a70 70 0 0 1-140 0z" fill="none" stroke="#F56726" stroke-width="6"></path><path d="M14 14h120v80a60 60 0 0 1-120 0z" fill="#F56726"></path><path d="M46 80l20 20 38-40" fill="none" stroke="#1A1A1A" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"></path></svg>' +
        '<h2>Group ' + esc(g.code) + (form.saved === 'sent' ? ' is scored' : ' is saved on this phone') + '</h2><p>' +
        (form.saved === 'sent' ? 'You can change it until the admin locks the scores.' : 'It will be sent when the internet is back. Keep this app open.') + '</p>' +
        '<button type="button" class="btn wide" data-do="home">Back to all groups</button><button type="button" class="link" data-do="change">Change my score</button></section></main>';
    }
    if (g.blocked && !waitingFor(g.id) && !Object.keys(form.levels).length) {
      return h + '<section class="done"><h2>' + esc(g.blocked) + '</h2><button type="button" class="btn wide" data-do="home">Back to all groups</button></section></main>';
    }
    h += '<div class="parts">';
    A.state.criteria.forEach(function (c) {
      var pick = form.levels[c.id];
      if (form.open !== c.id) {
        h += '<div class="part"><button type="button" class="part-row" data-do="open-part" data-x="' + c.id + '" aria-expanded="false" data-key="p' + c.id + '"><b>' + esc(c.name) + '</b>' +
          '<span class="' + (pick ? '' : 'soft') + '">' + (pick ? A.icon.done + A.levels[pick - 1] : 'Not scored') + '</span></button></div>';
      } else {
        h += '<div class="part open" id="open"><h2>' + esc(c.name) + '</h2>' + c.levels.map(function (text, j) {
          return '<button type="button" class="level' + (pick === j + 1 ? ' on' : '') + '" aria-pressed="' + (pick === j + 1) + '" data-do="pick" data-x="' + c.id + ':' + (j + 1) + '" data-key="l' + c.id + j + '">' +
            bars(j) + '<span class="l-text"><b>' + A.levels[j] + '</b>' + (text ? '<span>' + esc(text) + '</span>' : '') + '</span></button>';
        }).join('') + '</div>';
      }
    });
    h += '<div class="comment"><label for="comment">Comment (optional)</label><textarea id="comment" rows="3" maxlength="600" placeholder="One strength and one thing to improve">' + esc(form.comment) + '</textarea>' +
      '<p class="soft">Only the organizers can read comments.</p></div></div>';
    h += '<div class="bar"><div><span role="status">' + (n ? (n === 1 ? '1 part left' : n + ' parts left') : 'Ready to save') + '</span>' +
      '<button type="button" class="btn" id="save" data-do="save"' + (n || form.busy ? ' disabled' : '') + ' data-key="save">' + (form.busy ? 'Saving' : 'Save score') + '</button></div>' +
      (form.error ? '<p class="error" role="alert">' + esc(form.error) + '</p>' : '') + '</div></main>';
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
    if (r.top < 0 || r.bottom > window.innerHeight - 100) window.scrollTo(0, window.pageYOffset + r.top - 12);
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
    if (!A.state) return '<main class="page wait"><p role="status">' + (A.offline ? 'No internet connection. Trying again.' : 'Loading') + '</p>' + (A.offline ? '<button type="button" class="btn" data-do="retry">Try now</button>' : '') + '</main>';
    var p = A.path();
    if (p[0] === 'score') return scoreScreen(p[1]);
    return home();
  };
  A.does.retry = function () { A.refresh(); };
})();
