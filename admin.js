// Admin screens: overview, live event, results, rubric, people and settings.
(function () {
  'use strict';
  var A = window.App, esc = A.esc;
  A.adm = null;         // the last answer of admin_state. Kept in memory only, never stored on the device.
  var results = null, seeGrades = false, openRow = null, codes = null, rubric = null, settings = null, log = null;
  var find = { text: '', role: 'all', access: 'all' };      // what the People screen is showing
  A.resetAdmin = function () { find = { text: '', role: 'all', access: 'all' }; results = null; seeGrades = false; openRow = null; codes = null; rubric = null; settings = null; log = null; };

  var tabs = [['overview', 'Overview', 'layout-dashboard'], ['live', 'Live event', 'radio'], ['results', 'Results', 'trophy'], ['rubric', 'Rubric', 'clipboard-list'], ['people', 'People', 'users'], ['settings', 'Settings', 'settings']];
  var roles = A.roles;
  function tab() { var p = A.path()[0]; return A.find(tabs, function (t) { return t[0] === p; }) ? p : 'overview'; }
  function act(fn, args, ok, done) {
    args = args || {}; args.p_token = A.get('token');
    A.call(fn, args, function (err, data) {
      if (err && err.signedOut) return A.signedOut('You were signed out because your code was replaced. Sign in with your new code.');
      if (err) A.toast(err.text, true); else if (ok) A.toast(ok);
      if (done) done(err, data);
      if (!err) A.refresh();
    });
  }
  function group(id) { return A.byId(A.adm.groups, id); }

  function status(e, now) {
    if (e.locked) return '<span class="pill navy">' + A.i('lock', 14) + 'Scores locked</span>';
    if (!now) return '<span class="pill">' + A.i('clock', 14) + 'Not started</span>';
    return e.scoring_open ? '<span class="pill open"><i class="dot"></i>Scoring open</span>' : '<span class="pill closed">' + A.i('pause', 14) + 'Scoring closed</span>';
  }
  function place() {   // who is on stage, before and after
    var gs = A.adm.groups, at = -1;
    gs.forEach(function (g, i) { if (g.id === A.adm.event.current_group_id) at = i; });
    return { at: at, now: gs[at], prev: gs[at - 1], next: gs[at + 1], past: gs.filter(function (g) { return g.opened; }).length };
  }
  A.adminScreen = function () {
    var t = tab(), s = A.adm, title = A.find(tabs, function (x) { return x[0] === t; })[1];
    var h = '<aside class="side"><a class="brand" href="#/overview"><img src="img/logo-light.png" alt="BizHackathon" width="184" height="50"></a><nav aria-label="Admin">' + tabs.map(function (x) {
      return '<a href="#/' + x[0] + '"' + (x[0] === t ? ' aria-current="page"' : '') + '>' + A.i(x[2]) + '<span>' + x[1] + '</span></a>'; }).join('') + '</nav>' +
      (s ? '<p class="side-foot"><b>' + esc(s.event.name) + '</b><br>' + esc(s.event.dates) + '</p>' : '') + '</aside><div class="veil" data-do="menu"></div>';
    h += '<div class="stage"><header class="top-bar"><button type="button" class="icon-btn burger" data-do="menu" aria-label="Menu">' + A.i('menu', 22) + '</button><h1>' + title + '</h1>' +
      (s ? '<div class="top-status" role="status">' + status(s.event, place().now) + '</div><div class="who"><span class="avatar" aria-hidden="true">' + A.person(s.me.name) + '</span><span class="who-name"><b>' + esc(s.me.name) + '</b><small>Administrator</small></span>' +
        '<button type="button" class="icon-btn" data-do="admin-out" aria-label="Sign out" title="Sign out">' + A.i('log-out') + '</button></div>' : '') + '</header>';
    if (A.offline) h += '<p class="note warn strip" role="status">' + A.i('wifi-off') + '<span>No internet. This screen may be out of date. Trying again.</span></p>';
    if (!s) return h + '<main class="body">' + (A.offline ? '' : '<p class="hide" role="status">Loading</p>') + '<div class="cols"><div class="bone" style="height:118px"></div><div class="bone" style="height:118px"></div><div class="bone" style="height:118px"></div></div><div class="bone" style="height:340px"></div></main></div>';
    return h + '<main class="body ' + t + '">' + { overview: overview, live: live, results: resultsScreen, rubric: rubricScreen, people: people, settings: settingsScreen }[t]() + '</main></div>';
  };

  // Who should score a group, and who has. One entry for each kind of evaluator.
  function tally(now) {
    var s = A.adm, e = s.event, out = [], logins = {};
    s.people.forEach(function (p) { if (p.role === 'student') logins[p.group_id] = p; });
    function has(p) { return !!p && p.scored.indexOf(now.id) >= 0; }
    ['academic', 'mentor', 'volunteer'].forEach(function (r) {
      if (r === 'volunteer' && !e.volunteers_score) return;
      var list = s.people.filter(function (p) { return p.role === r; });
      if (list.length) out.push({ role: r, list: list.map(function (p) { return { name: p.name, on: has(p) }; }) });
    });
    out.push({ role: 'student', list: s.groups.filter(function (g) { return g.id !== now.id && (!e.own_section_only || g.section === now.section); }).map(function (g) { return { name: g.code, on: has(logins[g.id]) }; }) });
    out.forEach(function (x) { x.did = x.list.filter(function (p) { return p.on; }).length; x.all = x.list.length; });
    return out;
  }
  function count(gs, key) { return gs.reduce(function (n, g) { return n + g[key]; }, 0); }
  function stat(icon, label, value, note, extra) {
    return '<div class="panel stat"><p class="stat-label">' + A.i(icon, 18) + label + '</p><p class="stat-value">' + value + '</p>' + (extra || '') + '<p class="soft">' + note + '</p></div>';
  }

  // ------------------------------------------------------------ overview
  function overview() {
    var s = A.adm, e = s.event, gs = s.groups, p = place(), now = p.now, h = '';
    var sum = { student: gs.length, academic: 0, mentor: 0, volunteer: 0 };
    s.people.forEach(function (x) { if (x.role !== 'student' && x.role !== 'admin') sum[x.role]++; });
    var evaluators = sum.student + sum.academic + sum.mentor + (e.volunteers_score ? sum.volunteer : 0), got = count(gs, 'scored'), want = count(gs, 'expected');
    h += '<div class="cols stats">' + stat('trophy', 'Total groups', gs.length, A.plural(sections(gs).length, 'section', 'sections')) +
      stat('users', 'Total evaluators', evaluators, sum.academic + ' academics, ' + sum.mentor + ' mentors, ' + sum.student + ' groups' + (e.volunteers_score ? ', ' + sum.volunteer + ' volunteers' : '')) +
      stat('circle-check', 'Evaluations completed', got, 'out of ' + want + ' expected') + stat('clock', 'Evaluations pending', want - got, now ? (now.expected - now.scored) + ' of them for Group ' + esc(now.code) : 'The event has not started') +
      stat('chart-column', 'Event progress', (gs.length ? Math.round(p.past / gs.length * 100) : 0) + '%', p.past + ' of ' + gs.length + ' groups presented', A.meter('event', p.past, gs.length, 'Groups presented', 'hot')) + '</div>';
    h += '<div class="cols wide"><section class="now flat">' + A.arc + '<div class="now-top"><span>' + (e.locked ? 'Event finished' : now ? 'Presenting now' : 'Not started yet') + '</span>' + status(e, now) + '</div>' +
      (now && !e.locked ? '<p class="now-code">' + esc(now.code) + '</p><h2>' + esc(now.idea || 'No title yet') + '</h2><p>' + now.scored + ' of ' + now.expected + ' evaluations received.' + (p.next ? ' Next is Group ' + esc(p.next.code) + '.' : ' This is the last group.') + '</p>' :
        '<h2>' + (e.locked ? 'All scores are locked' : gs.length ? 'Ready when you are' : 'Add the groups first') + '</h2><p>' + (e.locked ? 'The final grades are in Results.' : gs.length ? 'Open Live event to show the first group.' : 'Open People to add them.') + '</p>') +
      '<a class="btn" href="#/' + (e.locked ? 'results' : gs.length ? 'live' : 'people') + '">' + (e.locked ? 'Go to Results' : gs.length ? 'Go to Live event' : 'Go to People') + A.i('arrow-right', 18, true) + '</a></section>';
    // Evaluations received so far, for the groups that have presented
    var shown = gs.filter(function (g) { return g.opened; }), by = {};
    shown.forEach(function (g) { tally(g).forEach(function (t) { var b = by[t.role] = by[t.role] || { did: 0, all: 0 }; b.did += t.did; b.all += t.all; }); });
    h += '<section class="panel"><h2>Evaluations by type</h2><p class="soft">For the groups that have presented so far.</p>' + (shown.length ? kinds(by) : '<p class="blank">Nothing yet. The bars fill up when the first group is scored.</p>') + '</section></div>';
    var todo = [], points = count(s.criteria.map(function (c) { return { p: +c.points }; }), 'p'), none = s.people.filter(function (x) { return !x.has_code && (x.role !== 'volunteer' || e.volunteers_score); }).length;
    if (gs.concat(s.people).some(function (x) { return x.is_sample && x.role !== 'admin'; })) todo.push(['info', 'The groups and people are still sample data.', 'settings', 'Open Settings']);
    if (none) todo.push(['key-round', A.plural(none, 'person or group has', 'people and groups have') + ' no access code yet.', 'people', 'Open People']);
    if (points !== 100) todo.push(['clipboard-list', 'The rubric adds up to ' + +points.toFixed(2) + ' points, not 100.', 'rubric', 'Open Rubric']);
    var late = shown.filter(function (g) { return g.id !== e.current_group_id && g.scored < g.expected; });
    if (late.length) todo.push(['triangle-alert', 'Still missing evaluations: ' + late.slice(0, 8).map(function (g) { return g.code + ' (' + (g.expected - g.scored) + ')'; }).join(', ') + (late.length > 8 ? ' and ' + (late.length - 8) + ' more' : '') + '.', 'live', 'Open Live event']);
    return h + '<section class="panel flush"><h2>Good to know</h2>' + (todo.length ? '<ul class="todo">' + todo.map(function (x) { return '<li>' + A.i(x[0]) + '<span>' + esc(x[1]) + '</span><a href="#/' + x[2] + '">' + x[3] + '</a></li>'; }).join('') + '</ul>' : '<p class="blank">Everything is in order.</p>') + '</section>';
  }
  function kinds(by) {
    return '<div class="kinds">' + ['academic', 'mentor', 'student', 'volunteer'].filter(function (r) { return by[r]; }).map(function (r) {
      var b = by[r]; return '<div><p class="spread"><span>' + roles[r][1] + '</span><span><b>' + b.did + '</b> of ' + b.all + '</span></p>' + A.meter('kind-' + r, b.did, b.all, roles[r][1]) + '</div>'; }).join('') + '</div>';
  }

  // ------------------------------------------------------------ live event
  function live() {
    var s = A.adm, e = s.event, gs = s.groups, p = place(), now = p.now, h = '<div class="cols live-top"><section class="now">' + A.arc;
    if (e.locked) {
      h += '<div class="now-top"><span>Event finished</span>' + status(e, now) + '</div><h2>All scores are locked</h2><p>Nobody can change a score now. See the grades in Results.</p><div class="controls"><button type="button" class="btn big glass" data-do="unlock">' + A.i('lock-open', 18) + 'Unlock scores</button></div>';
    } else if (!now) {
      h += '<div class="now-top"><span>Not started yet</span>' + status(e, now) + '</div><h2>' + (gs.length ? 'Ready when you are' : 'Add the groups first') + '</h2><p>' + (gs.length ? 'Show the first group to begin.' : 'Open People to add them.') + '</p>' +
        (gs.length ? '<div class="controls"><button type="button" class="btn big" data-do="live" data-x="next">' + A.i('play', 18) + 'Show Group ' + esc(gs[0].code) + '</button></div>' : '');
    } else {
      h += '<div class="now-top"><span>Presenting now</span>' + status(e, now) + '</div><p class="now-code">' + esc(now.code) + '</p><h2>' + esc(now.idea || 'No title yet') + '</h2><p>' + (e.scoring_open ? 'Everyone can score this group.' : now.opened ? 'Nobody can score this group until you open it again.' : 'Open scoring when the presentation ends.') + '</p>' +
        '<div class="controls"><button type="button" class="btn big' + (e.scoring_open ? ' white' : '') + '" data-do="live" data-x="' + (e.scoring_open ? 'close' : 'open') + '" data-key="toggle">' + A.i(e.scoring_open ? 'pause' : 'play', 18) + (e.scoring_open ? 'Close scoring' : 'Open scoring') + '</button></div><div class="controls">' +
        (p.prev ? '<button type="button" class="btn glass" data-do="live" data-x="previous" data-key="prev">' + A.i('skip-back', 18) + 'Previous group</button>' : '') +
        (p.next ? '<button type="button" class="btn glass" data-do="live" data-x="next" data-key="next">Next group' + A.i('skip-forward', 18, true) + '</button>' : '<button type="button" class="btn glass" data-do="lock" data-key="next">' + A.i('lock', 18) + 'Finish and lock</button>') + '</div>';
    }
    h += '</section>';
    if (now) {
      var ts = tally(now), wait = now.expected - now.scored;
      h += '<div class="live-side"><section class="panel total"><div class="spread"><h2>Evaluations for ' + esc(now.code) + '</h2><p class="big-count"><b>' + now.scored + '</b> of ' + now.expected + '</p></div>' + A.meter('now' + now.id, now.scored, now.expected, 'Evaluations received', 'hot') +
        '<p class="soft">' + (wait ? A.plural(wait, 'evaluation is', 'evaluations are') + ' still pending.' : 'Everyone has scored this group.') + '</p></section><div class="cols three">' + ts.map(function (t) {
          return '<section class="panel kind"><p class="stat-label">' + roles[t.role][1] + '</p><p class="stat-value">' + t.did + '<small> of ' + t.all + '</small></p>' + A.meter('live-' + t.role + now.id, t.did, t.all, roles[t.role][1]) + '<p class="soft">' + (t.all - t.did ? (t.all - t.did) + ' pending' : 'All submitted') + '</p></section>'; }).join('') + '</div></div></div>';
      h += '<section class="panel"><div class="spread"><h2>Who has scored ' + esc(now.code) + '</h2><p class="key"><span class="seat on">' + A.i('check', 14) + 'Submitted</span><span class="seat">' + A.i('clock', 14) + 'Pending</span></p></div>' + ts.map(function (t) {
        return '<h3>' + roles[t.role][1] + '</h3><div class="seats">' + t.list.map(function (x) { return '<span class="seat' + (x.on ? ' on' : '') + '" role="img" aria-label="' + esc((t.role === 'student' ? 'Group ' : '') + x.name + (x.on ? ' has submitted' : ' is pending')) + '">' + A.i(x.on ? 'check' : 'clock', 14) + esc(x.name) + '</span>'; }).join('') + '</div>'; }).join('') + '</section>';
    } else h += '</div>';
    if (gs.length) {
      var togo = gs.length - p.at - 1;
      h += '<section class="panel"><div class="spread"><h2>Running order</h2><p class="soft">' + (togo ? A.plural(togo, 'group', 'groups') + ' to go' : 'This is the last group') + '</p></div><p class="soft">Choose a group to show it out of order. The small numbers are evaluations received.</p>' + sections(gs).map(function (sec) {
        return '<h3>Section ' + esc(sec[0].section) + '</h3><div class="cells">' + sec.map(function (g) {
          var is = g === now;
          return '<button type="button" class="cell' + (is ? ' now-cell' : g.opened ? ' past' : '') + '" data-do="jump" data-x="' + g.id + '" data-key="c' + g.id + '"' + (e.locked ? ' disabled' : '') +
            ' aria-label="Group ' + esc(g.code) + (is ? ', presenting' : g.opened ? ', has presented, ' + g.scored + ' of ' + g.expected + ' evaluations' : ', not presented yet') + '"><b>' + esc(g.code) + '</b><small>' + (is ? 'On stage' : g.opened ? g.scored + '/' + g.expected : 'Waiting') + '</small></button>';
        }).join('') + '</div>'; }).join('') +
        (e.locked || !now || !p.next ? '' : '<button type="button" class="btn line" data-do="lock">' + A.i('lock', 18) + 'Finish and lock all scores</button>') + '</section>';
    }
    return h;
  }
  function sections(gs) {
    var by = {}, out = [];
    gs.forEach(function (g) { if (!by[g.section]) { by[g.section] = []; out.push(by[g.section]); } by[g.section].push(g); });
    return out;
  }
  A.does.live = function (what, el) { el.disabled = true; act('admin_live', { p_action: what }, '', function () { el.disabled = false; }); };
  A.does.jump = function (id) {
    if (id === A.adm.event.current_group_id) return;
    A.ask({ title: 'Show Group ' + group(id).code + ' now?', text: 'Every phone switches to this group. Scoring stays closed until you open it.', ok: 'Show group' }, function () { act('admin_live', { p_action: 'go', p_group: id }); });
  };
  A.does.lock = function () {
    var left = 0, some = 0; A.adm.groups.forEach(function (g) { if (g.expected > g.scored) { left += g.expected - g.scored; some++; } });
    A.ask({ title: 'Lock all scores?', ok: 'Lock scores', text: (left ? A.plural(left, 'score is', 'scores are') + ' still missing across ' + A.plural(some, 'group', 'groups') + '. ' : 'Every expected score is in. ') + 'After this, nobody can add or change a score. You can unlock again if you need to.' },
      function () { act('admin_live', { p_action: 'lock' }, 'Scores are locked'); });
  };
  A.does.unlock = function () {
    A.ask({ title: 'Unlock the scores?', text: 'Everyone can change their scores again. To help just one person, use People and choose Let them score.', ok: 'Unlock' }, function () { act('admin_live', { p_action: 'unlock' }, 'Scores are unlocked'); });
  };

  // ------------------------------------------------------------ results
  function num(v, d) { return v === null || v === undefined ? '<span class="soft">-</span>' : Number(v).toFixed(d === undefined ? 1 : d); }
  function loadResults() {
    A.call('admin_results', { p_token: A.get('token') }, function (err, data) { if (!err) { results = data; if (tab() === 'results') A.render(); } else if (!err.net) A.toast(err.text, true); });
  }
  function resultsScreen() {
    var s = A.adm, e = s.event, tools = '<div class="tools">' + (e.locked ? '<button type="button" class="btn line" data-do="unlock">' + A.i('lock-open', 18) + 'Unlock scores</button>' : '<button type="button" class="btn line" data-do="lock">' + A.i('lock', 18) + 'Lock scores</button>');
    if (!seeGrades) {
      return '<section class="panel hidden-grades"><span class="ring wait">' + A.i('eye-off', 36) + '</span><h2>Grades are hidden</h2><p>Only admins can see grades. Check that this screen is not on the projector before you show them.</p>' + tools +
        '<button type="button" class="btn" data-do="grades">' + A.i('eye', 18) + 'Show grades</button></div></section>';
    }
    var h = '<div class="note seen" role="status">' + A.i('eye') + '<span><b>Grades are visible on this screen.</b> ' + (e.locked ? 'These are the final grades. Scores are locked.' : 'Grades so far. They keep changing until the scores are locked.') + '</span>' + tools +
      (A.inApp || !results || !results.length ? '' : '<button type="button" class="btn line" data-do="csv">' + A.i('download', 18) + 'Download CSV</button>') + '<button type="button" class="btn navy" data-do="grades">' + A.i('eye-off', 18) + 'Hide grades</button></div></div>';
    if (!results) return h + '<p class="hide" role="status">Working out the grades</p><div class="cols"><div class="bone" style="height:150px"></div><div class="bone" style="height:150px"></div><div class="bone" style="height:150px"></div></div><div class="bone" style="height:420px"></div>';
    if (!results.length) return h + '<section class="panel"><div class="empty">' + A.i('inbox', 32) + '<h2>No scores yet</h2><p>Grades appear here as soon as the first evaluation is saved.</p></div></section>';
    var vol = e.volunteers_score, missing = s.groups.filter(function (g) { return !A.find(results, function (r) { return r.group_id === g.id; }); });
    var top = results.filter(function (r) { return r.place && r.place <= 3; });
    h += '<div class="cols podium">' + top.slice(0, 6).map(function (r) {
      return '<section class="panel p' + r.place + '"><p class="medal">' + A.i(r.place === 1 ? 'trophy' : 'medal', 18) + ['First', 'Second', 'Third'][r.place - 1] + ' place</p><div class="spread"><p class="stat-value">' + esc(r.code) + '</p><p class="stat-value">' + num(r.grade, 2) + '</p></div><p>' + esc(r.idea || 'No title yet') + '</p></section>'; }).join('') + '</div>';
    h += '<section class="panel flush"><h2>Leaderboard</h2><table class="grades"><thead><tr><th>Position</th><th>Group</th><th class="n">Final grade</th><th class="n m">Academics</th><th class="n m">Mentors</th><th class="n m">Groups</th>' + (vol ? '<th class="n m">Volunteers</th>' : '') + '<th class="m">Evaluations</th></tr></thead><tbody>';
    results.forEach(function (r) {
      var on = openRow === r.group_id, g = group(r.group_id), want = g ? g.expected : r.reviews, got = g ? g.scored : r.reviews;
      h += '<tr class="' + (on ? 'on' : '') + '"><td><span class="rank r' + r.place + '">' + (r.place || '-') + '</span></td><td><button type="button" class="g-btn" data-do="row" data-x="' + r.group_id + '" aria-expanded="' + on + '" data-key="g' + r.group_id + '"><span class="code">' + esc(r.code) + '</span><span class="g-name">' + esc(r.idea || 'No title yet') + '</span>' + A.i('chevron-down', 18) + '</button></td>' +
        '<td class="n grade">' + num(r.grade, 2) + '</td><td class="n m">' + num(r.academic) + '</td><td class="n m">' + num(r.mentor) + '</td><td class="n m">' + num(r.student) + '</td>' + (vol ? '<td class="n m">' + num(r.volunteer) + '</td>' : '') +
        '<td class="m recv"><span>' + got + ' of ' + want + '</span>' + A.meter('res' + r.group_id, got, want, 'Evaluations received for ' + r.code) + '</td></tr>';
      if (on) {
        h += '<tr class="more"><td colspan="' + (vol ? 8 : 7) + '"><p class="only-small">Academics ' + num(r.academic) + ', mentors ' + num(r.mentor) + ', groups ' + num(r.student) + (vol ? ', volunteers ' + num(r.volunteer) : '') + '. ' + got + ' of ' + want + ' evaluations.</p><div class="crit">' + s.criteria.map(function (c) {
          var v = (r.criteria || {})[c.id];
          return '<div><p class="spread"><span>' + esc(c.name) + '</span><b>' + (v === undefined ? '-' : Math.round(v)) + '</b></p>' + A.meter('crit' + r.group_id + c.id, v || 0, 100, c.name) + '</div>'; }).join('') + '</div>' +
          '<p class="soft">Average level for each criterion, out of 100, before strictness is evened out.</p>' +
          (r.left_out.length ? '<p><b>Not counted, because they mentor this group:</b> ' + esc(r.left_out.join(', ')) + '</p>' : '') +
          (r.comments.length ? '<ul class="comments">' + r.comments.map(function (c) { return '<li>' + A.i('message-square', 16) + '<span><b>' + esc(c.name) + '</b> ' + esc(c.text) + '</span></li>'; }).join('') + '</ul>' : '<p class="soft">No comments.</p>') + '</td></tr>';
      }
    });
    h += '</tbody></table>' + (missing.length ? '<p class="soft pad">No scores yet: ' + esc(missing.map(function (g) { return g.code; }).join(', ')) + '</p>' : '') +
      '<p class="soft pad">Weights: academics ' + +e.weight_academic + ', mentors ' + +e.weight_mentor + ', groups ' + +e.weight_student + (vol ? ', volunteers ' + +e.weight_volunteer : '') + '. Strict and generous scoring is ' + (e.adjust_strictness ? '' : 'not ') + 'evened out. Equal grades are placed by the academics.</p></section>';
    return h + charts(vol);
  }
  // Charts use only the calculated results above. Every value is also in the leaderboard.
  function charts(vol) {
    var rs = results.filter(function (r) { return r.grade !== null; }), h = '';
    if (!rs.length) return '';
    h += '<div class="cols wide"><section class="panel"><h2>Group performance</h2><p class="soft">Final grade out of 100.</p><div class="bars-h">' + rs.map(function (r) {
      return '<div data-tip="' + esc(r.code + ' ' + (r.idea || '') + ': ' + Number(r.grade).toFixed(2)) + '"><span class="code">' + esc(r.code) + '</span><span class="track"><i data-w="' + Math.max(0, Math.min(100, +r.grade)) + '" data-m="perf' + r.group_id + '"></i></span><b>' + Number(r.grade).toFixed(1) + '</b></div>'; }).join('') + '</div></section>';
    var series = [['academic', 'Academics'], ['mentor', 'Mentors'], ['student', 'Student groups']].concat(vol ? [['volunteer', 'Volunteers']] : []);
    h += '<section class="panel"><h2>How evaluators compare</h2><p class="soft">Average from each type of evaluator, out of 100. Dots far apart mean they disagreed.</p><p class="legend">' + series.map(function (x) { return '<span><i class="s-' + x[0] + '"></i>' + x[1] + '</span>'; }).join('') + '</p><div class="dots">' + rs.map(function (r) {
      var tip = series.filter(function (x) { return r[x[0]] !== null && r[x[0]] !== undefined; }).map(function (x) { return x[1].toLowerCase() + ' ' + Number(r[x[0]]).toFixed(1); }).join(', ');
      return '<div data-tip="' + esc(r.code + ': ' + tip) + '"><span class="code">' + esc(r.code) + '</span><span class="track">' + series.map(function (x) { var v = r[x[0]]; return v === null || v === undefined ? '' : '<i class="s-' + x[0] + '" style="left:' + Math.max(0, Math.min(100, +v)) + '%"></i>'; }).join('') + '</span></div>'; }).join('') +
      '<div class="axis"><span class="code"></span><span class="track"><em style="left:0">0</em><em style="left:25%">25</em><em style="left:50%">50</em><em style="left:75%">75</em><em style="left:100%">100</em></span></div></div></section></div>';
    var bins = []; for (var b = 0; b < 10; b++) bins.push(0);
    rs.forEach(function (r) { bins[Math.max(0, Math.min(9, Math.floor(+r.grade / 10)))]++; });
    var most = Math.max.apply(null, bins), from = 0; while (from < 9 && !bins[from]) from++; from = Math.min(from, 5);
    h += '<div class="cols wide"><section class="panel"><h2>Score distribution</h2><p class="soft">How many groups have a final grade in each range.</p><div class="hist">' + bins.slice(from).map(function (n, k) {
      var lo = (k + from) * 10, label = lo + ' to ' + (lo === 90 ? 100 : lo + 9.99);
      return '<div data-tip="' + A.plural(n, 'group', 'groups') + ', grade ' + label + '"><b>' + (n || '') + '</b><i style="height:' + (n ? Math.max(4, n / most * 120) : 0) + 'px"></i><span>' + lo + '</span></div>'; }).join('') + '</div><p class="soft center">Final grade, each bar covers 10 points</p></section>';
    var by = {}; A.adm.groups.forEach(function (g) { if (g.opened || g.scored) tally(g).forEach(function (t) { var x = by[t.role] = by[t.role] || { did: 0, all: 0 }; x.did += t.did; x.all += t.all; }); });
    return h + '<section class="panel"><h2>Evaluation completion</h2><p class="soft">Evaluations received for the groups that have presented.</p>' + kinds(by) + '</section></div>';
  }
  A.does.grades = function () { seeGrades = !seeGrades; if (seeGrades) loadResults(); A.render(); };
  A.does.row = function (id) { openRow = openRow === id ? null : id; A.render(); };
  setInterval(function () { if (A.adm && seeGrades && tab() === 'results' && !document.hidden) loadResults(); }, 10000);
  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function csv(rows) {
    return rows.map(function (r) { return r.map(function (v) {
      v = v === null || v === undefined ? '' : String(v);
      if (/^[=+@\t\r]|^-(?![\d.]+$)/.test(v)) v = "'" + v;     // stops a spreadsheet from running a comment as a formula
      return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
  }
  A.does.csv = function () {
    var cs = A.adm.criteria;
    download(A.adm.event.name.replace(/[^\w-]+/g, '-') + '-results.csv', csv([['Place', 'Group', 'Idea', 'Grade', 'Academics', 'Mentors', 'Student groups', 'Volunteers', 'Scores counted'].concat(cs.map(function (c) { return c.name; }), ['Comments'])].concat(results.map(function (r) {
      return [r.place, r.code, r.idea, r.grade, r.academic, r.mentor, r.student, r.volunteer, r.reviews].concat(cs.map(function (c) { return (r.criteria || {})[c.id]; }), [r.comments.map(function (c) { return c.name + ': ' + c.text; }).join('\n')]); }))));
  };

  // ------------------------------------------------------------ rubric
  var lv = ['excellent', 'good', 'fair', 'weak'];
  function total() { return rubric.list.reduce(function (n, c) { return n + (+c.points || 0); }, 0); }
  function rubricScreen() {
    if (!rubric || !rubric.changed) rubric = { list: JSON.parse(JSON.stringify(A.adm.criteria)), changed: false, open: rubric ? rubric.open : -1 };
    var h = '<div class="intro"><p>Evaluators see the names and descriptions, never the points. Finish the rubric before the first presentation, because removing a criterion also removes its scores.</p><button type="button" class="btn line" data-do="crit-add">' + A.i('plus', 18) + 'Add criterion</button></div><form data-submit="save-rubric" id="rubric" novalidate>';
    rubric.list.forEach(function (c, i) {
      var open = rubric.open === i;
      h += '<section class="panel crit-card"><div class="spread"><h2>' + esc(c.name || 'New criterion') + '</h2><div class="tools"><span class="points"><b>' + (+c.points || 0) + '</b> points</span>' +
        (i ? '<button type="button" class="icon-btn" data-do="crit-up" data-x="' + i + '" aria-label="Move ' + esc(c.name) + ' up" title="Move up">' + A.i('arrow-up', 18) + '</button>' : '') +
        (i < rubric.list.length - 1 ? '<button type="button" class="icon-btn" data-do="crit-down" data-x="' + i + '" aria-label="Move ' + esc(c.name) + ' down" title="Move down">' + A.i('arrow-down', 18) + '</button>' : '') +
        '<button type="button" class="btn line small" data-do="crit-edit" data-x="' + i + '" data-key="ce' + i + '" aria-expanded="' + open + '">' + (open ? A.i('check', 16) + 'Done' : A.i('pencil', 16) + 'Edit') + '</button></div></div>';
      if (open) {
        h += '<div class="fields"><p class="f-name"><label for="n' + i + '">Name</label><input id="n' + i + '" data-i="' + i + '" data-f="name" value="' + esc(c.name) + '" maxlength="80"></p>' +
          '<p class="f-num"><label for="pt' + i + '">Maximum points</label><input id="pt' + i + '" data-i="' + i + '" data-f="points" type="number" min="1" max="1000" step="any" inputmode="decimal" value="' + esc(+c.points || '') + '"></p></div><div class="fields">' +
          lv.map(function (f, j) { return '<p class="f-half"><label for="' + f + i + '">' + A.levels[j] + '</label><input id="' + f + i + '" data-i="' + i + '" data-f="' + f + '" value="' + esc(c[f]) + '" maxlength="200"></p>'; }).join('') + '</div>' +
          (rubric.list.length > 1 ? '<button type="button" class="btn text bad" data-do="crit-del" data-x="' + i + '">' + A.i('trash-2', 18) + 'Remove this criterion</button>' : '');
      } else h += '<dl class="lv">' + lv.map(function (f, j) { return '<div><dt>' + A.levels[j] + '</dt><dd>' + (c[f] ? esc(c[f]) : '<span class="soft">No description</span>') + '</dd></div>'; }).join('') + '</dl>';
      h += '</section>';
    });
    return h + '<div class="savebar"><p><span class="stat-value" id="sum">' + +total().toFixed(2) + '</span> points in total<span id="unsaved"' + (rubric.changed ? '' : ' hidden') + '>. Not saved yet.</span></p><div class="tools">' +
      (rubric.changed ? '<button type="button" class="btn line" data-do="crit-undo">Discard changes</button>' : '') + '<button type="submit" class="btn">Save rubric</button></div></div></form>';
  }
  document.addEventListener('input', function (e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-f');
    if (!f || !rubric) return;
    rubric.list[+e.target.getAttribute('data-i')][f] = e.target.value; rubric.changed = true;
    A.$('#sum').textContent = +total().toFixed(2); A.$('#unsaved').hidden = false;
  });
  A.does['crit-edit'] = function (i) { rubric.open = rubric.open === +i ? -1 : +i; A.render(); var f = A.$('#n' + i); if (f) f.focus(); };
  A.does['crit-undo'] = function () { rubric = null; A.render(); };
  A.does['crit-add'] = function () { rubric.list.push({ name: '', points: '', excellent: '', good: '', fair: '', weak: '' }); rubric.changed = true; rubric.open = rubric.list.length - 1; A.render(); A.$('#n' + rubric.open).focus(); };
  function swap(i, j) { var c = rubric.list[i]; rubric.list[i] = rubric.list[j]; rubric.list[j] = c; if (rubric.open === i) rubric.open = j; else if (rubric.open === j) rubric.open = i; rubric.changed = true; A.render(); }
  A.does['crit-up'] = function (i) { swap(+i, +i - 1); };
  A.does['crit-down'] = function (i) { swap(+i, +i + 1); };
  A.does['crit-del'] = function (i) { rubric.list.splice(+i, 1); rubric.changed = true; rubric.open = -1; A.render(); };
  A.does['save-rubric'] = function () {
    for (var i = 0; i < rubric.list.length; i++) if (!String(rubric.list[i].name).trim() || !(+rubric.list[i].points > 0)) { rubric.open = i; A.render(); return A.toast('Every criterion needs a name and more than 0 points.', true); }
    var gone = A.adm.criteria.filter(function (c) { return !A.byId(rubric.list, c.id); }), any = A.adm.people.some(function (p) { return p.scored.length; });
    function save() { act('admin_save_criteria', { p_criteria: rubric.list }, 'Rubric saved', function (err) { if (!err) { A.adm.criteria = rubric.list; rubric = null; A.render(); } }); }
    if (gone.length && any) A.ask({ title: 'Remove ' + gone.map(function (c) { return c.name; }).join(', ') + '?', text: 'The scores people already gave for ' + (gone.length === 1 ? 'it' : 'them') + ' are deleted too. This cannot be undone.', ok: 'Remove and save', danger: true }, save);
    else save();
  };

  // ------------------------------------------------------------ people
  function people() {
    if (codes) return codeSheet();
    var s = A.adm, n = { all: 0 };
    s.people.forEach(function (p) { n[p.role] = (n[p.role] || 0) + 1; n.all++; });
    var h = '<div class="intro"><p>Every academic, mentor and admin has a personal code. Each student group shares one code and gives one evaluation for each other group.</p></div>' +
      '<div class="tools left"><button type="button" class="btn" data-do="make-codes">' + A.i('key-round', 18) + 'Make access codes</button><button type="button" class="btn line" data-do="paste">' + A.i('clipboard-paste', 18) + 'Paste from a sheet</button>' +
      '<button type="button" class="btn line" data-do="edit-person" data-x="">' + A.i('user-plus', 18) + 'Add a person</button><button type="button" class="btn line" data-do="edit-group" data-x="">' + A.i('plus', 18) + 'Add a group</button></div>';
    if (s.groups.some(function (g) { return g.is_sample; })) h += '<p class="note">' + A.i('info') + '<span>These are made-up sample groups and people. When you have the real list, open Settings and clear the sample data.</span></p>';
    h += '<section class="panel flush"><div class="filters"><div class="chips" role="group" aria-label="Show">' + ['all', 'academic', 'mentor', 'student', 'volunteer', 'admin'].filter(function (r) { return n[r]; }).map(function (r) {
      return '<button type="button" class="chip" aria-pressed="' + (find.role === r) + '" data-do="show-role" data-x="' + r + '" data-key="fr' + r + '">' + (r === 'all' ? 'Everyone' : roles[r][1]) + ' <span>' + n[r] + '</span></button>'; }).join('') + '</div>' +
      '<div class="finders"><div class="search">' + A.i('search', 18) + '<label class="hide" for="find">Search people</label><input id="find" type="search" placeholder="Search by name, group or idea" value="' + esc(find.text) + '" autocomplete="off"></div>' +
      '<label class="hide" for="access">Access</label><select id="access">' + [['all', 'Any access status'], ['none', 'No code yet'], ['code', 'Has a code'], ['in', 'Signed in']].map(function (o) { return '<option value="' + o[0] + '"' + (find.access === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>' +
      '<div id="list">' + peopleList() + '</div></section>';
    return h;
  }
  function peopleList() {
    var s = A.adm, e = s.event, q = find.text.trim().toLowerCase(), order = ['academic', 'mentor', 'student', 'volunteer', 'admin'];
    var rows = s.people.map(function (p) {
      var g = p.group_id && group(p.group_id), all = 0;
      s.groups.forEach(function (x) { if (p.role === 'student' ? g && x.id !== g.id && (!e.own_section_only || x.section === g.section) : p.role !== 'admin' && (p.role !== 'volunteer' || e.volunteers_score)) all++; });
      return { p: p, g: g, all: all, name: g ? 'Group ' + g.code : p.name, about: g ? [g.idea, g.members].filter(Boolean).join('. ') : p.role === 'mentor' ? (p.mentors.length ? 'Mentors ' + p.mentors.map(function (id) { var x = group(id); return x ? x.code : ''; }).join(', ') : 'No groups chosen') : '' };
    }).filter(function (r) {
      var a = find.access;
      return (find.role === 'all' || r.p.role === find.role) && (a === 'all' || (a === 'none' ? !r.p.has_code : a === 'in' ? r.p.signed_in : r.p.has_code)) && (!q || (r.name + ' ' + r.about + ' ' + roles[r.p.role][0]).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { return order.indexOf(a.p.role) - order.indexOf(b.p.role); });
    if (!rows.length) return '<div class="empty">' + A.i('search', 28) + '<h2>Nobody matches</h2><p>Try another name or change the filters.</p></div>';
    return '<table class="people"><thead><tr><th>Name</th><th>Role</th><th>Evaluations given</th><th>Access</th><th><span class="hide">Actions</span></th></tr></thead><tbody>' + rows.map(function (r) {
      var p = r.p, edit = r.g ? ['edit-group', r.g.id] : ['edit-person', p.id];
      return '<tr><td class="p-name"><span class="avatar" aria-hidden="true">' + (r.g ? esc(r.g.code) : A.person(p.name)) + '</span><span><b>' + esc(r.name) + '</b>' + (r.about ? '<small>' + esc(r.about) + '</small>' : '') + '</span></td>' +
        '<td data-l="Role">' + A.badge('role-' + p.role, '', roles[p.role][0]) + '</td>' +
        '<td data-l="Evaluations" class="recv">' + (r.all ? '<span>' + p.scored.length + ' of ' + r.all + '</span>' + A.meter('p' + p.id, p.scored.length, r.all, 'Evaluations given by ' + r.name) : '<span class="soft">Does not score</span>') + '</td>' +
        '<td data-l="Access">' + (p.signed_in ? A.badge('good', 'check', 'Signed in') : p.has_code ? A.badge('plain', 'key-round', 'Has a code') : A.badge('warn', '', 'No code yet')) + (p.reopened ? ' ' + A.badge('hot', 'lock-open', 'Can score now') : '') + '</td>' +
        '<td class="acts">' + (e.locked && p.role !== 'admin' ? '<button type="button" class="btn text" data-do="reopen" data-x="' + p.id + '">' + (p.reopened ? 'Stop scoring' : 'Let them score') + '</button>' : '') +
        '<button type="button" class="btn text" data-do="new-code" data-x="' + p.id + '" aria-label="New code for ' + esc(p.name) + '">' + A.i('key-round', 16) + 'New code</button><button type="button" class="btn text" data-do="' + edit[0] + '" data-x="' + edit[1] + '" aria-label="Edit ' + esc(p.name) + '">' + A.i('pencil', 16) + 'Edit</button></td></tr>'; }).join('') + '</tbody></table>';
  }
  A.does['show-role'] = function (r) { find.role = r; A.render(); };
  function refind() { var l = A.$('#list'); if (l) { l.innerHTML = peopleList(); A.glide(); } }
  document.addEventListener('input', function (e) { if (e.target.id === 'find') { find.text = e.target.value; refind(); } });
  document.addEventListener('change', function (e) { if (e.target.id === 'access') { find.access = e.target.value; refind(); } });
  A.does.reopen = function (id) { var p = A.byId(A.adm.people, id); act('admin_reopen', { p_person: id, p_reopened: !p.reopened }, p.reopened ? p.name + ' can no longer score' : p.name + ' can score now'); };
  function input(id, label, value, more) { return '<label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + esc(value) + '" autocomplete="off" ' + (more || '') + '>'; }
  A.does['edit-person'] = function (id) {
    var p = A.byId(A.adm.people, id) || { role: 'academic', name: '', mentors: [] }, me = id && id === A.adm.me.id;
    A.ask({ title: id ? 'Edit ' + p.name : 'Add a person', ok: 'Save', html: input('pn', 'Name', p.name, 'maxlength="80"') +
      '<label for="pr">Role</label><select id="pr"' + (me ? ' disabled' : '') + '>' + ['academic', 'mentor', 'volunteer', 'admin'].map(function (r) { return '<option value="' + r + '"' + (r === p.role ? ' selected' : '') + '>' + roles[r][0] + '</option>'; }).join('') + '</select>' +
      '<div id="mg"' + (p.role === 'mentor' ? '' : ' hidden') + '><p class="lab">Groups they mentor</p><div class="checks">' + A.adm.groups.map(function (g) { return '<label><input type="checkbox" value="' + g.id + '"' + (p.mentors.indexOf(g.id) >= 0 ? ' checked' : '') + '>' + esc(g.code) + '</label>'; }).join('') + '</div></div>' +
      (id && !me ? '<button type="button" class="btn text bad" data-do="del-person" data-x="' + id + '">Delete this person</button>' : '') },
      function () {
        var name = A.$('#pn').value.trim(), role = A.$('#pr').value;
        if (!name) { A.dialogError('Type a name.'); return false; }
        var o = { role: role, name: name, mentors: A.all('#mg input:checked').map(function (c) { return c.value; }) };
        if (id) o.id = id;
        else if (A.find(A.adm.people, function (x) { return x.role === role && x.name.toLowerCase() === name.toLowerCase(); })) { A.dialogError('There is already a ' + roles[role][0].toLowerCase() + ' with this name.'); return false; }
        act('admin_save_people', { p_people: [o] }, 'Saved');
      });
  };
  document.addEventListener('change', function (e) { if (e.target.id === 'pr') A.$('#mg').hidden = e.target.value !== 'mentor'; });
  A.does['del-person'] = function (id) {
    var p = A.byId(A.adm.people, id), n = p.scored.length;
    A.ask({ title: 'Delete ' + p.name + '?', text: (n ? A.plural(n, 'score', 'scores') + ' from this person will be deleted too. ' : '') + 'This cannot be undone.', ok: 'Delete', danger: true }, function () { act('admin_delete_person', { p_person: id }, 'Deleted'); });
  };
  A.does['edit-group'] = function (id) {
    var g = group(id) || { section: '', number: '', idea: '', website: '', members: '' };
    A.ask({ title: id ? 'Edit Group ' + g.code : 'Add a group', ok: 'Save', html: input('gc', 'Group name, like A-1', g.code || '', 'maxlength="6"') + input('gi', 'Business idea', g.idea, 'maxlength="120"') +
      input('gw', 'Website link (optional)', g.website, 'type="url" placeholder="https://" maxlength="300"') + input('gm', 'Members (optional)', g.members, 'maxlength="500"') +
      (id ? '<button type="button" class="btn text bad" data-do="del-group" data-x="' + id + '">Delete this group</button>' : '') }, function () {
      var c = code(A.$('#gc').value);
      if (!c) { A.dialogError('Write the group as a letter and a number, like A-1.'); return false; }
      if (A.find(A.adm.groups, function (x) { return x.id !== id && x.section === c[0] && x.number === c[1]; })) { A.dialogError('Group ' + c[0] + '-' + c[1] + ' is already there.'); return false; }
      var o = { section: c[0], number: c[1], idea: A.$('#gi').value, website: link(A.$('#gw').value), members: A.$('#gm').value };
      if (id) o.id = id;
      act('admin_save_groups', { p_groups: [o] }, 'Saved');
    });
  };
  A.does['del-group'] = function (id) {
    var g = group(id);
    A.ask({ title: 'Delete Group ' + g.code + '?', text: 'Its sign-in, the scores it received (' + g.scored + ') and the scores it gave are deleted too. This cannot be undone.', ok: 'Delete', danger: true }, function () { act('admin_delete_group', { p_group: id }, 'Deleted'); });
  };
  function code(t) { var m = /^\s*(?:group\s*)?([A-Za-z])\s*-?\s*0*(\d{1,3})\s*$/i.exec(t || ''); return m && +m[2] ? [m[1].toUpperCase(), +m[2]] : null; }
  function link(t) { t = (t || '').trim(); return !t || /^https?:\/\//i.test(t) ? t : 'https://' + t; }

  // ------------------------------------------------------------ paste from Excel, Google Sheets or Claude Sheets
  A.does.paste = function () {
    A.ask({ title: 'Paste from a sheet', ok: 'Check', html: '<p>Select the rows in your sheet, copy them and paste them here. Columns in this order:</p><p><b>Groups:</b> Group, Idea, Website, Members<br><b>People:</b> Role, Name, Groups they mentor</p>' +
      '<label for="pa">Rows</label><textarea id="pa" rows="8" placeholder="A-1&#9;Campus meal sharing&#10;Mentor&#9;Name&#9;A-1, B-2"></textarea>' }, function () {
      var r = A.readRows(A.$('#pa').value);
      if (r.errors.length) { A.dialogError(r.errors.slice(0, 4).join(' ') + (r.errors.length > 4 ? ' And ' + (r.errors.length - 4) + ' more.' : '')); return false; }
      if (!r.groups.length && !r.people.length) { A.dialogError('No rows found. Copy whole rows from the sheet and paste them here.'); return false; }
      setTimeout(function () {
        A.ask({ title: 'Save these?', ok: 'Save', html: '<p>' + [r.groups.length ? A.plural(r.groups.length, 'group', 'groups') : '', r.people.length ? A.plural(r.people.length, 'person', 'people') : ''].filter(Boolean).join(' and ') + '. Anyone already in the list with the same name is updated, not added twice.</p>' +
          '<ul class="preview">' + r.groups.map(function (g) { return '<li><b>' + g.section + '-' + g.number + '</b> ' + esc(g.idea || '') + '</li>'; }).join('') + r.people.map(function (p) { return '<li><b>' + esc(p.name) + '</b> ' + roles[p.role][0] + (p.mentors.length ? ', mentors ' + esc(p.mentors.join(', ')) : '') + '</li>'; }).join('') + '</ul>' }, function () {
          function savePeople() { if (r.people.length) act('admin_save_people', { p_people: r.people }, 'Saved'); }
          if (r.groups.length) act('admin_save_groups', { p_groups: r.groups }, 'Saved', function (err) { if (!err) savePeople(); }); else savePeople();
        });
      }, 0);
    });
  };
  A.readRows = function (text) {
    var out = { groups: [], people: [], errors: [] }, seen = {};
    // Cells with line breaks arrive in quotes.
    var rows = [], row = [''], q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else q = false; } else row[row.length - 1] += c === '\n' || c === '\r' ? ' ' : c; }
      else if (c === '"' && row[row.length - 1] === '') q = true;
      else if (c === '\t') row.push('');
      else if (c === '\n') { rows.push(row); row = ['']; }
      else if (c !== '\r') row[row.length - 1] += c;
    }
    rows.push(row);
    rows.forEach(function (r, n) {
      r = r.map(function (x) { return x.replace(/\s+/g, ' ').trim(); });
      if (!r.join('')) return;
      if (/^(group|role)$/i.test(r[0])) return;                    // heading row
      var g = code(r[0]), role = r[0].toLowerCase().replace(/s$/, '');
      if (g) {
        if (!r.slice(1).join('')) return;                          // a group row nobody filled in
        if (seen[g.join('-')]) return out.errors.push('Group ' + g.join('-') + ' is there twice.');
        seen[g.join('-')] = 1;
        var o = { section: g[0], number: g[1], idea: r[1] || '' };
        if (r[2]) o.website = link(r[2]);
        if (r[3]) o.members = r[3];
        out.groups.push(o);
      } else if (role === 'academic' || role === 'mentor' || role === 'volunteer' || role === 'admin') {
        if (!r[1]) { if (r[2]) out.errors.push('Row ' + (n + 1) + ' has no name.'); return; }
        var ms = [];
        (r[2] || '').split(/[,;&]|\band\b/i).forEach(function (m) { if (!m.trim()) return; var k = code(m); if (k) ms.push(k.join('-')); else out.errors.push('Row ' + (n + 1) + ': "' + m.trim() + '" is not a group name.'); });
        out.people.push({ role: role, name: r[1], mentors: role === 'mentor' ? ms : [] });
      } else out.errors.push('Row ' + (n + 1) + ' starts with "' + r[0].slice(0, 30) + '". It should start with a group like A-1, or a role like Mentor.');
    });
    return out;
  };

  // ------------------------------------------------------------ sign-in codes
  A.does['make-codes'] = function () {
    var ps = A.adm.people.filter(function (p) { return p.id !== A.adm.me.id; }), none = ps.filter(function (p) { return !p.has_code; });
    A.ask({ title: 'Make access codes', ok: 'Make codes', html: '<p>Codes are shown one time only, so print or download them straight away. If a code gets lost, make a new one.</p>' +
      '<fieldset class="choice"><legend>For whom?</legend>' + (none.length ? '<label><input type="radio" name="w" value="none" checked>Everyone without a code (' + none.length + ')</label>' : '') +
      ['academic', 'mentor', 'student', 'volunteer'].map(function (r) { var n = ps.filter(function (p) { return p.role === r; }).length; return n ? '<label><input type="radio" name="w" value="' + r + '">' + roles[r][1] + ' (' + n + ')</label>' : ''; }).join('') +
      '<label><input type="radio" name="w" value="all"' + (none.length ? '' : ' checked') + '>Everyone (' + ps.length + ')</label></fieldset><p class="soft">Anyone who already has a code is signed out and needs the new one.</p>' }, function () {
      var w = A.$('input[name=w]:checked').value;
      makeCodes(ps.filter(function (p) { return w === 'all' || (w === 'none' ? !p.has_code : p.role === w); }));
    });
  };
  A.does['new-code'] = function (id) {
    var p = A.byId(A.adm.people, id), me = id === A.adm.me.id;
    A.ask({ title: 'New code for ' + p.name + '?', ok: 'Make new code', text: me ? 'You will be signed out here and need the new code to sign in. It is shown once.' : p.has_code ? 'The old code stops working and ' + p.name + ' is signed out.' : 'The code is shown once.' }, function () { makeCodes([p]); });
  };
  function makeCodes(list) {
    A.call('admin_new_codes', { p_token: A.get('token'), p_people: list.map(function (p) { return p.id; }) }, function (err, data) {
      if (err) return A.toast(err.text + (err.net ? ' If the old codes stopped working, make new ones again.' : ''), true);
      var self = A.find(data, function (c) { return c.id === A.adm.me.id; });
      if (self) {
        A.set('token', null);      // this sign-in has just ended, so stop refreshing before the code is written down
        A.ask({ title: 'Your new admin code', cancel: false, ok: 'I have saved it', html: '<p class="bigcode">' + esc(self.code) + '</p><p>Write it down now. You need it to sign in again.</p>' }, function () { A.signedOut(); }); return; }
      codes = data; A.render(true); A.refresh();
    });
  }
  function appLink() { return location.origin === 'null' ? '' : location.href.split('#')[0]; }
  function codeSheet() {
    if (!window.qrcode) { A.loadScript('vendor/qrcode.js', function () { window.qrcode = window.qrcode || function () { return null; }; A.render(true); }); return '<p role="status">Making the code cards</p>'; }
    var h = '<div class="noprint"><div class="note warn">' + A.i('triangle-alert') + '<span><b>' + A.plural(codes.length, 'new code', 'new codes') + ', shown one time only.</b> ' + (A.inApp ? 'Printing works from a laptop browser. Here you can only read them.' : 'Print or download them before you leave this page.') + ' Each card is a key, so give it only to the person named on it.</span></div>' +
      '<div class="tools left">' + (A.inApp ? '' : '<button type="button" class="btn" data-do="print">' + A.i('printer', 18) + 'Print the cards</button><button type="button" class="btn line" data-do="codes-csv">' + A.i('download', 18) + 'Download CSV</button>') + '<button type="button" class="btn line" data-do="codes-done">' + A.i('check', 18) + 'Done</button></div></div><div class="cards">';
    codes.forEach(function (c) {
      h += '<div class="card"><div class="qr">' + qr(appLink() + '#code=' + c.code) + '</div><div><p>' + esc(roles[c.role][0]) + '</p><h2>' + esc(c.name) + '</h2><p class="cardcode">' + esc(c.code) + '</p><p class="c-link">' + esc(appLink().replace(/^https?:\/\//, '')) + '</p></div></div>';
    });
    return h + '</div>';
  }
  function qr(text) {
    var q = window.qrcode(0, 'M'); if (!q) return '';
    q.addData(text); q.make();
    var n = q.getModuleCount(), d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) d += 'M' + x + ' ' + y + 'h1v1h-1z';
    return '<svg viewBox="-3 -3 ' + (n + 6) + ' ' + (n + 6) + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect x="-3" y="-3" width="' + (n + 6) + '" height="' + (n + 6) + '" fill="#fff"></rect><path d="' + d + '" fill="#000"></path></svg>';
  }
  A.does.print = function () { window.print(); };
  A.does['codes-csv'] = function () { download('sign-in-codes.csv', csv([['Role', 'Name', 'Code', 'Link']].concat(codes.map(function (c) { return [roles[c.role][0], c.name, c.code, appLink() + '#code=' + c.code]; })))); };
  A.does['codes-done'] = function () { A.ask({ title: 'Have you saved these codes?', text: 'They cannot be shown again.', ok: 'Yes, I have them', cancel: 'Go back' }, function () { codes = null; A.render(true); }); };
  window.addEventListener('beforeunload', function (e) { if (codes || (rubric && rubric.changed) || (settings && settings.changed)) { e.preventDefault(); e.returnValue = ''; } });

  // ------------------------------------------------------------ settings
  var switches = [['own_section_only', 'Groups score only their own section', 'Off: every group scores all the other groups.'], ['volunteers_score', 'Volunteers score too', 'Give them a weight above if you turn this on.'],
    ['adjust_strictness', 'Even out strict and generous scoring', 'Stops one very harsh or very kind person from deciding the result.'], ['count_own_mentor', "Count a mentor's score for their own groups", 'Off: they can still score and comment, but it does not change the grade.']];
  var weights = [['weight_academic', 'Academics'], ['weight_mentor', 'Mentors'], ['weight_student', 'Student groups'], ['weight_volunteer', 'Volunteers']];
  var said = { 'event: open': 'opened scoring for', 'event: close': 'closed scoring for', 'event: next': 'moved on to', 'event: previous': 'went back to', 'event: go': 'jumped to', 'event: lock': 'locked all scores', 'event: unlock': 'unlocked the scores', 'reopened scoring': 'let one person score:', 'closed scoring': 'stopped one person scoring:' };
  function logText(l) {
    var d = l.detail || {}, what = said[l.action] || l.action;
    if (/lock$/.test(l.action)) return what;
    return what + (d.group ? ' Group ' + d.group : d.person ? ' ' + d.person : d.count ? ' (' + d.count + ')' : '');
  }
  function settingsScreen() {
    if (!settings || !settings.changed) settings = JSON.parse(JSON.stringify(A.adm.event));
    var e = settings;
    function part(title, text, body) { return '<section class="set"><div class="set-about"><h2>' + title + '</h2><p class="soft">' + text + '</p></div><div class="panel">' + body + '</div></section>'; }
    return '<form data-submit="save-settings" id="settings">' +
      part('Competition information', 'Shown on every phone and on the admin screens.', '<div class="fields"><p class="f-half">' + input('sn', 'Competition name', e.name, 'data-s="name" maxlength="80" required') + '</p><p class="f-half">' + input('sd', 'Event dates', e.dates, 'data-s="dates" maxlength="80"') + '</p></div>') +
      part('Evaluation weights', 'How much each type of evaluator counts in the final grade. If a type has no evaluations yet, the others share its weight.', '<div class="fields">' + weights.map(function (w) { return '<p class="f-quarter">' + input(w[0], w[1], +e[w[0]], 'data-s="' + w[0] + '" type="number" min="0" max="100" step="any" inputmode="decimal" required') + '</p>'; }).join('') + '</div>' + (e.volunteers_score ? '' : '<p class="soft">Volunteers do not score at the moment, so their weight is not used.</p>')) +
      part('Scoring rules', 'Who scores whom, and how the grade is kept fair.', switches.map(function (s) { return '<label class="switch"><span><b>' + s[1] + '</b><small>' + s[2] + '</small></span><input type="checkbox" data-s="' + s[0] + '"' + (e[s[0]] ? ' checked' : '') + '></label>'; }).join('')) +
      '<div class="savebar"><p>Changes apply to all grades at once.</p><button type="submit" class="btn">Save settings</button></div></form>' +
      part('Activity', 'Every score, change and admin action is recorded.', log ? '<div class="logbox"><table class="log"><tbody>' + (log.map(function (l) { return '<tr><td>' + esc(new Date(l.at).toLocaleString()) + '</td><td><b>' + esc(l.who) + '</b> ' + esc(logText(l)) + '</td></tr>'; }).join('') || '<tr><td>Nothing yet</td></tr>') + '</tbody></table></div>' : '<button type="button" class="btn line" data-do="log">' + A.i('history', 18) + 'Show the last 200 actions</button>') +
      part('Administrative settings', 'For starting fresh. These cannot be undone.', '<div class="reset"><p><b>Clear the sample data</b><br><span class="soft">Deletes the made-up groups and people. The rubric, settings and admins stay.</span></p><button type="button" class="btn danger-line" data-do="clear-sample"' + (A.adm.groups.concat(A.adm.people).some(function (x) { return x.is_sample && x.role !== 'admin'; }) ? '' : ' disabled') + '>Clear sample data</button></div>' +
        '<div class="reset"><p><b>Clear every score</b><br><span class="soft">Use this after a practice round. People, groups and codes stay.</span></p><button type="button" class="btn danger-line" data-do="clear-scores">Clear all scores</button></div>') +
      '<p class="soft foot">Signed in as ' + esc(A.adm.me.name) + '. Version ' + esc(CONFIG.version) + '</p>';
  }
  document.addEventListener('input', function (e) {
    var k = e.target.getAttribute && e.target.getAttribute('data-s');
    if (k && settings) { settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; settings.changed = true; }
  });
  document.addEventListener('change', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-s'); if (k && settings && e.target.type === 'checkbox') { settings[k] = e.target.checked; settings.changed = true; } });
  A.does['save-settings'] = function () {
    var o = {}, sum = 0;
    ['name', 'dates'].concat(switches.map(function (s) { return s[0]; }), weights.map(function (w) { return w[0]; })).forEach(function (k) { o[k] = settings[k]; });
    weights.forEach(function (w) { o[w[0]] = +o[w[0]] || 0; if (w[0] !== 'weight_volunteer' || o.volunteers_score) sum += o[w[0]]; });
    if (!sum) return A.toast('At least one weight must be more than 0.', true);
    act('admin_save_event', { p: o }, 'Settings saved', function (err) { if (!err) { for (var k in o) A.adm.event[k] = o[k]; settings = null; A.render(); } });
  };
  A.does.log = function () { A.call('admin_log', { p_token: A.get('token'), p_limit: 200 }, function (err, d) { if (err) A.toast(err.text, true); else { log = d; A.render(); } }); };
  A.does['clear-sample'] = function () { A.ask({ title: 'Clear the sample data?', text: 'All made-up groups and people, and every score they gave or received, are deleted. This cannot be undone.', ok: 'Clear sample data', danger: true }, function () { act('admin_clear_sample', {}, 'Sample data cleared'); }); };
  A.does['clear-scores'] = function () {
    var name = A.adm.event.name;
    A.ask({ title: 'Clear every score?', text: 'All scores and comments are deleted for good, and the event goes back to the start. Type ' + name + ' to confirm.', field: 'Event name', ok: 'Clear all scores', danger: true }, function (v) {
      if (v.trim() !== name) { A.dialogError('That does not match ' + name + '.'); return false; }
      act('admin_clear_scores', { p_event_name: name }, 'All scores cleared', function () { results = null; });
    });
  };
  A.does['admin-out'] = function () { A.ask({ title: 'Sign out?', text: 'You will need your admin code to sign in again.', ok: 'Sign out' }, function () { A.call('sign_out', { p_token: A.get('token') }, function () {}); A.signedOut(); }); };

  // Leaving a form screen drops edits that were not saved, and hides the grades again.
  window.addEventListener('hashchange', function () {
    var t = tab();
    if (t !== 'rubric') rubric = null;
    if (t !== 'settings') { settings = null; log = null; }
    if (t !== 'results') { seeGrades = false; openRow = null; }
  });
})();
