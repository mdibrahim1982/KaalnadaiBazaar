// The only doors into the app: `doGet` shows the page and `api` is the one function the page calls.
// Browser:  google.script.run.api('login', token, { mobile, password })
// Every action is listed in routes_() with who may use it. Anything not listed does not exist.

function doGet(e) {
  // The real site is App.html. Add ?page=test to the web address to open the plain test page (Index.html) instead.
  var page, wanted = e && e.parameter && e.parameter.page === 'test' ? ['Index'] : ['App', 'Index'];
  for (var i = 0; i < wanted.length && !page; i++) { try { page = HtmlService.createHtmlOutputFromFile(wanted[i]); } catch (x) { /* try the next */ } }
  if (!page) page = HtmlService.createHtmlOutput('<p>Kaalnadai Bazar backend is running.</p>');
  return page.setTitle('Kaalnadai Bazar').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// role: null = anybody, 'user' = a signed-in buyer or seller, 'admin' = the admin only.
function routes_() {
  return {
    ping: { role: null, run: function () { return { ok: true }; } },
    login: { role: null, run: r_login_ },
    logout: { role: null, run: r_logout_ },
    me: { role: null, run: r_me_ },
    forgot: { role: null, run: r_forgot_ },
    resets: { role: 'admin', run: r_resets_ },
    answerReset: { role: 'admin', run: r_answerReset_ },
    setPin: { role: 'admin', run: r_setPin_ },
    listings: { role: null, run: r_listings_ },
    sell: { role: null, run: r_sell_ },
    photo: { role: null, run: r_photo_ },
    adminListings: { role: 'admin', run: r_adminListings_ },
    setListing: { role: 'admin', run: r_setListing_ },
    enquire: { role: null, run: r_enquire_ },
    mine: { role: 'user', run: r_mine_ },
    buyerAct: { role: 'user', run: r_buyerAct_ },
    sellerAct: { role: 'user', run: r_sellerAct_ },
    overview: { role: 'admin', run: r_overview_ },
    setEnquiry: { role: 'admin', run: r_setEnquiry_ },
    completeSale: { role: 'admin', run: r_completeSale_ },
    videoStart: { role: 'user', run: r_videoStart_ },
    videoChunk: { role: 'user', run: r_videoChunk_ },
    videoPart: { role: null, run: r_videoPart_ },
    removeVideo: { role: 'admin', run: r_removeVideo_ },
    testData: { role: 'admin', run: r_testData_ },
    addTestData: { role: 'admin', run: r_addTestData_ },
    removeTestData: { role: 'admin', run: r_removeTestData_ }
  };
}

function api(name, token, args) {
  try {
    var route = routes_()[String(name)];
    if (!route || !Object.prototype.hasOwnProperty.call(routes_(), String(name))) fail_('Unknown action.', 404);
    var ctx = readToken_(token);
    if (route.role === 'admin' && !(ctx && ctx.role === 'admin')) fail_('Please log in.', 401);
    if (route.role === 'user' && !(ctx && ctx.role === 'user')) fail_('Please sign in.', 401);
    var data = route.run(ctx, args && typeof args === 'object' ? args : {});
    return { ok: true, data: data === undefined ? { ok: true } : data };
  } catch (e) {
    if (e && e.isInput) return { ok: false, error: e.message, status: e.status || 400 };
    console.error(e && e.stack || e);
    return { ok: false, error: 'Something went wrong. Please try again.', status: 500 };
  }
}
