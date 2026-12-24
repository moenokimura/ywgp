/* 山本アプリ — standalone runtime (renders the screen templates without the design editor) */
(function () {
  'use strict';
  window.DCLogic = class DCLogic {
    constructor() { this.state = {}; }
    setState(patch) {
      this.state = Object.assign({}, this.state, typeof patch === 'function' ? patch(this.state) : patch);
      if (this.__render) this.__render();
    }
  };

  const RE = /\{\{\s*([^}]+?)\s*\}\}/g;
  function lookup(scope, expr) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    let v = scope;
    for (const k of expr.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function interp(str, scope) {
    return str.replace(RE, (_, e) => { const v = lookup(scope, e); return v == null ? '' : String(v); });
  }
  function single(str) { const m = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/.exec(str); return m ? m[1] : null; }

  function proc(node, scope, refs) {
    if (node.nodeType === 3) { if (node.nodeValue.indexOf('{{') >= 0) node.nodeValue = interp(node.nodeValue, scope); return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'sc-if') {
      const e = single(node.getAttribute('value') || '');
      const ok = e ? !!lookup(scope, e) : false;
      const frag = document.createDocumentFragment();
      if (ok) { while (node.firstChild) frag.appendChild(node.firstChild); Array.from(frag.childNodes).forEach((c) => proc(c, scope, refs)); }
      node.replaceWith(frag);
      return;
    }
    if (tag === 'sc-for') {
      const e = single(node.getAttribute('list') || '');
      const as = node.getAttribute('as') || 'item';
      const list = (e && lookup(scope, e)) || [];
      const frag = document.createDocumentFragment();
      list.forEach((item, i) => {
        const s = Object.create(scope); s[as] = item; s[as + 'Index'] = i;
        const holder = document.createElement('div');
        Array.from(node.childNodes).forEach((c) => holder.appendChild(c.cloneNode(true)));
        Array.from(holder.childNodes).forEach((c) => proc(c, s, refs));
        while (holder.firstChild) frag.appendChild(holder.firstChild);
      });
      node.replaceWith(frag);
      return;
    }
    for (const a of Array.from(node.attributes)) {
      const name = a.name, val = a.value;
      if (name.indexOf('hint-') === 0) { node.removeAttribute(name); continue; }
      if (val.indexOf('{{') < 0) continue;
      const lname = name.toLowerCase();
      if (lname.indexOf('on') === 0 && lname.length > 2) {
        node.removeAttribute(name);
        const fn = lookup(scope, single(val) || '');
        if (typeof fn === 'function') node.addEventListener(lname.slice(2), (ev) => fn(ev));
      } else if (lname === 'ref') {
        node.removeAttribute(name);
        const fn = lookup(scope, single(val) || '');
        if (typeof fn === 'function') refs.push([fn, node]);
      } else {
        node.setAttribute(name, interp(val, scope));
      }
    }
    Array.from(node.childNodes).forEach((c) => proc(c, scope, refs));
  }

  function fit(root) {
    const scr = root.firstElementChild; if (!scr) return;
    const W = 390, H = 844, vw = window.innerWidth, vh = Math.min(window.innerHeight, document.documentElement.clientHeight || 1e9, (window.visualViewport && window.visualViewport.height) || 1e9);
    // PC（横長で広い画面）: スマホ画面を縦いっぱいに収めて中央に置き、左に案内を出す
    const desk = vw >= 700 && vw > vh;
    const s = desk ? Math.min((vh - 48) / H, 1.25) : Math.min(vw / W, 1.6);
    const Hs = desk ? H : Math.ceil(vh / s);
    root.style.width = W + 'px';
    root.style.transformOrigin = '0 0';
    root.style.transform = 'scale(' + s + ')';
    const left = Math.max(0, (vw - W * s) / 2 + (desk && vw >= 1100 ? 150 : 0));
    root.style.marginLeft = left + 'px';
    root.style.marginTop = desk ? Math.max(0, (vh - H * s) / 2) + 'px' : '';
    scr.style.height = Hs + 'px';
    scr.style.borderRadius = desk ? '30px' : '';
    scr.style.boxShadow = desk ? '0 30px 80px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.08)' : '';
    document.documentElement.style.background = desk ? 'radial-gradient(120% 90% at 30% 20%, #1F3E94 0%, #0B1A45 55%, #050B1E 100%)' : '';
    document.documentElement.style.minHeight = desk ? '100%' : '';
    document.body.style.background = desk ? 'transparent' : '';
    document.body.style.overflow = desk ? 'hidden' : '';
    let dp = document.getElementById('ywp-desk');
    if (desk && vw >= 1100) {
      if (!dp) {
        dp = document.createElement('div'); dp.id = 'ywp-desk';
        dp.style.cssText = 'position:fixed;top:50%;transform:translateY(-50%);width:300px;color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;display:flex;flex-direction:column;gap:14px;pointer-events:none;z-index:1';
        dp.innerHTML = '<div style="font-family:\'YPoppins\',\'Poppins\',sans-serif;font-size:64px;font-weight:700;letter-spacing:.04em;line-height:1">YWP</div>'
          + '<div style="font-size:13px;letter-spacing:.14em;color:#B9CBF3">YAMAMOTO-GUMI WARIISHI PLANT</div>'
          + '<div style="width:44px;height:3px;border-radius:2px;background:#D9B25F"></div>'
          + '<div style="font-size:20px;font-weight:700;line-height:1.5">上士別 試乗会アプリ</div>'
          + '<div style="font-size:14px;line-height:1.8;color:#CFDBFA">スマホで開くと、もっと使いやすくなります。<br>ホーム画面に追加して使ってください。</div>';
        document.body.appendChild(dp);
      }
      dp.style.display = 'flex';
      dp.style.left = Math.max(24, left - 360) + 'px';
    } else if (dp) dp.style.display = 'none';
    // home map: shrink the 600px map box on short screens so the card below stays visible
    const box = Array.from(scr.children).find((c) => /height:\s*(600|545)px/.test(c.getAttribute('style') || '') && /position:\s*relative/.test(c.getAttribute('style') || ''));
    const MB = box && box._mb ? box._mb : (box ? (box._mb = /height:\s*545px/.test(box.getAttribute('style')) ? 545 : 600) : 600);
    if (box) {
      let inner = box.querySelector(':scope > .fit-inner');
      if (!inner) {
        inner = document.createElement('div'); inner.className = 'fit-inner';
        inner.style.cssText = 'position:absolute;left:0;top:0;width:390px;height:600px;transform-origin:0 0';
        while (box.firstChild) inner.appendChild(box.firstChild);
        box.appendChild(inner);
      }
      const zl = inner.querySelector('.map-zoom'); if (zl) setupZoom(box, zl);
      // マップの高さ = 画面の高さ − ナビ − 下の案内の中身の高さ（はみ出しも余白もできないように）
      const content = Array.from(scr.children).find((c) => c !== box && /flex:\s*1/.test(c.getAttribute('style') || ''));
      const nav = Array.from(scr.children).find((c) => c.tagName === 'NAV');
      let h = MB;
      if (content && nav) {
        const cs = getComputedStyle(content);
        const kids = Array.from(content.children).filter((c) => getComputedStyle(c).position !== 'absolute' && c.offsetParent !== null);
        let need = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + (parseFloat(cs.rowGap || cs.gap) || 0) * Math.max(0, kids.length - 1);
        kids.forEach((c) => { const m = getComputedStyle(c); need += Math.max(c.offsetHeight, c.scrollHeight) + parseFloat(m.marginTop) + parseFloat(m.marginBottom); });
        h = Math.min(MB, Math.max(340, Math.floor(Hs - nav.offsetHeight - need)));
      } else if (Hs < H) h = Math.max(360, MB - (H - Hs));
      // 地図は縮めずに横幅いっぱいのまま。高さが足りないときは上下を少しずつ切る
      const apply = (h) => {
        const d = MB - h;
        box.style.height = h + 'px';
        box.querySelectorAll(':scope > .fit-fill-l, :scope > .fit-fill-r').forEach((f) => { f.style.display = 'none'; });
        // 下の森から先に削る（上は削らない＝上の吹き出しがOPボタンに被らない）。下は68pxまで（場所の表示が第2コースの吹き出しに被らない範囲）
        const cb = d > 0 ? Math.min(d, 68) : 0, ct = d > 0 ? Math.round(d - cb) : 0;
        inner.style.transform = ct > 0 ? 'translateY(' + (-ct) + 'px)' : '';
        inner.querySelectorAll('.fit-top').forEach((e) => { e.style.marginTop = ct > 0 ? ct + 'px' : ''; });
        inner.querySelectorAll('.fit-bot').forEach((e) => { e.style.marginTop = d > 0 ? (-Math.round(cb)) + 'px' : ''; });
      };
      apply(h);
    }
    // opening: scale the whole intro to fit short screens
    const intro = scr.querySelector('.y-intro');
    if (intro) {
      const k2 = Math.min(1, Hs / H);
      intro.style.height = H + 'px'; intro.style.bottom = 'auto';
      intro.style.transformOrigin = '50% 0';
      if (!window._yFull) intro.style.transform = k2 < 1 ? 'scale(' + k2 + ')' : '';
      // 雲が開くタイミングで、縮めていたオープニングを画面いっぱいに広げて左右の黒帯を消す
      if (k2 < 1 && !window._yGrow) {
        window._yGrow = 1;
        const wait = Math.max(0, 6700 - performance.now());
        setTimeout(() => {
          window._yFull = 1;
          intro.style.transition = 'transform 1.3s cubic-bezier(.45,0,.3,1)';
          intro.style.transform = 'scale(1)';
          intro.style.outline = '';
        }, wait);
      }
      intro.style.boxShadow = k2 < 1 ? '0 0 0 600px #050B1E' : '';
      // 縮めたときの縁のすき間から下の地図が白く透けるのを防ぐ（縁を1pxだけ紺で重ねる）
      intro.style.outline = (k2 < 1 && !window._yFull) ? '3px solid #050B1E' : ''; intro.style.outlineOffset = '-1px';
      intro.style.overflow = 'hidden';
    }
  }


  /* ---- 画面切り替え演出 ---- */
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function () {
    const st = document.createElement('style');
    st.textContent = 'a,button{transition:scale .16s ' + EASE + ',filter .16s}a:active,button:active{scale:.96;filter:brightness(.96)}';
    document.head.appendChild(st);
  })();
  function enter(root) {
    let dir = null;
    try { dir = sessionStorage.getItem('yDir'); sessionStorage.removeItem('yDir'); } catch (e) {}
    if (reduce || !root.animate || !dir) return;
    const k = dir === 'fwd' ? [{ opacity: 0, translate: '48px 0' }, { opacity: 1, translate: '0 0' }]
      : dir === 'back' ? [{ opacity: 0, translate: '-48px 0' }, { opacity: 1, translate: '0 0' }]
      : [{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }];
    root.animate(k, { duration: dir === 'fade' ? 260 : 340, easing: EASE });
  }
  function wireLinks(root) {
    document.addEventListener('click', (ev) => {
      const a = ev.target.closest && ev.target.closest('a[href]');
      if (!a || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || a.target === '_blank') return;
      const href = a.getAttribute('href');
      if (!/\.dc\.html$|^index\.html$/.test(href) || /^https?:/.test(href)) return;
      if (location.pathname.endsWith('/' + href)) { ev.preventDefault(); return; }
      if (a.dataset.instant) {
        ev.preventDefault();
        document.documentElement.style.background = document.body.style.background = '#FFFFFF';
        location.replace(href);
        return;
      }
      const dir = (a.closest('nav') || (a.parentElement && a.parentElement.querySelector(':scope > [aria-current]'))) ? 'fade' : (/戻る/.test(a.getAttribute('aria-label') || '') || href === 'Main.dc.html') ? 'back' : 'fwd';
      try { sessionStorage.setItem('yDir', dir); } catch (e) {}
      if (reduce || !root.animate) return;
      ev.preventDefault();
      const out = dir === 'fwd' ? { opacity: 0, translate: '-24px 0' } : dir === 'back' ? { opacity: 0, translate: '24px 0' } : { opacity: 0 };
      const an = root.animate([{ opacity: 1, translate: '0 0' }, out], { duration: 160, easing: 'ease-in', fill: 'forwards' });
      an.onfinish = () => { location.href = href; };
    });
    window.addEventListener('pageshow', (e) => { if (e.persisted) root.getAnimations().forEach((x) => x.cancel()); });
  }

  // 公開期間の終了：<meta name="ywp-end" content="2027-02-05T23:59:59+09:00"> を過ぎたら終了画面だけを出す
  function ended() {
    const m = document.querySelector('meta[name="ywp-end"]');
    const v = m && m.content;
    if (!v) return false;
    const t = Date.parse(v);
    if (isNaN(t) || Date.now() <= t) return false;
    try { Object.keys(localStorage).forEach((k) => { if (/^(ymt|ywp)-/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
    try { sessionStorage.clear(); } catch (e) {}
    document.title = 'YWP';
    document.body.innerHTML = '<div style="position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px;background:#050B1E;color:#fff;text-align:center;font-family:-apple-system,BlinkMacSystemFont,\'Hiragino Sans\',sans-serif">'
      + '<div style="font-size:30px;font-weight:700;letter-spacing:.18em;margin-bottom:26px">YWP</div>'
      + '<div style="width:40px;height:1px;background:#C9A24A;margin-bottom:26px"></div>'
      + '<div style="font-size:17px;font-weight:600;margin-bottom:12px">公開は終了しました</div>'
      + '<div style="font-size:13px;line-height:1.9;color:rgba(255,255,255,.72)">ご参加ありがとうございました</div>'
      + '<div style="font-size:11px;line-height:1.8;color:rgba(255,255,255,.45);margin-top:22px">This app is no longer available.<br>Thank you for joining us.</div>'
      + '</div>';
    return true;
  }
  // 横スクロールのタブで、今いるページのタブが隠れていたら見える位置までずらす
  function showTab() {
    document.querySelectorAll('a[aria-current="page"]').forEach((a) => {
      const p = a.parentElement; if (!p || p.scrollWidth <= p.clientWidth + 2) return;
      const r = a.offsetLeft + a.offsetWidth + 16 - p.clientWidth; if (r > p.scrollLeft) p.scrollLeft = r;
    });
  }
  function boot() {
    if (ended()) return;
    setTimeout(showTab, 400); setTimeout(showTab, 1200);
    const tpl = document.getElementById('dc-template');
    const root = document.getElementById('app');
    const Comp = window.Component || class extends window.DCLogic { renderVals() { return {}; } };
    const c = new Comp();
    const render = () => {
      const keep = Array.from(root.querySelectorAll('main')).map((m) => m.scrollTop);
      const frag = tpl.content.cloneNode(true);
      const refs = [];
      const vals = (c.renderVals && c.renderVals()) || {};
      Array.from(frag.childNodes).forEach((n) => proc(n, vals, refs));
      root.replaceChildren(frag);
      refs.forEach(([fn, el]) => fn(el));
      fit(root);
      Array.from(root.querySelectorAll('main')).forEach((m, i) => { if (keep[i]) m.scrollTop = keep[i]; });
    };
    c.__render = render;
    render();
    window.addEventListener('resize', () => fit(root));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => fit(root));
    setTimeout(() => fit(root), 400);
    wireLinks(root);
    if (!root.querySelector('.y-intro')) enter(root);
    if (c.componentDidMount) c.componentDidMount();
    window.addEventListener('pagehide', () => { if (c.componentWillUnmount) c.componentWillUnmount(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

// ホームのマップを2本指で拡大・縮小、1本指で動かす。ダブルタップで拡大/元に戻す
function setupZoom(box, layer) {
  if (layer._z) return; layer._z = 1;
  box.style.touchAction = 'none';
  const W = 390, HC = 545;
  let s = 1, tx = 0, ty = 0;
  const pts = new Map(); let base = null, moved = false, lastTap = 0, down = null;
  const btn = document.createElement('button');
  btn.textContent = '全体を表示';
  btn.style.cssText = 'position:absolute;left:50%;top:18px;transform:translateX(-50%);z-index:4;display:none;align-items:center;height:32px;padding:0 14px;border:0;border-radius:999px;background:rgba(255,255,255,.95);box-shadow:0 4px 12px rgba(11,26,58,.22);color:#2A4FB0;font-size:13px;font-weight:700;font-family:inherit';
  box.appendChild(btn);
  const clamp = () => { s = Math.min(3, Math.max(1, s)); tx = Math.min(0, Math.max(W * (1 - s), tx)); ty = Math.min(0, Math.max(HC * (1 - s), ty)); if (s === 1) { tx = 0; ty = 0; } };
  const set = (anim) => { clamp(); layer.style.transition = anim ? 'transform .28s ease' : 'none'; layer.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')'; btn.style.display = s > 1.01 ? 'flex' : 'none'; };
  const loc = (e) => { const r = layer.parentElement.getBoundingClientRect(); const k = r.width / (layer.parentElement.offsetWidth || 390) || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const snap = () => {
    const v = Array.from(pts.values());
    if (v.length >= 2) { const a = v[0], b = v[1]; base = { s, tx, ty, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
    else if (v.length === 1) base = { s, tx, ty, cx: v[0].x, cy: v[0].y };
    else base = null;
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); s = 1; set(true); });
  box.addEventListener('pointerdown', (e) => {
    if (e.target === btn) return;
    pts.set(e.pointerId, loc(e)); if (pts.size === 1) { moved = false; down = loc(e); }
    snap();
  }, true);
  box.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = loc(e); pts.set(e.pointerId, p);
    if (down && Math.hypot(p.x - down.x, p.y - down.y) > 6) moved = true;
    const v = Array.from(pts.values());
    if (v.length >= 2 && base && base.d) {
      const a = v[0], b = v[1], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const ns = Math.min(3, Math.max(1, base.s * d / base.d));
      const px = (base.cx - base.tx) / base.s, py = (base.cy - base.ty) / base.s;
      s = ns; tx = cx - px * ns; ty = cy - py * ns; moved = true; set(false);
    } else if (v.length === 1 && base && s > 1) {
      tx = base.tx + (p.x - base.cx); ty = base.ty + (p.y - base.cy); set(false);
    }
  }, true);
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    const wasMulti = pts.size > 1; pts.delete(e.pointerId); snap();
    if (pts.size === 0 && !moved && !wasMulti) {
      const now = Date.now();
      if (now - lastTap < 320) {
        const p = loc(e);
        if (s > 1.01) s = 1; else { const px = (p.x - tx) / s, py = (p.y - ty) / s; s = 2; tx = p.x - px * s; ty = p.y - py * s; }
        set(true); lastTap = 0; box._sup = Date.now();
      } else lastTap = now;
    }
    if (moved) box._sup = Date.now();
  };
  box.addEventListener('pointerup', up, true);
  box.addEventListener('pointercancel', up, true);
  box.addEventListener('click', (e) => { if (e.target !== btn && box._sup && Date.now() - box._sup < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
}

// 別ページから #id 付きで来たら、その場所までスクロールして少し光らせる
window.addEventListener('load', () => {
  const id = location.hash.slice(1); if (!id) return;
  const go = (n) => { const el = document.getElementById(id); if (!el) { if (n < 20) setTimeout(() => go(n + 1), 150); return; }
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    el.style.transition = 'background-color .6s'; el.style.backgroundColor = '#FFF1D6';
    setTimeout(() => { el.style.backgroundColor = ''; }, 1600); };
  setTimeout(() => go(0), 500);
});
