/* Khởi động app, đăng ký phím remote, đồng hồ. */
(function (w) {
  'use strict';
  var d = document;

  function registerKeys() {
    try {
      ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaFastForward', 'MediaRewind', 'MediaStop', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue']
        .forEach(function (k) { w.tizen.tvinputdevice.registerKey(k); });
    } catch (e) { /* chạy ngoài TV */ }
  }

  function clock() {
    var c = d.getElementById('clock');
    c.textContent = w.UI.hhmm(Date.now());
    c.classList.toggle('h12', !!w.APP_CONFIG.CLOCK_12);
  }
  w.appClock = clock;

  var okAt = 0;
  var IS_TV = !!(w.tizen || w.AndroidApp);

  // OK 2 lần liên tục (trong 0,45 giây) -> về Trang chủ. Không áp dụng khi đang gõ chữ / chỉnh Cài đặt.
  function doubleOk(k) {
    if (k !== 13) return false;
    var now = Date.now(), dbl = now - okAt < 450;
    okAt = dbl ? 0 : now;
    if (!dbl || w.APP_CONFIG.OK2_HOME === false) return false;
    var cur = w.Screens.current && w.Screens.current();
    if (cur && /^(search|textedit|settings)$/.test(cur.name)) return false;
    if (w.Player.isOpen() && w.Player.inMenu && w.Player.inMenu()) return false;
    return true;
  }

  // Giữ lâu nút giữa (OK) trên một phim có thể xóa: hiện hộp hỏi xóa. Nhấn nhanh vẫn là mở phim như thường.
  var holdTimer = 0, holdFired = false;
  d.addEventListener('keyup', function (e) {
    if (e.keyCode !== 13) return;
    if (holdTimer) {
      clearTimeout(holdTimer); holdTimer = 0;
      if (!holdFired) w.Nav.ok();   // nhả sớm = nhấn OK bình thường
    }
    holdFired = false;
  });

  function onKey(e) {
    var k = e.keyCode;
    w.lastKeyAt = Date.now();
    if (bootOn) {   // đang ở màn hình khởi động: OK / Back = vào ngay
      if (k === 13 || k === 10009 || k === 27 || k === 8) hideBoot();
      if (e.preventDefault) e.preventDefault();
      return;
    }
    if (k === 13 && (e.repeat || holdTimer || holdFired)) { if (e.preventDefault) e.preventDefault(); return; }   // giữ phím OK: bỏ các lần lặp (tránh tính nhầm là OK hai lần)
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      if (k === 27) { e.target.blur(); w.Screens.back(); e.preventDefault(); }
      return;   // đang gõ trong ô nhập thật (điện thoại)
    }
    if (doubleOk(k)) {
      if (w.Player.isOpen()) w.Player.close();
      w.Screens.home();
      if (e.preventDefault) e.preventDefault();
      return;
    }
    if (w.Player.isOpen() && !(w.Player.isMini && w.Player.isMini())) {
      w.Player.key(k);
      e.preventDefault();
      return;
    }
    // Bàn phím thật (máy tính): gõ chữ vào ô Tìm kiếm / ô nhập
    var cur = w.Screens.current && w.Screens.current();
    if (!IS_TV && cur && cur.typing && e.key) {
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { cur.typing.ch(e.key); e.preventDefault(); return; }
      if (k === 8) { cur.typing.back(); e.preventDefault(); return; }
    }
    if (cur && cur.onKeyHook && cur.onKeyHook(k)) { if (e.preventDefault) e.preventDefault(); return; }   // màn hình tự xử lý phím (ví dụ đang di chuyển một hàng)
    switch (k) {
      case 37: if (w.Nav.cur && w.Nav.cur._seek) { w.Nav.cur._seek(-1); break; } w.Nav.move('left'); break;
      case 38: w.Nav.move('up'); break;
      case 39: if (w.Nav.cur && w.Nav.cur._seek) { w.Nav.cur._seek(1); break; } w.Nav.move('right'); break;
      case 40: w.Nav.move('down'); break;
      case 13: {
        var f0 = w.Nav.cur;
        if (f0 && f0._hold && !w.Player.isOpen()) {
          holdFired = false;
          holdTimer = setTimeout(function () { holdTimer = 0; holdFired = true; f0._hold(); }, 650);
        } else w.Nav.ok();
        break;
      }
      case 403: { colorRed(); break; }   // 2.39: nút ĐỎ: Yêu thích phim đang chọn
      case 404: { if (w.Remote) w.Remote.show(); break; }   // nút XANH LÁ trên remote: điều khiển bằng điện thoại
      case 405: case 89: {   // nút VÀNG (hoặc phím Y): hành động nhanh của màn hình (ví dụ xóa phim ở Lịch sử), không có thì Bốc thăm
        var sc = w.Screens.current && w.Screens.current();
        if (sc && sc.onYellow) sc.onYellow(); else if (k === 405 && w.Screens.dice) w.Screens.dice(); else return;
        break;
      }
      case 406: { w.Screens.goTab('search'); break; }   // 2.39: nút XANH DƯƠNG: Tìm kiếm
      case 10009: case 27: case 8: w.Screens.back(); break;
      default: return;
    }
    e.preventDefault();
  }

  // Dán (⌘V / Ctrl+V) vào ô nhập: tiện để dán API key trên máy tính
  d.addEventListener('paste', function (e) {
    // Ô nhập thật (iPhone/điện thoại): để trình duyệt tự dán vào ô, ô sẽ báo lại cho app qua sự kiện input
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    var cur = w.Screens.current && w.Screens.current();
    if (!cur || !cur.typing) return;
    var t = (e.clipboardData || w.clipboardData).getData('text') || '';
    t = t.replace(/[\r\n]/g, '').trim();
    if (cur.typing.paste) cur.typing.paste(t);
    else t.split('').forEach(function (c) { cur.typing.ch(c); });
    e.preventDefault();
  });

  /* ---------- Chuột / màn hình cảm ứng (bản trình duyệt) ---------- */
  /* Giữ lâu (điện thoại, máy tính) trên phim / kênh / hồ sơ: hiện dấu ✕ để xóa.
     Không có dấu ✕ thì làm như giữ lâu OK trên remote (hỏi xóa). */
  var lpAt = 0;
  function setupLongPress() {
    var timer = 0, sx = 0, sy = 0, target = null;
    function cancel() { clearTimeout(timer); timer = 0; target = null; }
    d.addEventListener('pointerdown', function (e) {
      if (bootOn || w.Player.isOpen() || (e.button && e.button !== 0)) return;
      var f = e.target.closest && e.target.closest('.f');
      if (!f || !f._hold) return;
      target = f; sx = e.clientX; sy = e.clientY;
      timer = setTimeout(function () {
        var t = target; cancel();
        if (!t) return;
        lpAt = Date.now();
        try { if (w.navigator.vibrate) w.navigator.vibrate(30); } catch (x) { /* bỏ qua */ }
        [].forEach.call(d.querySelectorAll('.showdel'), function (x) { if (x !== t) x.classList.remove('showdel'); });
        if (t.querySelector('.cdel, .chdel')) t.classList.add('showdel');
        else t._hold();
      }, 600);
    });
    d.addEventListener('pointermove', function (e) { if (timer && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 12) cancel(); });
    d.addEventListener('pointerup', cancel);
    d.addEventListener('pointercancel', cancel);
    d.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.f') && Date.now() - lpAt < 1500) e.preventDefault(); });
  }

  var downF = null, downAt = 0, downX = 0, downY = 0;
  function setupPointer() {
    setupLongPress();
    d.addEventListener('pointerdown', function (e) {
      downF = e.target.closest ? e.target.closest('.f') : null; downAt = Date.now(); downX = e.clientX; downY = e.clientY;
      w.lastKeyAt = Date.now();
    }, true);
    d.addEventListener('pointermove', function (e) { if (downF && Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 12) downF = null; }, true);
    d.addEventListener('pointercancel', function () { downF = null; }, true);
    // Bấm vào ô nào thì chọn và mở ô đó
    d.addEventListener('click', function (e) {
      var t = e.target;
      if (bootOn) { hideBoot(); return; }
      if (w.Player.isOpen() && w.Player.isMini && w.Player.isMini()) {   // 2.38.1: phim thu nhỏ: bấm ngoài khung là dùng app như thường
        if (t.closest && t.closest('#player')) { w.Player.miniClick(t); return; }
      } else if (w.Player.isOpen()) {
        var ub = t.closest && t.closest('.upbtn');
        if (ub) { w.Player.upClick(ub.getAttribute('data-act')); return; }
        var pb = t.closest && t.closest('.plb');
        if (pb && pb._idx !== undefined) { w.Player.clickBtn(pb._idx); return; }
        if (t.closest && t.closest('#pl-close')) { w.Player.close(); return; }
        if (w.Player.swipedAt && Date.now() - w.Player.swipedAt() < 500) return;   // 2.45.8: vừa vuốt tua
        w.Player.key(13);   // bấm vào video: tạm dừng / phát
        return;
      }
      if (t.tagName === 'INPUT') return;
      if (Date.now() - lpAt < 700) return;   // vừa giữ lâu: không mở phim
      if (t.closest && t.closest('.cdel:not(.on), .chdel')) return;   // nút ✕ xóa tự xử lý
      // bấm ra ngoài: ẩn các dấu ✕ đang hiện
      var shown = d.querySelectorAll('.showdel');
      if (shown.length && !(t.closest && t.closest('.showdel'))) { [].forEach.call(shown, function (x) { x.classList.remove('showdel'); }); return; }
      var f = t.closest && t.closest('.f');
      // Điện thoại: lấy đúng ô dưới ngón tay lúc vừa chạm (trang có thể nhảy giữa lúc chạm và lúc nhả)
      if (downF && Date.now() - downAt < 900 && d.body.contains(downF) && (!f || f !== downF)) f = downF;
      if (!f) return;
      w.lastKeyAt = Date.now();
      w.Nav.focus(f);
      w.Nav.ok();
    });
    // Lăn chuột / vuốt: di chuyển như mũi tên
    var wheelAt = 0;
    d.addEventListener('wheel', function (e) {
      if (w.Player.isOpen() || w.UI.isMobile()) return;   // điện thoại: cuộn tự nhiên
      var now = Date.now();
      if (now - wheelAt < 160) { e.preventDefault(); return; }
      wheelAt = now;
      var dx = e.deltaX, dy = e.deltaY;
      if (Math.abs(dx) > Math.abs(dy)) w.Nav.move(dx > 0 ? 'right' : 'left'); else w.Nav.move(dy > 0 ? 'down' : 'up');
      e.preventDefault();
    }, { passive: false });
    var tx = 0, ty = 0;
    d.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
    d.addEventListener('touchend', function (e) {
      if (w.Player.isOpen() || w.UI.isMobile()) return;
      var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return;
      // 2.39.7: màn hình cảm ứng lớn (xe Tesla, máy tính bảng ngang): vuốt ở vùng nào thì cuộn vùng đó,
      // vuốt dài thì đi nhiều bước (trước đây chỉ đi 1 bước từ ô đang chọn, có khi là bàn phím chữ)
      var hz = Math.abs(dx) > Math.abs(dy), dist = hz ? Math.abs(dx) : Math.abs(dy);
      var start = d.elementFromPoint(tx, ty), box = start && start.closest ? start.closest('.spane, .track, .scroller, .view') : null;
      var cur = w.Nav.cur;
      if (box && !(cur && box.contains(cur))) {
        var best = null, bd = 1e9;
        [].forEach.call(box.querySelectorAll('.f'), function (f) {
          var r = f.getBoundingClientRect(); if (!r.width || !r.height) return;
          var cx = Math.max(r.left, Math.min(tx, r.right)), cy = Math.max(r.top, Math.min(ty, r.bottom));
          var dd = Math.abs(cx - tx) + Math.abs(cy - ty);
          if (dd < bd) { bd = dd; best = f; }
        });
        if (best) w.Nav.focus(best);
      }
      var steps = Math.max(1, Math.min(6, Math.round(dist / 160)));
      var dir = hz ? (dx < 0 ? 'right' : 'left') : (dy < 0 ? 'down' : 'up');
      for (var i = 0; i < steps; i++) w.Nav.move(dir);
    }, { passive: true });
    // Điện thoại: đầu trang kiểu app phim (logo giữa, nút nhanh, menu ☰ và 🔍)
    var ICON = {
      history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
      chans: '<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15 14.5c3.2 0 6 1.9 6 5"/>',
      cats: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
      music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
      guide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5h.01"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
    };
    function svgI(p) { return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; }
    var mh = d.createElement('div');
    mh.id = 'mhead';
    var logo = d.querySelector('#topbar .brand').cloneNode(true);
    logo.className = 'mlogo';
    logo.innerHTML = logo.innerHTML.replace(/id="bg"/, 'id="bgm"').replace(/url\(#bg\)/, 'url(#bgm)');
    logo.onclick = function () { w.Screens.home(); };
    mh.appendChild(logo);
    var quick = d.createElement('div');
    quick.className = 'mquick';
    [['history', 'Lịch sử'], ['chans', 'Kênh'], ['cats', 'Thể loại'], ['music', 'Nhạc'], ['guide', 'Hướng dẫn'], ['settings', 'Cài đặt']].forEach(function (q) {
      var b = d.createElement('div');
      b.className = 'mq';
      b.setAttribute('data-q', q[0]);
      b.innerHTML = svgI(ICON[q[0]]) + '<span>' + q[1] + '</span>';
      b.onclick = function (e) { e.stopPropagation(); w.Screens.goTab(q[0]); };
      quick.appendChild(b);
    });
    mh.appendChild(quick);
    var bar = d.createElement('div');
    bar.className = 'mbar';
    bar.innerHTML = '<div class="mside mleft">' + '<div class="mbtn mmenu"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></div>' + '<div class="mbtn mwho"></div>' + '<div class="mbtn mrc" title="Remote TV"><span class="mrcb"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="2.5" width="9" height="19" rx="4.5"/><circle cx="12" cy="10" r="2.3"/><path d="M10.2 15.8h.01M13.8 15.8h.01M12 5.6h.01"/></svg></span></div>' + '</div>' + '<div class="mtitle"></div>' + '<div class="mside mright">' + '<div class="mlive" style="display:none"><span class="ldot"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><b>1</b></div>' + '<div class="mbtn mdice" title="Bốc thăm phim">🎲</div>' + '<div class="mbtn msearch"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></div>' + '</div>';   // 2.45.9: hồ sơ, remote bên trái; tên trang ở giữa
    mh.appendChild(bar);
    d.getElementById('topbar').appendChild(mh);
    if (w.Screens && w.Screens.paintWho) setTimeout(function () { w.Screens.paintWho(); }, 0);
    // ngăn kéo menu: tất cả các trang
    var dr = d.createElement('div');
    dr.id = 'mdrawer';
    dr.className = 'hidden';
    var panel = d.createElement('div');
    panel.className = 'mdpanel';
    function fillDrawer() {
      panel.innerHTML = '';
      var me = d.createElement('div');
      me.className = 'mditem who';
      var cur = w.Store.profiles().filter(function (x) { return x.id === w.Store.profile(); })[0] || { id: 'guest', name: 'Guest' };
      me.appendChild(w.Screens.avatarEl(cur, 'md'));
      me.appendChild(d.createTextNode(cur.name + ' · Đổi hồ sơ'));
      me.onclick = function (e) { e.stopPropagation(); dr.classList.add('hidden'); w.Screens.who(); };
      panel.appendChild(me);
      [].forEach.call(d.querySelectorAll('#tabs .tab'), function (t) {
        var it = d.createElement('div');
        it.className = 'mditem' + (t.classList.contains('active') ? ' on' : '');
        it.textContent = t.textContent;
        it.onclick = function (e) { e.stopPropagation(); dr.classList.add('hidden'); w.Screens.goTab(t.dataset.tab); };
        panel.appendChild(it);
      });
      if (w.RemoteTV && w.UI.isMobile()) {   // 2.37.1: Remote TV (chỉ điện thoại)
        panel.appendChild(Object.assign(d.createElement('div'), { className: 'mdsep' }));
        panel.appendChild(w.RemoteTV.menuItem(function () { dr.classList.add('hidden'); }));
      }
    }
    dr.appendChild(panel);
    dr.onclick = function (e) { e.stopPropagation(); dr.classList.add('hidden'); };
    d.getElementById('app').appendChild(dr);
    bar.querySelector('.mmenu').onclick = function (e) { e.stopPropagation(); fillDrawer(); dr.classList.remove('hidden'); };
    bar.querySelector('.msearch').onclick = function (e) { e.stopPropagation(); w.Screens.goTab('search'); };
    bar.querySelector('.mrc').onclick = function (e) { e.stopPropagation(); if (w.RemoteTV) w.RemoteTV.open(); };   // 2.41.1: nút Remote TV cạnh xí ngầu
    if (w.Screens.liveInit) w.Screens.liveInit(bar.querySelector('.mlive'));   // 2.51.9: số người đang xem
    bar.querySelector('.mdice').onclick = function (e) { e.stopPropagation(); if (w.Screens.dice) w.Screens.dice(); };
    // cuộn xuống: thu gọn đầu trang
    d.addEventListener('scroll', function (e) {
      if (!w.UI.isMobile() || !e.target.classList || !e.target.classList.contains('view')) return;
      // có khoảng đệm (thu gọn khi > 80, mở lại khi < 20): tránh đầu trang co giãn liên tục làm trang nhảy dưới ngón tay
      var st = e.target.scrollTop, on = d.documentElement.classList.contains('mscrolled');
      if (!on && st > 80) d.documentElement.classList.add('mscrolled');
      else if (on && st < 20) d.documentElement.classList.remove('mscrolled');
    }, true);
    setInterval(function () {
      var a = d.querySelector('#tabs .tab.active');
      bar.querySelector('.mtitle').textContent = a ? a.textContent : '';
    }, 400);

    // Nút Quay lại cho chuột / điện thoại
    var bk = d.createElement('div');
    bk.id = 'webback';
    bk.textContent = '‹ Quay lại';
    var bkT = 0;
    function bkGo(e) {
      if (e) { e.stopPropagation(); if (e.type === 'touchend') e.preventDefault(); }
      if (Date.now() - bkT < 600) return; bkT = Date.now();   // chạm trên iPhone: touchend + click chỉ tính 1 lần
      var mi = w.Player.isOpen() && w.Player.isMini && w.Player.isMini();
      // 2.45.7: đang phát phim (kể cả khung nhỏ mà không còn trang để lùi, hoặc chế độ ông bà): Quay lại = tắt phim
      if (w.Player.isOpen() && (!mi || d.documentElement.classList.contains('elder') || w.Screens.depth() <= 1)) w.Player.close(); else w.Screens.back();
    }
    bk.onclick = bkGo;
    bk.addEventListener('touchend', bkGo, { passive: false });
    d.getElementById('app').appendChild(bk);
    d.documentElement.className += ' webmode';
    // Điện thoại: chỉ hiện nút Quay lại khi có trang để quay lại
    setInterval(function () {
      var full = w.Player.isOpen() && !(w.Player.isMini && w.Player.isMini());
      var need = full || (w.Screens.depth && w.Screens.depth() > 1) || !w.UI.isMobile();
      bk.style.display = need ? '' : 'none';
      bk.classList.toggle('inplayer', full);
      // 2.48.1: máy tính / xe Tesla: đang xem phim có nút ✕ to ở góc trên (trước chỉ có nút nhỏ ở góc dưới, dễ bị che)
      var onCar = false; try { var cv = w.Screens.current && w.Screens.current(); onCar = !!(cv && cv.name === 'car'); } catch (e) { /* bỏ qua */ }
      bk.classList.toggle('oncar', full && onCar);
      var tx = full ? (onCar && !w.UI.isMobile() ? '✕ Về trang xe' : '✕ Đóng') : '‹ Quay lại';
      if (bk.textContent !== tx) bk.textContent = tx;   // không viết lại liên tục (iPhone bỏ lỡ cú chạm)
    }, 300);
  }

  // Ứng dụng Android gọi hàm này khi người dùng bấm phím trên remote
  w.androidKey = function (k) { onKey({ keyCode: k, preventDefault: function () {} }); };

  /* ---------- Màn hình khởi động: logo + "Đang lấy phim mới… 3/38 kênh" ----------
     Trang chủ tải ngầm phía sau. Xong hết kênh (hoặc quá 25 giây, hoặc bấm OK) thì tắt màn hình này,
     rồi hỏi "Ai đang xem?" nếu bật trong Cài đặt. */
  var bootOn = false, bootT = 0;
  function bootWatch() {
    var boot = d.getElementById('boot');
    if (!boot) { afterBoot(); return; }
    bootOn = true;
    var C = w.APP_CONFIG, msgE = d.getElementById('bootmsg'), fill = d.getElementById('bootfill'), hint = d.getElementById('boothint');
    var bv = d.getElementById('bootver'); if (bv && C.VERSION) bv.textContent = 'phiên bản ' + C.VERSION + ' · Ryan Nguyen';   // số phiên bản luôn đúng theo config
    function needN() { return (C.CHANNELS || []).length + (C.SHOW_ANIME !== false ? (C.ANIME_CHANNELS || []).length : 0) + (C.SHOW_MOVIE !== false ? (C.MOVIE_CHANNELS || []).length : 0); }   // 2.50.3: đếm lại mỗi lần (danh sách kênh mới về từ channels.json)
    var need = needN();
    var t0 = Date.now();
    function paint(n) {
      if (!bootOn) return;
      need = needN();
      if (!w.Api.hasKey()) { msgE.textContent = 'Chế độ demo (chưa có YouTube API key)'; fill.style.width = '100%'; return; }
      if (w.navigator.onLine === false) { msgE.textContent = 'Mất mạng: đang mở danh sách phim đã lưu…'; }
      else if (!n) msgE.textContent = 'Đang tìm kênh theo dõi…';
      else msgE.textContent = 'Đang lấy phim mới… ' + Math.min(n, need) + '/' + need + ' kênh';
      fill.style.width = Math.max(4, Math.round(Math.min(1, n / Math.max(1, need)) * 100)) + '%';
    }
    paint(0);
    // Cài đặt → Giao diện → Màn hình khởi động: số giây cố định, hoặc 'auto' = đến khi tải xong kênh
    var fixed = C.BOOT_SECS === 'auto' ? 0 : (+C.BOOT_SECS || 3);
    w.Api.onProgress(function (n) {
      paint(n);
      if (n >= need && !fixed) bootDone(250);
    });
    if (fixed) setTimeout(hideBoot, fixed * 1000);
    else if (!w.Api.hasKey() || !need) bootDone(900);
    setTimeout(function () { if (bootOn) hint.textContent = 'Bấm OK để vào ngay, phim sẽ tiếp tục tải phía sau'; }, 4000);
    if (!fixed) bootT = setTimeout(function () {
      if (!bootOn) return;
      if (w.Log) w.Log.warn('Khởi động: sau 25 giây mới tải được ' + w.Api.progress().n + '/' + need + ' kênh (mạng chậm?)');
      bootDone(0);
    }, 25000);
    var minAt = t0 + 1800;   // hiện logo ít nhất 1,8 giây cho trọn hiệu ứng vương miện
    function bootDone(delay) {
      clearTimeout(bootT);
      setTimeout(hideBoot, Math.max(delay, minAt - Date.now()));
    }
  }
  function hideBoot() {
    if (!bootOn) return;
    bootOn = false;
    var boot = d.getElementById('boot');
    if (boot) {
      boot.classList.add('out');
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 520);
    }
    afterBoot();
  }
  function afterBoot() {
    if (w.Season) setTimeout(w.Season.greetOnce, 600);
    setTimeout(colorHint, 2500);
    setTimeout(function () { if (w.Screens.carMaybe) w.Screens.carMaybe(); }, 300);   // 2.40: màn hình xe Tesla
    setTimeout(function () { if (w.Screens.fileBkNag) w.Screens.fileBkNag(); }, 20000);   // 2.40
    if (w.__sendItem) {   // vừa quét mã "Gửi sang điện thoại"
      var it = w.__sendItem; w.__sendItem = null;
      if (w.Screens.paintWho) w.Screens.paintWho();
      w.UI.toast('Xem tiếp từ TV · hồ sơ ' + w.Store.profileName());
      w.Player.open({ items: [it], index: 0, heading: it.title, key: 'v:' + it.id, series: it });
      return;
    }
    var ap = w.Store.keep && w.Store.keep('autoProf');   // 2.43: máy này mở thẳng vào một hồ sơ (ví dụ TV của ông bà)
    if (ap && (ap === 'guest' || w.Store.profiles().some(function (p) { return p.id === ap; }))) {
      if (w.Store.profile() !== ap) w.Store.setProfile(ap);
      if (w.Settings && w.Settings.apply) w.Settings.apply();
      if (w.Screens.paintWho) w.Screens.paintWho();
      w.Screens.goTab('home');
      if (w.Screens.afterBoot) w.Screens.afterBoot();
      return;
    }
    if (w.APP_CONFIG.ASK_PROFILE !== false && w.Screens.who && !w.Player.isOpen()) w.Screens.who(true);
    else if (w.Screens.afterBoot) w.Screens.afterBoot();   // không hỏi hồ sơ: chúc sinh nhật (nếu hôm nay)
  }

  // 2.39: nút ĐỎ: thêm / bỏ phim đang chọn khỏi Danh sách của tôi
  function colorRed() {
    var c = w.Nav && w.Nav.cur, it = c && c._item;
    if (!it) { var sc = w.Screens.current && w.Screens.current(); it = sc && sc.item; }
    if (!it || !it.id) { w.UI.toast('Chọn một phim rồi bấm nút đỏ để thêm vào Danh sách'); return; }
    var had = w.Store.isFav(it);
    w.Store.toggleFav(it);
    w.UI.toast(had ? 'Đã bỏ “' + (it.title || 'phim') + '” khỏi Danh sách' : '❤ Đã thêm “' + (it.title || 'phim') + '” vào Danh sách');
  }
  // 2.39: bảng nhắc phím màu (Samsung), hiện 3 lần đầu
  function colorHint() {
    if (!w.tizen || d.documentElement.classList.contains('mobile')) return;
    var n = +(w.Store.keep('colorHint') || 0); if (n >= 3) return;
    w.Store.keep('colorHint', n + 1);
    var b = d.createElement('div'); b.id = 'colorhint';
    b.innerHTML = '<div class="chh">Phím màu trên remote</div>' +
      [['#E5484D', 'Yêu thích phim đang chọn'], ['#3DBE6B', 'Remote điện thoại'], ['#F2C230', 'Bốc thăm phim'], ['#3B82F6', 'Tìm kiếm']]
        .map(function (x) { return '<div class="chr"><i style="background:' + x[0] + '"></i>' + x[1] + '</div>'; }).join('') +
      '<div class="chn">Bảng này hiện ' + (3 - n - 1 > 0 ? 'thêm ' + (3 - n - 1) + ' lần' : 'lần cuối') + ' · xem lại trong Hướng dẫn</div>';
    (d.getElementById('app') || d.body).appendChild(b);
    setTimeout(function () { b.classList.add('out'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 600); }, 9000);
  }
  w.colorHint = colorHint;

  // Mất mạng / có mạng lại: báo ngay bằng câu dễ hiểu
  w.addEventListener('offline', function () { if (w.UI) w.UI.toast('Mất mạng: kiểm tra Wi-Fi hoặc dây mạng. Phim đã tải vẫn xem lại được trong danh sách.'); });
  w.addEventListener('online', function () { if (w.UI) w.UI.toast('Đã có mạng lại'); });

  // Khởi động ngay khi trang sẵn sàng (không chờ font/ảnh: TV mạng chậm vẫn mở nhanh)
  var started = false;
  /* 2.47.6: iPhone (mở từ màn hình chính) có thể giữ file giao diện cũ dù app đã lên bản mới:
     app.css ghi số BUILD; khác số BUILD của app thì tải lại file giao diện mới ngay */
  function cssFresh() {
    try {
      if (!/^https?:/.test(w.location.protocol)) return;
      var want = String(w.APP_CONFIG.BUILD || ''), have = (w.getComputedStyle(d.documentElement).getPropertyValue('--tt-build') || '').trim();
      if (!want || have === want) return;
      [].forEach.call(d.querySelectorAll('link[rel="stylesheet"]'), function (l) {
        var h = l.getAttribute('href') || '';
        if (!/^css\//.test(h)) return;
        l.setAttribute('href', h.split('?')[0] + '?v=' + want + '&r=' + Date.now());
      });
      if (w.Log) w.Log.info('Tải lại giao diện: có ' + (have || '?') + ', cần ' + want);
    } catch (e) { /* bỏ qua */ }
  }
  function start() {
    if (started) return;
    started = true;
    // Bản 1.6.x trên Samsung ẩn nhầm các phim bị lỗi 153 -> hiện lại một lần
    if (!/^https?:/.test(w.location.protocol) && !w.Store.pref('fix153', false)) {
      w.Store.clearBlocked();
      w.Store.setPref('fix153', true);
    }
    w.lastKeyAt = Date.now();
    registerKeys();
    clock();
    setInterval(clock, 20000);
    d.addEventListener('keydown', onKey);
    if (!IS_TV) setupPointer();
    if (w.Log) w.Log.info('Mở app ' + w.APP_CONFIG.VERSION + ' · hồ sơ ' + w.Store.profileName());
    if (w.Season) w.Season.apply(true);
    cssFresh();
    // 2.51.5: lấy danh sách kênh mới nhất (channels.json) ngay khi mở app; có thay đổi thì áp dụng, Trang chủ tải lại
    try {
      var n0 = (w.APP_CONFIG.CHANNELS || []).length + (w.APP_CONFIG.ANIME_CHANNELS || []).length + (w.APP_CONFIG.MOVIE_CHANNELS || []).length;
      if (w.Api && w.Api.refreshShared) w.Api.refreshShared().then(function () {
        var C2 = w.APP_CONFIG, n1 = (C2.CHANNELS || []).length + (C2.ANIME_CHANNELS || []).length + (C2.MOVIE_CHANNELS || []).length;
        if (n1 !== n0 && w.Screens && w.Screens.current) { var cv = w.Screens.current(); if (cv && (cv.name === 'home' || cv.name === 'chans') && w.Screens.goTab) w.Screens.goTab(cv.name === 'chans' ? 'chans' : 'home'); }
      });
    } catch (e) { /* bỏ qua */ }
    bootWatch();
    w.Screens.init();
    if (w.Sync) w.Sync.init();
    // Mở từ mã QR sao lưu: địa chỉ có dạng .../#bk=TTQR1:... -> tự nhập rồi xóa phần mã khỏi thanh địa chỉ
    try {
      var hm = /^#bk=(TT(?:QR|BK)1:[A-Za-z0-9+\/=_-]+)/.exec(w.location.hash || '');
      if (hm && w.Sync && w.Sync.importAny) {
        try { w.history.replaceState(null, '', w.location.pathname + w.location.search); } catch (e2) { /* bỏ qua */ }
        w.Sync.importAny(hm[1]).then(function (r) {
          w.UI.toast('Đã nhập từ mã QR: ' + r.films + ' phim có tiến độ, ' + r.favs + ' phim trong danh sách');
          if (w.Screens.current && w.Screens.current().refresh) w.Screens.current().refresh();
        }, function (e3) {
          w.UI.toast(e3 && e3.nokey ? 'Cần nhập API key YouTube trong Cài đặt rồi quét lại mã QR' : 'Mã QR không đúng hoặc không nhập được');
        });
      }
    } catch (e1) { /* bỏ qua */ }
    // Mở từ mã QR "Gửi sang điện thoại": .../#send=... -> đúng hồ sơ, đúng phim, đúng chỗ
    try {
      var sm = /^#send=([^&]+)/.exec(w.location.hash || '');
      if (sm) {
        try { w.history.replaceState(null, '', w.location.pathname + w.location.search); } catch (e4) { /* bỏ qua */ }
        var pay = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(sm[1])))));
        if (pay && pay.v) {
          var pid = pay.p ? w.Store.ensureProfile(pay.p.id, pay.p.n, pay.p.a) : w.Store.profile();
          w.Store.setProfile(pid); if (w.Settings && w.Settings.apply) w.Settings.apply();
          if (pay.t > 15) w.Store.setProgress(pay.v, pay.t, pay.t + 600);
          w.__sendItem = { id: pay.v, kind: 'film', title: pay.ti || 'Phim từ TV', ch: pay.c || '', thumb: 'https://i.ytimg.com/vi/' + pay.v + '/hqdefault.jpg', hero: 'https://i.ytimg.com/vi/' + pay.v + '/maxresdefault.jpg' };
        }
      }
    } catch (e5) { /* mã hỏng: bỏ qua */ }
    if (!w.Api.hasKey()) w.UI.toast('Chế độ demo: chưa có YouTube API key. Vào Cài đặt → YouTube API key để nhập.');
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start);
  else start();
  w.addEventListener('load', start);
})(window);
