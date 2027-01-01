// Puts the screens together and keeps them up to date.
(function () {
  'use strict';
  var A = window.App, timer, busy = false, again = false;

  A.render = function (force, poll) {
    var html;
    if (!A.get('token')) html = A.signInScreen();
    else if (A.get('role') === 'admin') html = A.adminScreen();
    else html = A.evaluatorScreen();
    document.documentElement.className = A.get('token') ? '' : 'plain';
    document.body.className = A.get('token') && A.get('role') === 'admin' ? 'admin' : '';
    A.show(html, force, poll);
  };

  A.refresh = function (done) {
    clearTimeout(timer);
    var token = A.get('token');
    if (!token) return;
    if (busy) { again = true; return; }
    busy = true;
    var admin = A.get('role') === 'admin';
    A.call(admin ? 'admin_state' : 'evaluator_state', { p_token: token }, function (err, data) {
      busy = false;
      if (token !== A.get('token')) return A.refresh();
      if (err && err.signedOut) return A.signedOut('You were signed out because your code was replaced. Sign in with your new code.');
      A.offline = !!err;
      if (!err) {
        if (admin) A.adm = data;
        else { A.state = data; A.set('state', data); A.sendWaiting(); }
      }
      A.render(false, true);
      if (done) done(err);
      if (again) { again = false; return A.refresh(); }
      // Spread the phones out a little so they do not all ask at the same moment.
      if (!document.hidden) timer = setTimeout(A.refresh, (err ? 6000 : 4500) + Math.random() * 1000);
    });
  };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) A.refresh(); });
  window.addEventListener('online', function () { A.refresh(); });
  window.addEventListener('offline', function () { A.offline = true; if (A.get('token')) A.render(false, true); });

  // A QR code opens the page as #code=ABCD-2345. Take the code out of the address straight away.
  function takeCode() {
    var code = /^#code=/.test(location.hash) && A.codeIn(location.hash);
    if (!code) return false;
    history.replaceState(null, '', location.pathname + '#/');
    if (A.get('token')) A.set('token', null), A.set('role', null), A.set('state', null), A.state = null, A.adm = null;
    A.render(true);
    A.$('#code').value = code;
    A.signIn(code);
    return true;
  }
  window.addEventListener('hashchange', function () { if (!takeCode()) A.route(); });

  A.state = A.get('state');
  if (!takeCode()) { A.render(true); A.refresh(); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
