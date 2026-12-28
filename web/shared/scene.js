  // ── The ghat in the header ────────────────────────────────────
  // This state's own: the river at Banaras, by morning (from 5 to 5) or by evening,
  // and a small button that shows the other one for as long as this tab is open.
  // The pictures are files in docs/look/. top-... is wide, for a header; ghat-...
  // stands upright, for the sign-in page and for a phone.
  //
  // Two things are drawn over the picture. The river moves and its lamps flicker
  // (WebGL, 30 times a second, and only while the picture is on the screen). And from
  // Christmas to Makar Sankranti the new year floats on the water in clay lamps.
  // Where a phone has no WebGL, is slow, saves data or asks for less motion, the
  // picture stands still. Nothing else on the page depends on any of this.
  //
  //   <div class="scene" id="scene" data-pic="top"></div>   top in a header, ghat beside
  //   the sign-in form. scenePic() then picks the picture that suits the room there is
  //   <div class="deep-box" id="scene-year"></div>          where the lamps go
  //   <button id="pahar" onclick="setPahar()">              morning or evening
  var _pahar = '', _flow = null, _picsLoaded = {};
  // the shape of each picture (width by height), how high its far bank is, and the
  // edge of the landing in front: two points, 0 to 1 from the lower left corner
  var _PICS = { top: { a: 8, hz: .5, s: [.7515, 0, .815, .5] }, ghat: { a: 1240 / 1416, hz: .38, s: [0, .0125, .507, .369] } };

  // the year that floats on the river, from 25 December to 15 January; else 0
  function newYearOnRiver() {
    var now = new Date(), m = now.getMonth(), d = now.getDate();
    return (m === 11 && d >= 25) ? now.getFullYear() + 1 : (m === 0 && d <= 15) ? now.getFullYear() : 0;
  }
  // Which figures the lamps make, seven rows of five each.
  var _LAMPS = { 0: '01110 10001 10001 10001 10001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00110 01000 10000 11111',
    3: '11110 00001 00001 01110 00001 00001 11110', 4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
    6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 00100 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100' };
  // The year in lamps, lying on the water: cx, y the middle of the farthest row, w how
  // wide, h how deep it lies, k the size of one lamp. The near rows are a little larger.
  function yearLamps(year, cx, y, w, h, k) {
    var str = String(year), n = str.length * 6 - 1;
    var s = '<defs><radialGradient id="dpGlow"><stop offset="0" stop-color="#FFC25A" stop-opacity=".85"/><stop offset=".45" stop-color="#FF9A2A" stop-opacity=".28"/><stop offset="1" stop-color="#FF8A1A" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="dpFlame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A12"/><stop offset=".45" stop-color="#FFC22E"/><stop offset="1" stop-color="#FFE98A"/></linearGradient>' +
      '<linearGradient id="dpWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB648" stop-opacity=".75"/><stop offset="1" stop-color="#FF9A2A" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="dpCalm"><stop offset="0" stop-color="#050F26" stop-opacity=".9"/><stop offset=".62" stop-color="#050F26" stop-opacity=".66"/><stop offset="1" stop-color="#050F26" stop-opacity="0"/></radialGradient>' +
      '<g id="dpLamp"><ellipse cx="0" cy="8.5" rx="1.5" ry="4.5" fill="url(#dpWater)"/><circle r="8.5" fill="url(#dpGlow)"/><path d="M-4 2.2Q0 7.2 4 2.2Z" fill="#6B2F12"/>' +
      '<path d="M0-6.5C2.5-3 3.2-1 3.2 .8A3.2 3 0 0 1-3.2 .8C-3.2-1-2.5-3 0-6.5Z" fill="url(#dpFlame)"/><ellipse cy=".6" rx="1.5" ry="2.2" fill="#FFFDF0"/></g></defs>' +
      '<ellipse cx="' + cx + '" cy="' + (y + h * .52) + '" rx="' + w * .7 + '" ry="' + h * 1.1 + '" fill="url(#dpCalm)"/>';
    for (var r = 0; r < 7; r++) {
      var f = r / 6, wide = .86 + .14 * f, ry = y + h * Math.pow(f, 1.12), size = k * (.82 + .18 * f);
      for (var i = 0; i < str.length; i++) {
        var row = _LAMPS[str[i]].split(' ')[r];
        for (var c = 0; c < 5; c++) if (row[c] === '1') {
          s += '<use href="#dpLamp" class="' + 'abc'[(r * 3 + c * 5 + i) % 3] + '" transform="translate(' + (cx + (i * 6 + c - (n - 1) / 2) * w / n * wide).toFixed(1) + ' ' + ry.toFixed(1) + ') scale(' + size.toFixed(3) + ')"/>';
        }
      }
    }
    return s;
  }

  // The moving water. box holds the picture as its background; ax and ay say which part
  // of the picture is in view, as background-position does (0 to 1).
  function waterOver(box, kind, ax, ay) {
    var cv = document.createElement('canvas'), g = null, P = _PICS[kind];
    try { g = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); } catch (e) {}
    if (!g) return null;
    var frag = 'precision highp float;uniform sampler2D t;uniform vec2 r,o,k;uniform float T,hz,nt;uniform vec4 s;varying vec2 v;' +
      'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}' +
      'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}' +
      'void main(){vec2 u=o+v*k;float ed=s.x+(u.y-s.y)*(s.z-s.x)/(s.w-s.y);' +
      'float w=smoothstep(hz,hz-.03,u.y)*smoothstep(ed+.004,ed-.012,u.x);float d=(hz-u.y)/hz;vec2 p=vec2((u.x-.5)*r.x,1.)/(d+.06);' +          // w: 1 on the water
      'float a=n(vec2(p.x*1.4+T*.25,p.y*3.4+T*1.1))+.5*n(vec2(p.x*3.1-T*.4,p.y*8.+T*1.7))-.75;' +                                              // small waves, finer far off
      'vec2 q=u+w*vec2(.0022/r.x,.0105)*a*(.25+d);vec3 c=texture2D(t,q).rgb;' +
      'float hot=smoothstep(.72,.95,c.r)*smoothstep(.18,.5,c.r-c.b);float tt=T*6.,ti=floor(tt);' +                                              // lamps and glitter flicker
      'vec2 fp=vec2(u.x*r.x,u.y)*mix(30.,mix(150.,70.,d),w);float f=mix(n(fp+ti*vec2(17.3,5.1)),n(fp+(ti+1.)*vec2(17.3,5.1)),fract(tt));' +
      'c*=1.+hot*(f-.45)*mix(nt*.34,mix(.30,.70,nt),w);gl_FragColor=vec4(c,1.);}';
    function shader(type, code) { var q = g.createShader(type); g.shaderSource(q, code); g.compileShader(q); return q; }
    var p = g.createProgram();
    g.attachShader(p, shader(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}'));
    g.attachShader(p, shader(g.FRAGMENT_SHADER, frag));
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
    g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    var at = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
    var tex = g.createTexture(), ready = false, at_ = {};
    function U(name) { return at_[name] || (at_[name] = g.getUniformLocation(p, name)); }
    return {
      cv: cv,
      load: function(im) {
        g.bindTexture(g.TEXTURE_2D, tex);
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 1);
        var max = g.getParameter(g.MAX_TEXTURE_SIZE), src = im;
        if (im.width > max) {
          src = document.createElement('canvas'); src.width = max; src.height = Math.round(im.height * max / im.width);
          src.getContext('2d').drawImage(im, 0, 0, src.width, src.height);
        }
        g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src);
        [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR]].forEach(function(x) { g.texParameteri(g.TEXTURE_2D, x[0], x[1]); });
        ready = true;
      },
      draw: function(t) {
        var w = box.clientWidth, h = box.clientHeight;
        if (!ready || !w || !h) return false;
        var dp = Math.min(window.devicePixelRatio || 1, 1.6), W = Math.round(w * dp), H = Math.round(h * dp);
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        g.viewport(0, 0, W, H);
        var b = w / h, kx = Math.min(1, b / P.a), ky = Math.min(1, P.a / b);
        g.uniform2f(U('k'), kx, ky); g.uniform2f(U('o'), (1 - kx) * ax, (1 - ky) * (1 - ay)); g.uniform2f(U('r'), P.a, 1);
        g.uniform1f(U('hz'), P.hz); g.uniform4f(U('s'), P.s[0], P.s[1], P.s[2], P.s[3]); g.uniform1f(U('T'), t); g.uniform1f(U('nt'), _pahar === 'shaam' ? 1 : 0);
        g.drawArrays(g.TRIANGLES, 0, 3);
        if (!cv.parentNode) box.appendChild(cv);   // over the picture only once there is something on it
        return true;
      },
      stop: function() { if (cv.parentNode) cv.parentNode.removeChild(cv); var x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
  }

  function sceneIsWide() { return window.innerWidth > 900; }
  // The wide picture for a header on a laptop, and for any very low box (a phone on its
  // side); the upright one for the rest.
  function scenePic() {
    var box = document.getElementById('scene'), w = box.clientWidth;
    return (w > 540 && w > 4.5 * box.clientHeight) || (sceneIsWide() && box.getAttribute('data-pic') === 'top') ? 'top' : 'ghat';
  }
  // The new year, where the water is open. A narrow window shows only a part of the
  // picture: there the year draws in, and stays away when there is no room for it.
  var _yearNow = '';
  function paintYear() {
    var box = document.getElementById('scene-year'), year = newYearOnRiver(), html = '', w = box.clientWidth;
    var top = scenePic() === 'top', wide = sceneIsWide();
    if (year && !top && document.getElementById('scene').getAttribute('data-pic') === 'top') {   // the header on a phone
      html = '<svg class="deep" style="left:0;bottom:0;width:200px;height:134px" viewBox="0 0 180 120">' + yearLamps(year, 56, 40, 98, 30, .37) + '</svg>';
    } else if (year && w) {
      // the picture's own size, and the open water in it: from x to x2, y the farthest row, d how deep; k the size of a lamp
      var P = top ? { w: 1600, h: 200, x: 846, x2: 1060, y: 108, d: 56, k: .74 } : { w: 680, h: 800, x: 16, x2: 198, y: wide ? 580 : 595, d: 59, k: .68 };
      var one = Math.max(w / P.w, box.clientHeight / P.h), from = (P.w - w / one) / (top ? 1 : 2);   // the first part of it that is seen
      var b = box.getBoundingClientRect(), first = from, line = document.createRange(), words = document.querySelector('.welcome-words');
      if (top) [].forEach.call(document.querySelectorAll('.topbar-title, .topbar-sub, .welcome-words h1, .welcome-words p'), function(e) {
        line.selectNodeContents(e);
        var t = line.getBoundingClientRect();   // the year begins after every line that reaches down to the water; on the sign-in page beside the words
        if (words || t.bottom - b.top > P.y * one) from = Math.max(from, first + (t.right - b.left) / one);
      });
      var x = Math.max(P.x, from + 14), f = (P.x2 - x) / (P.x2 - P.x), y = P.y + P.d * (1 - f) / 2;
      if (words && !wide && !top) {
        // Above the form the picture can be rather low (half a laptop screen, a small phone). There the
        // year moves down, clear of the words, and is no wider than the water: the edge of the landing runs
        // down to the left corner (_PICS), and paintScene holds this picture at .5 and .9.
        var G = _PICS.ghat, lean = (G.s[2] - G.s[0]) / (G.s[3] - G.s[1]), high = box.clientHeight / one;
        var pw = Math.max(w / one, high * G.a), ph = pw / G.a;
        y = Math.max(y, P.h - high + (words.getBoundingClientRect().bottom - b.top + 18) / one);
        var edge = (P.w - pw) / 2 + pw * lean * (1 - G.s[1] - (y - P.h + high - (high - ph) * .9) / ph);
        f = Math.min(f, (edge - x) / (P.x2 - P.x + lean * G.a * P.d));
      }
      var long = (P.x2 - P.x) * f;
      if (long * one > 76) {   // smaller than that it cannot be read
        html = '<svg class="deep" style="left:0;top:0;width:100%;height:100%" viewBox="0 0 ' + P.w + ' ' + P.h + '" preserveAspectRatio="' + (top ? 'xMaxYMid' : 'xMidYMax') + ' slice">' +
          yearLamps(year, x + long / 2, y, long, P.d * f, P.k * f) + '</svg>';
      }
    }
    if (html !== _yearNow) { _yearNow = html; box.innerHTML = html; }
  }
  function paintScene() {
    var box = document.getElementById('scene'), kind = scenePic();
    // where the picture is held, the same for the css background and the water
    var ax = kind === 'top' ? 1 : .5, ay = kind === 'top' ? .5 : (box.getAttribute('data-pic') === 'top' ? .84 : (sceneIsWide() ? 1 : .9));
    box.style.backgroundImage = 'var(--' + kind + ')';
    box.style.backgroundPosition = ax * 100 + '% ' + ay * 100 + '%';
    paintYear();
    if (_flow) { _flow.stop(); _flow = null; }
    if (_sceneStill || !box.clientWidth) return;   // no width: a page inside another, without a header of its own
    var flow = _flow = waterOver(box, kind, ax, ay), name = kind + '-' + _pahar;
    if (!flow) return;
    if (_picsLoaded[name]) { flow.load(_picsLoaded[name]); return; }
    var im = new Image();
    im.onload = function() { _picsLoaded[name] = im; if (_flow === flow) flow.load(im); };
    im.src = 'look/' + name + '.webp';
  }

  // Without a choice: the other one. The choice is kept while this tab is open.
  function setPahar(which) {
    _pahar = which || (_pahar === 'subah' ? 'shaam' : 'subah');
    if (!which) { try { sessionStorage.setItem('eg_pahar', _pahar); } catch (e) {} }
    document.documentElement.setAttribute('data-pahar', _pahar);
    var b = document.getElementById('pahar');
    if (b) b.innerHTML = '<span class="ic i-' + (_pahar === 'subah' ? 'moon' : 'sun') + '"></span>';
    paintScene();
  }

  // Less motion, less data: the picture stays still.
  var _sceneStill = (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches) || !!(navigator.connection && navigator.connection.saveData);
  (function() {
    var chosen = '', hour = new Date().getHours(), seen = '', last = 0, slow = 0, drawn = 0;
    try { chosen = sessionStorage.getItem('eg_pahar') || ''; } catch (e) {}
    setPahar(/^(subah|shaam)$/.test(chosen) ? chosen : (hour >= 5 && hour < 17 ? 'subah' : 'shaam'));
    // The window changes, the letters arrive, the title is another one, or the form below the
    // picture grows: perhaps the other picture suits now, and the year finds its place again.
    function refit() { var now = scenePic() + sceneIsWide(); if (now !== seen) { seen = now; paintScene(); } else paintYear(); }
    seen = scenePic() + sceneIsWide();
    window.addEventListener('resize', refit);
    if (window.ResizeObserver) {
      var see = new ResizeObserver(refit);
      [].forEach.call(document.querySelectorAll('#scene, .topbar-title, .topbar-sub, .welcome-words, .welcome-words h1'), function(e) { see.observe(e); });
    }
    var box = document.getElementById('scene');
    function tick(now) {
      if (!_flow) { setTimeout(function() { requestAnimationFrame(tick); }, 500); return; }
      requestAnimationFrame(tick);
      var gap = now - last;
      if (document.hidden || gap < 33) return;
      last = now;
      var place = box.getBoundingClientRect();
      if (place.bottom < 1 || place.top > window.innerHeight) return;   // scrolled away
      if (!_flow.draw(now / 1000)) return;
      // A phone that cannot keep up gets the still picture back.
      if (gap < 1000 && ++drawn <= 60) { if (gap > 110) slow++; if (slow > 25) { _sceneStill = true; _flow.stop(); _flow = null; } }
    }
    if (!_sceneStill) requestAnimationFrame(tick);
  })();
