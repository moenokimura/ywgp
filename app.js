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
    const s = Math.min(vw / W, 1.6);
    const Hs = Math.ceil(vh / s);
    root.style.width = W + 'px';
    root.style.transformOrigin = '0 0';
    root.style.transform = 'scale(' + s + ')';
    root.style.marginLeft = Math.max(0, (vw - W * s) / 2) + 'px';
    scr.style.height = Hs + 'px';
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
      const apply = (h) => {
        const k = h / MB;
        box.style.height = h + 'px';
        // 縮めたときに左右にできる隙間を、マップの端の色をのばして埋める
        const src = (inner.querySelector('img') || {}).src;
        const off = (W - W * k) / 2;
        ['l', 'r'].forEach((side) => {
          let f = box.querySelector(':scope > .fit-fill-' + side);
          if (k < 1 && src) {
            if (!f) { f = document.createElement('div'); f.className = 'fit-fill-' + side; box.insertBefore(f, inner); }
            const bw = W * (off + 2) / 6;
            f.style.cssText = 'position:absolute;top:0;' + (side === 'l' ? 'left:0;' : 'right:0;') + 'width:' + (off + 2) + 'px;height:' + h + 'px;background:url(' + JSON.stringify(src) + ') ' + (side === 'l' ? '0' : '100%') + ' 0/' + bw + 'px ' + (600 * k) + 'px no-repeat;filter:blur(1.5px);pointer-events:none';
          } else if (f) f.style.display = 'none';
        });
        inner.style.transform = k < 1 ? 'translateX(' + ((W - W * k) / 2) + 'px) scale(' + k + ')' : '';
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
        }, wait);
      }
      intro.style.boxShadow = k2 < 1 ? '0 0 0 600px #050B1E' : '';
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

  function boot() {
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
