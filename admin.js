// Admin screens: live event, results, rubric, people and settings.
(function () {
  'use strict';
  var A = window.App, esc = A.esc;
  A.adm = null;         // the last answer of admin_state. Kept in memory only, never stored on the device.
  var results = null, seeGrades = false, openRow = null, codes = null, rubric = null, settings = null, log = null;
  A.resetAdmin = function () { results = null; seeGrades = false; openRow = null; codes = null; rubric = null; settings = null; log = null; };

  var tabs = [['live', 'Live event'], ['results', 'Results'], ['rubric', 'Rubric'], ['people', 'People'], ['settings', 'Settings']];
  var roles = { academic: ['Academic', 'Academics'], mentor: ['Mentor', 'Mentors'], volunteer: ['Volunteer', 'Volunteers'], admin: ['Admin', 'Admins'], student: ['Student group', 'Student groups'] };
  function tab() { var p = A.path()[0]; return A.find(tabs, function (t) { return t[0] === p; }) ? p : 'live'; }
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

  A.adminScreen = function () {
    var t = tab();
    var h = '<header class="a-head"><strong>' + esc(A.adm ? A.adm.event.name : 'BizHackathon') + ' scoring</strong><nav aria-label="Admin">' + tabs.map(function (x) {
      return '<a href="#/' + x[0] + '"' + (x[0] === t ? ' aria-current="page"' : '') + '>' + x[1] + '</a>'; }).join('') + '</nav></header>';
    if (!A.adm) return h + '<main class="a-main"><p role="status">' + (A.offline ? 'No internet connection. Trying again.' : 'Loading') + '</p></main>';
    if (A.offline) h += '<p class="note warn strip" role="status">No internet. This screen may be out of date. Trying again.</p>';
    return h + { live: live, results: resultsScreen, rubric: rubricScreen, people: people, settings: settingsScreen }[t]();
  };

  // ------------------------------------------------------------ live event
  function seat(text, on, label, now) {
    return '<span class="seat' + (now ? ' now' : on ? ' on' : '') + '" role="img" aria-label="' + esc(label) + '">' + esc(text) + '</span>';
  }
  function live() {
    var s = A.adm, e = s.event, gs = s.groups, at = -1;
    gs.forEach(function (g, i) { if (g.id === e.current_group_id) at = i; });
    var now = gs[at], prev = gs[at - 1], next = gs[at + 1], h = '<main class="live"><section class="l-now">';
    if (e.locked) {
      h += '<p class="s-top">Scoring is finished</p><h1>All scores are locked</h1><p>Nobody can change a score now. See the grades in Results.</p><div class="row"><button type="button" class="btn ink" data-do="unlock">Unlock scores</button></div>';
    } else if (!now) {
      h += '<p class="s-top">Not started</p><h1>' + (gs.length ? 'Ready when you are' : 'Add the groups first') + '</h1><p>' + (gs.length ? 'Show the first group to begin.' : 'Open People to add them.') + '</p>' +
        (gs.length ? '<div class="row"><button type="button" class="btn ink" data-do="live" data-x="next">Show Group ' + esc(gs[0].code) + '</button></div>' : '');
    } else {
      h += '<p class="s-top">Presenting now</p><p class="l-code">' + esc(now.code) + '</p><h1>' + esc(now.idea || 'No title yet') + '</h1><p role="status">' + (e.scoring_open ? 'Scoring is open' : now.opened ? 'Scoring is closed' : 'Scoring is not open yet') + '</p>' +
        '<div class="row"><button type="button" class="btn ink" data-do="live" data-x="' + (e.scoring_open ? 'close' : 'open') + '" data-key="toggle">' + (e.scoring_open ? 'Close scoring' : 'Open scoring') + '</button>' +
        (next ? '<button type="button" class="btn outline" data-do="live" data-x="next" data-key="next">Next group</button>' : '<button type="button" class="btn outline" data-do="lock" data-key="next">Finish and lock</button>') + '</div>' +
        (prev ? '<button type="button" class="link dark" data-do="live" data-x="previous">Back to Group ' + esc(prev.code) + '</button>' : '');
    }
    h += '</section><section class="l-side">';
    if (now) {
      h += '<div class="row spread"><h2>' + now.scored + ' of ' + now.expected + ' have scored ' + esc(now.code) + '</h2><span class="soft">Filled: scored. Outline: waiting.</span></div>';
      ['academic', 'mentor', 'volunteer'].forEach(function (r) {
        var list = s.people.filter(function (p) { return p.role === r; });
        if (!list.length || (r === 'volunteer' && !e.volunteers_score)) return;
        var did = list.filter(function (p) { return p.scored.indexOf(now.id) >= 0; });
        h += '<h3 class="row spread"><span>' + roles[r][1] + '</span><span>' + did.length + ' of ' + list.length + '</span></h3><div class="seats">' +
          list.map(function (p) { var on = p.scored.indexOf(now.id) >= 0; return seat(p.name, on, p.name + (on ? ' has scored' : ' has not scored')); }).join('') + '</div>';
      });
      var logins = {}; s.people.forEach(function (p) { if (p.role === 'student') logins[p.group_id] = p; });
      var others = gs.filter(function (g) { return g.id !== now.id && (!e.own_section_only || g.section === now.section); });
      var did = others.filter(function (g) { return logins[g.id] && logins[g.id].scored.indexOf(now.id) >= 0; });
      h += '<h3 class="row spread"><span>Student groups</span><span>' + did.length + ' of ' + others.length + '</span></h3>';
      sections(gs).forEach(function (sec) {
        if (e.own_section_only && sec[0].section !== now.section) return;
        h += '<div class="seats seven" role="group" aria-label="Section ' + esc(sec[0].section) + '">' + sec.map(function (g) {
          var on = did.indexOf(g) >= 0;
          return seat(g.code, on, 'Group ' + g.code + (g === now ? ' is presenting' : on ? ' has scored' : ' has not scored'), g === now);
        }).join('') + '</div>';
      });
    }
    if (gs.length) {
      var togo = gs.length - at - 1;
      h += '<div class="order"><h3 class="row spread"><span>Running order</span><span>' + (togo ? A.plural(togo, 'group', 'groups') + ' to go' : 'Last group') + '</span></h3><div class="cells">' + gs.map(function (g, i) {
        return '<button type="button" class="cell' + (i === at ? ' now' : g.opened ? ' past' : '') + '" data-do="jump" data-x="' + g.id + '" data-key="c' + g.id + '"' + (e.locked ? ' disabled' : '') +
          ' aria-label="Group ' + esc(g.code) + (i === at ? ', presenting' : g.opened ? ', has presented, ' + g.scored + ' of ' + g.expected + ' scores' : '') + '">' + esc(g.code) + (g.opened ? '<small>' + g.scored + '/' + g.expected + '</small>' : '') + '</button>';
      }).join('') + '</div><p class="soft">Tap a group to show it out of order. The small numbers are scores received.</p>' +
        (e.locked || !now || !next ? '' : '<button type="button" class="link" data-do="lock">Finish and lock all scores</button>') + '</div>';
    }
    return h + '</section></main>';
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
    var s = A.adm, h = '<main class="a-main"><h1>Results</h1>';
    if (!seeGrades) return h + '<p>Only admins can see grades. Check that this screen is not on the projector.</p><button type="button" class="btn" data-do="grades">Show grades</button></main>';
    if (!results) return h + '<p role="status">Working out the grades</p></main>';
    if (!results.length) return h + '<p>No scores yet. Grades appear here as soon as the first score is saved.</p></main>';
    var vol = s.event.volunteers_score, missing = s.groups.filter(function (g) { return !A.find(results, function (r) { return r.group_id === g.id; }); });
    h += '<p class="row spread"><span>' + (s.event.locked ? 'Final grades. Scores are locked.' : 'Grades so far. They keep changing until the scores are locked.') + '</span><span class="row">' +
      (A.inApp ? '' : '<button type="button" class="btn small line" data-do="csv">Download as CSV</button>') + '<button type="button" class="btn small line" data-do="grades">Hide grades</button></span></p>';
    h += '<div class="scroll"><table class="grades"><thead><tr><th>Place</th><th>Group</th><th class="n">Grade</th><th class="n">Academics</th><th class="n">Mentors</th><th class="n">Groups</th>' + (vol ? '<th class="n">Volunteers</th>' : '') + '<th class="n">Scores</th></tr></thead><tbody>';
    results.forEach(function (r) {
      var on = openRow === r.group_id, g = group(r.group_id);
      h += '<tr class="' + (r.place <= 3 ? 'top3' : '') + '"><td class="place">' + (r.place || '-') + '</td><td><button type="button" class="g-btn" data-do="row" data-x="' + r.group_id + '" aria-expanded="' + on + '" data-key="g' + r.group_id + '"><b>' + esc(r.code) + '</b><span>' + esc(r.idea || 'No title yet') + '</span></button></td>' +
        '<td class="n grade">' + num(r.grade, 2) + '</td><td class="n">' + num(r.academic) + '</td><td class="n">' + num(r.mentor) + '</td><td class="n">' + num(r.student) + '</td>' + (vol ? '<td class="n">' + num(r.volunteer) + '</td>' : '') +
        '<td class="n">' + r.reviews + (g ? '/' + g.expected : '') + '</td></tr>';
      if (on) {
        h += '<tr class="more"><td></td><td colspan="' + (vol ? 7 : 6) + '"><div class="crit">' + s.criteria.map(function (c) {
          var v = (r.criteria || {})[c.id];
          return '<div><span>' + esc(c.name) + '</span><b>' + (v === undefined ? '-' : Math.round(v)) + '</b><i><u style="width:' + (v || 0) + '%"></u></i></div>'; }).join('') + '</div>' +
          '<p class="soft">Average level for each part, out of 100, before strictness is evened out.</p>' +
          (r.left_out.length ? '<p><b>Not counted, because they mentor this group:</b> ' + esc(r.left_out.join(', ')) + '</p>' : '') +
          (r.comments.length ? '<ul class="comments">' + r.comments.map(function (c) { return '<li><b>' + esc(c.name) + '</b> ' + esc(c.text) + '</li>'; }).join('') + '</ul>' : '<p class="soft">No comments.</p>') + '</td></tr>';
      }
    });
    h += '</tbody></table></div>';
    if (missing.length) h += '<p class="soft">No scores yet: ' + esc(missing.map(function (g) { return g.code; }).join(', ')) + '</p>';
    var e = s.event;
    h += '<p class="soft">Weights: academics ' + +e.weight_academic + ', mentors ' + +e.weight_mentor + ', groups ' + +e.weight_student + (vol ? ', volunteers ' + +e.weight_volunteer : '') + '. Strict and generous scoring is ' + (e.adjust_strictness ? '' : 'not ') + 'evened out. Equal grades are placed by the academics.</p>';
    return h + '</main>';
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
  function rubricScreen() {
    if (!rubric || !rubric.changed) rubric = { list: JSON.parse(JSON.stringify(A.adm.criteria)), changed: false };
    var sum = 0; rubric.list.forEach(function (c) { sum += +c.points || 0; });
    var h = '<main class="a-main"><h1>Rubric</h1><p>Evaluators see the names and descriptions, never the points. Change it before the first presentation, because removing a part also removes its scores.</p><form data-submit="save-rubric" id="rubric">';
    rubric.list.forEach(function (c, i) {
      h += '<fieldset class="crit-edit"><legend>Part ' + (i + 1) + '</legend><div class="fields"><p class="f-name"><label for="n' + i + '">Name</label><input id="n' + i + '" data-i="' + i + '" data-f="name" value="' + esc(c.name) + '" maxlength="80" required></p>' +
        '<p class="f-num"><label for="pt' + i + '">Points</label><input id="pt' + i + '" data-i="' + i + '" data-f="points" type="number" min="1" max="1000" step="any" inputmode="decimal" value="' + esc(+c.points || '') + '" required></p></div><div class="fields">' +
        lv.map(function (f, j) { return '<p class="f-half"><label for="' + f + i + '">' + A.levels[j] + '</label><input id="' + f + i + '" data-i="' + i + '" data-f="' + f + '" value="' + esc(c[f]) + '" maxlength="200"></p>'; }).join('') + '</div>' +
        '<div class="row">' + (i ? '<button type="button" class="link" data-do="crit-up" data-x="' + i + '">Move up</button>' : '') + (rubric.list.length > 1 ? '<button type="button" class="link bad" data-do="crit-del" data-x="' + i + '">Remove</button>' : '') + '</div></fieldset>';
    });
    return h + '<button type="button" class="btn line" data-do="crit-add">Add a part</button><div class="savebar"><span><b id="sum">' + +sum.toFixed(2) + '</b> points in total' + (rubric.changed ? '. Not saved yet.' : '') + '</span><button type="submit" class="btn">Save rubric</button></div></form></main>';
  }
  document.addEventListener('input', function (e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-f');
    if (!f || !rubric) return;
    rubric.list[+e.target.getAttribute('data-i')][f] = e.target.value; rubric.changed = true;
    var sum = 0; rubric.list.forEach(function (c) { sum += +c.points || 0; });
    A.$('#sum').textContent = +sum.toFixed(2);
  });
  A.does['crit-add'] = function () { rubric.list.push({ name: '', points: '', excellent: '', good: '', fair: '', weak: '' }); rubric.changed = true; A.render(); A.$('#n' + (rubric.list.length - 1)).focus(); };
  A.does['crit-up'] = function (i) { i = +i; var c = rubric.list.splice(i, 1)[0]; rubric.list.splice(i - 1, 0, c); rubric.changed = true; A.render(); };
  A.does['crit-del'] = function (i) { rubric.list.splice(+i, 1); rubric.changed = true; A.render(); };
  A.does['save-rubric'] = function () {
    var gone = A.adm.criteria.filter(function (c) { return !A.byId(rubric.list, c.id); }), any = A.adm.people.some(function (p) { return p.scored.length; });
    function save() { act('admin_save_criteria', { p_criteria: rubric.list }, 'Rubric saved', function (err) { if (!err) { A.adm.criteria = rubric.list; rubric = null; A.render(); } }); }
    if (gone.length && any) A.ask({ title: 'Remove ' + gone.map(function (c) { return c.name; }).join(', ') + '?', text: 'The scores people already gave for ' + (gone.length === 1 ? 'it' : 'them') + ' are deleted too. This cannot be undone.', ok: 'Remove and save', danger: true }, save);
    else save();
  };

  // ------------------------------------------------------------ people
  function people() {
    if (codes) return codeSheet();
    var s = A.adm, h = '<main class="a-main"><h1>People</h1><div class="row"><button type="button" class="btn" data-do="make-codes">Make sign-in codes</button><button type="button" class="btn line" data-do="paste">Paste from a sheet</button>' +
      '<button type="button" class="btn line" data-do="edit-person" data-x="">Add a person</button><button type="button" class="btn line" data-do="edit-group" data-x="">Add a group</button></div>';
    if (s.groups.some(function (g) { return g.is_sample; })) h += '<p class="note">These are made-up sample groups and people. When you have the real list, open Settings and clear the sample data.</p>';
    ['academic', 'mentor', 'volunteer', 'admin'].forEach(function (r) {
      var list = s.people.filter(function (p) { return p.role === r; });
      if (!list.length) return;
      h += '<h2>' + roles[r][1] + ' <span class="soft">' + list.length + '</span></h2>' + (r === 'volunteer' && !s.event.volunteers_score ? '<p class="soft">Volunteers do not score at the moment. You can change this in Settings.</p>' : '') + '<ul class="people">' + list.map(function (p) {
        return line(p, p.name, p.role === 'mentor' ? (p.mentors.length ? 'Mentors ' + p.mentors.map(function (id) { var g = group(id); return g ? g.code : ''; }).join(', ') : 'No groups chosen') : '', 'edit-person', p.id); }).join('') + '</ul>';
    });
    h += '<h2>Student groups <span class="soft">' + s.groups.length + '</span></h2><p class="soft">Each group shares one code and gives one score for each other group.</p><ul class="people">' + s.groups.map(function (g) {
      var p = A.find(s.people, function (x) { return x.group_id === g.id; }) || {};
      return line(p, g.code, g.idea + (g.members ? (g.idea ? '. ' : '') + g.members : ''), 'edit-group', g.id); }).join('') + '</ul>';
    return h + '</main>';
  }
  function line(p, name, about, edit, id) {
    var locked = A.adm.event.locked;
    return '<li><div><b>' + esc(name) + '</b>' + (about ? '<span>' + esc(about) + '</span>' : '') + '</div><span class="soft state">' + (p.signed_in ? 'Signed in' : p.has_code ? 'Has a code' : 'No code yet') + (p.reopened ? '. Can score now' : '') + '</span>' +
      '<span class="row">' + (locked && p.role !== 'admin' ? '<button type="button" class="link" data-do="reopen" data-x="' + p.id + '">' + (p.reopened ? 'Stop scoring' : 'Let them score') + '</button>' : '') +
      '<button type="button" class="link" data-do="new-code" data-x="' + p.id + '" aria-label="New code for ' + esc(name) + '">New code</button><button type="button" class="link" data-do="' + edit + '" data-x="' + id + '" aria-label="Edit ' + esc(name) + '">Edit</button></span></li>';
  }
  A.does.reopen = function (id) { var p = A.byId(A.adm.people, id); act('admin_reopen', { p_person: id, p_reopened: !p.reopened }, p.reopened ? p.name + ' can no longer score' : p.name + ' can score now'); };
  function input(id, label, value, more) { return '<label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + esc(value) + '" autocomplete="off" ' + (more || '') + '>'; }
  A.does['edit-person'] = function (id) {
    var p = A.byId(A.adm.people, id) || { role: 'academic', name: '', mentors: [] }, me = id && id === A.adm.me.id;
    A.ask({ title: id ? 'Edit ' + p.name : 'Add a person', ok: 'Save', html: input('pn', 'Name', p.name, 'maxlength="80"') +
      '<label for="pr">Role</label><select id="pr"' + (me ? ' disabled' : '') + '>' + ['academic', 'mentor', 'volunteer', 'admin'].map(function (r) { return '<option value="' + r + '"' + (r === p.role ? ' selected' : '') + '>' + roles[r][0] + '</option>'; }).join('') + '</select>' +
      '<div id="mg"' + (p.role === 'mentor' ? '' : ' hidden') + '><p class="lab">Groups they mentor</p><div class="checks">' + A.adm.groups.map(function (g) { return '<label><input type="checkbox" value="' + g.id + '"' + (p.mentors.indexOf(g.id) >= 0 ? ' checked' : '') + '>' + esc(g.code) + '</label>'; }).join('') + '</div></div>' +
      (id && !me ? '<button type="button" class="link bad" data-do="del-person" data-x="' + id + '">Delete this person</button>' : '') },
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
      (id ? '<button type="button" class="link bad" data-do="del-group" data-x="' + id + '">Delete this group</button>' : '') }, function () {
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
    A.ask({ title: 'Make sign-in codes', ok: 'Make codes', html: '<p>Codes are shown one time only, so print or download them straight away. If a code gets lost, make a new one.</p>' +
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
    if (!window.qrcode) { A.loadScript('vendor/qrcode.js', function () { window.qrcode = window.qrcode || function () { return null; }; A.render(true); }); return '<main class="a-main"><p role="status">Making the code cards</p></main>'; }
    var h = '<main class="a-main sheet"><div class="noprint"><h1>' + A.plural(codes.length, 'new code', 'new codes') + '</h1><p>These are shown one time only. ' + (A.inApp ? 'Printing works from a laptop browser. Here you can only read them.' : 'Print or download them before you leave this page.') + ' Each card is a key, so give it only to the person named on it.</p>' +
      '<div class="row">' + (A.inApp ? '' : '<button type="button" class="btn" data-do="print">Print the cards</button><button type="button" class="btn line" data-do="codes-csv">Download as CSV</button>') + '<button type="button" class="btn line" data-do="codes-done">Done</button></div></div><div class="cards">';
    codes.forEach(function (c) {
      h += '<div class="card"><div class="qr">' + qr(appLink() + '#code=' + c.code) + '</div><div><p>' + esc(roles[c.role][0]) + '</p><h2>' + esc(c.name) + '</h2><p class="cardcode">' + esc(c.code) + '</p><p class="c-link">' + esc(appLink().replace(/^https?:\/\//, '')) + '</p></div></div>';
    });
    return h + '</div></main>';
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
  var switches = [['own_section_only', 'Groups score only their own section', 'Off: every group scores all the other groups.'], ['volunteers_score', 'Volunteers score too', 'Give them a weight below if you turn this on.'],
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
    var e = settings, h = '<main class="a-main"><h1>Settings</h1><form data-submit="save-settings" id="settings"><div class="fields"><p class="f-half">' + input('sn', 'Event name', e.name, 'data-s="name" maxlength="80" required') + '</p><p class="f-half">' + input('sd', 'Dates', e.dates, 'data-s="dates" maxlength="80"') + '</p></div><h2>Who scores whom</h2>' +
      switches.map(function (s) { return '<label class="switch"><input type="checkbox" data-s="' + s[0] + '"' + (e[s[0]] ? ' checked' : '') + '><span><b>' + s[1] + '</b><small>' + s[2] + '</small></span></label>'; }).join('') +
      '<h2>How much each opinion counts</h2><div class="fields">' + weights.map(function (w) { return '<p class="f-quarter">' + input(w[0], w[1], +e[w[0]], 'data-s="' + w[0] + '" type="number" min="0" max="100" step="any" inputmode="decimal" required') + '</p>'; }).join('') + '</div>' +
      '<div class="savebar"><span>Changes apply to all grades at once.</span><button type="submit" class="btn">Save settings</button></div></form>' +
      '<h2>Activity</h2><p>Every score, change and admin action is recorded.</p>' + (log ? '<div class="scroll"><table class="log"><tbody>' + (log.map(function (l) { return '<tr><td>' + esc(new Date(l.at).toLocaleString()) + '</td><td><b>' + esc(l.who) + '</b></td><td>' + esc(logText(l)) + '</td></tr>'; }).join('') || '<tr><td>Nothing yet</td></tr>') + '</tbody></table></div>' : '<button type="button" class="btn line" data-do="log">Show the last 200 actions</button>') +
      '<h2>Start fresh</h2><div class="danger-zone"><div><p><b>Clear the sample data</b><br>Deletes the made-up groups and people. The rubric, settings and admins stay.</p><button type="button" class="btn line" data-do="clear-sample"' + (A.adm.groups.concat(A.adm.people).some(function (x) { return x.is_sample && x.role !== 'admin'; }) ? '' : ' disabled') + '>Clear sample data</button></div>' +
      '<div><p><b>Clear every score</b><br>Use this after a practice round. People, groups and codes stay.</p><button type="button" class="btn line" data-do="clear-scores">Clear all scores</button></div></div>' +
      '<p class="row foot"><span class="soft">Signed in as ' + esc(A.adm.me.name) + '. Version ' + esc(CONFIG.version) + '</span><button type="button" class="link" data-do="admin-out">Sign out</button></p></main>';
    return h;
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
