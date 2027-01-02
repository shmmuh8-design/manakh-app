/* ---------- 🔭 السماء الحية — وجّه جوالك للسماء وشوف النجوم والكواكب (مثل SkyView) ----------
   الحسابات كلها داخل الجوال: مكتبة astronomy-engine (MIT) للكواكب والقمر والشمس،
   وكتالوج d3-celestial (BSD) للنجوم وخطوط المجموعات النجمية. */
(function(){
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const ls = { get(k, d){ try{ const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; }catch(e){ return d; } }, set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} } };
  const me = () => { const c = (typeof selectedCityRef !== 'undefined' && selectedCityRef) || {}; return { lat: typeof c.lat === 'number' ? c.lat : 23.588, lon: typeof c.lon === 'number' ? c.lon : 58.383, name: c.name || 'مسقط' }; };
  const num = x => String(x).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const fT = new Intl.DateTimeFormat('ar-OM-u-nu-latn', { hour:'numeric', minute:'2-digit' });
  const fDT = new Intl.DateTimeFormat('ar-OM-u-nu-latn', { weekday:'short', hour:'numeric', minute:'2-digit' });

  const BODIES = [
    { key:'Sun', ar:'الشمس', en:'Sun', col:'#ffd54a', r:11, kind:'نجمنا' },
    { key:'Moon', ar:'القمر', en:'Moon', col:'#eef1f7', r:10, kind:'تابع الأرض' },
    { key:'Mercury', ar:'عطارد', en:'Mercury', col:'#c9b8a0', r:4, kind:'كوكب' },
    { key:'Venus', ar:'الزهرة', en:'Venus', col:'#fff3c4', r:6, kind:'كوكب' },
    { key:'Mars', ar:'المريخ', en:'Mars', col:'#ff7a4d', r:5, kind:'كوكب' },
    { key:'Jupiter', ar:'المشتري', en:'Jupiter', col:'#ffe2b0', r:6, kind:'كوكب' },
    { key:'Saturn', ar:'زحل', en:'Saturn', col:'#f1d79a', r:5, kind:'كوكب' },
    { key:'Uranus', ar:'أورانوس', en:'Uranus', col:'#9fe7ef', r:3, kind:'كوكب (يحتاج منظار)' },
    { key:'Neptune', ar:'نبتون', en:'Neptune', col:'#8aa8ff', r:3, kind:'كوكب (يحتاج منظار)' }
  ];
  const DIRS = [[0,'شمال'],[45,'ش.شرق'],[90,'شرق'],[135,'ج.شرق'],[180,'جنوب'],[225,'ج.غرب'],[270,'غرب'],[315,'ش.غرب']];
  const dirName = az => ['الشمال','الشمال الشرقي','الشرق','الجنوب الشرقي','الجنوب','الجنوب الغربي','الغرب','الشمال الغربي'][Math.round(((az % 360) + 360) % 360 / 45) % 8];

  let ov, cv, ctx, video, info, toastEl, searchEl, stream = null, raf = 0, open = false;
  let W = 0, H = 0, dpr = 1;
  let Rs = null, iosOff = null, absSeen = false, lastOri = 0, sensorOK = false;
  let manual = false, view = { az:180, alt:35, fov:62 }, arFov = ls.get('sky-fov', 62);
  let nudge = ls.get('sky-nudge', 0);
  let stars = [], lines = [], cons = [], bodies = [], lastCalc = 0, libsReady = false;
  let sel = null, target = null, pinned = false, camWanted = true;

  // ---------- تحميل المكتبة والبيانات وقت الحاجة بس ----------
  function loadScript(src){
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src)); document.head.appendChild(s); });
  }
  function loadLibs(){
    const jobs = [];
    if(!window.Astronomy) jobs.push(loadScript('art/astronomy.min.js'));
    if(!window.SKY_STARS) jobs.push(loadScript('art/sky-data.js'));
    return Promise.all(jobs);
  }

  // ---------- الواجهة ----------
  function css(){
    if(document.getElementById('skyCss')) return;
    const st = document.createElement('style'); st.id = 'skyCss';
    st.textContent = `
#skyOv{position:fixed;inset:0;z-index:99990;background:#02040c;color:#fff;font-family:inherit;direction:rtl;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}
#skyOv video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#skyOv canvas{position:absolute;inset:0;width:100%;height:100%}
#skyOv .sk-top{position:absolute;top:0;left:0;right:0;padding:calc(env(safe-area-inset-top) + 8px) 12px 8px;display:flex;align-items:center;gap:8px;background:linear-gradient(#000a,#0000)}
#skyOv .sk-top b{flex:1;font-size:1.05rem}
#skyOv .sk-top small{display:block;font-weight:400;font-size:.72rem;opacity:.75}
#skyOv button{font:inherit;color:#fff;border:0;background:#ffffff22;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-radius:14px;min-width:42px;height:42px;padding:0 10px;font-size:1.05rem}
#skyOv button.on{background:#ffffffd9;color:#0b1230}
#skyOv .sk-bot{position:absolute;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom) + 10px);display:flex;flex-direction:column;gap:8px}
#skyOv .sk-info{background:#0b1230d9;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid #ffffff22;border-radius:18px;padding:12px 14px;min-height:20px}
#skyOv .sk-info h3{margin:0;font-size:1.15rem}
#skyOv .sk-info h3 span{font-size:.8rem;opacity:.7;font-weight:400;margin-inline-start:6px}
#skyOv .sk-info p{margin:4px 0 0;font-size:.88rem;opacity:.9;line-height:1.6}
#skyOv .sk-row{display:flex;gap:8px;justify-content:center}
#skyOv .sk-toast{position:absolute;top:calc(env(safe-area-inset-top) + 64px);left:50%;transform:translateX(-50%);background:#000c;padding:8px 14px;border-radius:12px;font-size:.86rem;max-width:88%;text-align:center;opacity:0;transition:opacity .25s;pointer-events:none}
#skyOv .sk-toast.on{opacity:1}
#skyOv .sk-search{position:absolute;inset:0;background:#02040cf2;display:none;flex-direction:column;padding:calc(env(safe-area-inset-top) + 12px) 14px 14px}
#skyOv .sk-search.on{display:flex}
#skyOv .sk-search input{font:inherit;font-size:1rem;padding:12px;border-radius:14px;border:1px solid #ffffff33;background:#ffffff14;color:#fff;margin:10px 0;user-select:text;-webkit-user-select:text}
#skyOv .sk-list{overflow-y:auto;display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start}
#skyOv .sk-list button{height:auto;padding:9px 12px;font-size:.92rem}
#skyOv .sk-list button i{font-style:normal;opacity:.6;font-size:.75rem;margin-inline-start:4px}`;
    document.head.appendChild(st);
  }

  function build(){
    css();
    ov = document.createElement('div'); ov.id = 'skyOv';
    ov.innerHTML = `<video playsinline muted autoplay></video><canvas></canvas>
      <div class="sk-top"><button data-a="x" aria-label="إغلاق">✕</button><b>🔭 السماء الحية<small id="skySub">جاري التجهيز…</small></b>
        <button data-a="find" aria-label="بحث">🔍</button><button data-a="mode" aria-label="الوضع">✋</button><button data-a="cam" aria-label="الكاميرا">📷</button></div>
      <div class="sk-toast"></div>
      <div class="sk-bot"><div class="sk-info"><p>وجّه جوالك للسماء ✨ واضغط على أي نجم أو كوكب</p></div>
        <div class="sk-row"><button data-a="l" aria-label="لف البوصلة يسار">↺</button><button data-a="cal">🧭 معايرة</button><button data-a="r" aria-label="لف البوصلة يمين">↻</button><button data-a="zin">＋</button><button data-a="zout">－</button></div></div>
      <div class="sk-search"><div style="display:flex;align-items:center;gap:8px"><button data-a="sx">✕</button><b style="flex:1">وين أدوّر؟</b></div>
        <input type="search" placeholder="اكتب: سهيل، الثريا، المريخ…" autocomplete="off"><div class="sk-list"></div></div>`;
    document.body.appendChild(ov);
    cv = ov.querySelector('canvas'); ctx = cv.getContext('2d'); video = ov.querySelector('video');
    info = ov.querySelector('.sk-info'); toastEl = ov.querySelector('.sk-toast'); searchEl = ov.querySelector('.sk-search');
    ov.addEventListener('click', onBtn);
    searchEl.querySelector('input').addEventListener('input', fillSearch);
    cv.addEventListener('pointerdown', pDown); cv.addEventListener('pointermove', pMove); cv.addEventListener('pointerup', pUp); cv.addEventListener('pointercancel', pUp);
    window.addEventListener('resize', size);
    size();
  }

  let tt = 0;
  function toast(m, ms){ toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), ms || 2600); }
  function size(){
    if(!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = ov.clientWidth; H = ov.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function setSub(){
    const s = ov && ov.querySelector('#skySub'); if(!s) return;
    s.textContent = (manual ? '✋ اسحب بإصبعك' : '📱 حرّك جوالك') + ' · ' + me().name;
    ov.querySelector('[data-a="mode"]').classList.toggle('on', manual);
    ov.querySelector('[data-a="cam"]').classList.toggle('on', !!stream);
  }

  function onBtn(e){
    const b = e.target.closest('button'); if(!b || !b.dataset.a) return;
    const a = b.dataset.a;
    if(a === 'x') close();
    else if(a === 'mode'){ setManual(!manual); }
    else if(a === 'cam'){ if(stream){ camWanted = false; stopCam(); } else { camWanted = true; startCam(true); } }
    else if(a === 'l' || a === 'r'){ nudge += a === 'l' ? -2 : 2; ls.set('sky-nudge', nudge); toast('تصحيح البوصلة: ' + (nudge > 0 ? '+' : '') + nudge + '°'); }
    else if(a === 'cal') toast('🧭 حرّك جوالك على شكل رقم 8 في الهواء كم مرة، وابعد عن الحديد والسيارة. وإذا النجوم مزاحة يمين أو يسار، صحّحها بالأسهم ↺ ↻', 6000);
    else if(a === 'zin' || a === 'zout'){
      const f = a === 'zin' ? 0.8 : 1.25;
      if(manual) view.fov = Math.max(15, Math.min(110, view.fov * f));
      else { arFov = Math.max(35, Math.min(90, arFov * (a === 'zin' ? 0.95 : 1.05))); ls.set('sky-fov', arFov); toast('مجال الرؤية: ' + Math.round(arFov) + '° (طابقه مع الكاميرا)'); }
    }
    else if(a === 'find'){ searchEl.classList.add('on'); const i = searchEl.querySelector('input'); i.value = ''; fillSearch(); }
    else if(a === 'sx') searchEl.classList.remove('on');
    else if(a === 'go'){ const o = findObj(b.dataset.id); if(o){ target = o; sel = o; pinned = true; searchEl.classList.remove('on'); showInfo(o); if(manual){ view.az = o.az; view.alt = Math.max(-30, Math.min(85, o.alt)); } else toast('اتبع السهم 👉 لين تلقاه'); } }
  }

  // ---------- الكاميرا ----------
  function startCam(userAsked){
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ if(userAsked) toast('الكاميرا مو متوفرة هنا'); return; }
    navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:'environment' } }, audio:false }).then(s => {
      if(!open){ s.getTracks().forEach(t => t.stop()); return; }
      stream = s; video.srcObject = s; const p = video.play(); if(p && p.catch) p.catch(() => {});
      setSub();
    }).catch(() => { if(userAsked) toast('ما قدرنا نشغّل الكاميرا — اسمح لها من إعدادات الجوال'); setSub(); });
  }
  function stopCam(){ if(stream){ stream.getTracks().forEach(t => t.stop()); stream = null; } if(video) video.srcObject = null; setSub(); }

  // ---------- الحساسات: اتجاه الجوال ← مصفوفة دوران (جهاز ← شرق/شمال/أعلى) ----------
  function rotMat(a, b, g){
    a *= D2R; b *= D2R; g *= D2R;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    return [ca * cg - sa * sb * sg, -cb * sa, ca * sg + cg * sa * sb,
            cg * sa + ca * sb * sg,  ca * cb, sa * sg - ca * cg * sb,
            -cb * sg, sb, cb * cg];
  }
  function circMix(a, b, k){ const d = ((b - a + 540) % 360) - 180; return (a + d * k + 360) % 360; }
  function onOri(e){
    if(e.alpha == null || e.beta == null) return;
    const isAbs = e.type === 'deviceorientationabsolute' || e.absolute === true;
    let a;
    if(typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)){
      // آيفون: alpha مرجعه عشوائي، فنربطه بالبوصلة (alpha الحقيقي = 360 − اتجاه البوصلة)
      const off = ((e.alpha + e.webkitCompassHeading) % 360 + 360) % 360;
      iosOff = iosOff == null ? off : circMix(iosOff, off, 0.04);
      a = e.alpha - iosOff;
    } else if(isAbs){ absSeen = true; a = e.alpha; }
    else { if(absSeen) return; a = e.alpha; }
    const R = rotMat(a + nudge, e.beta, e.gamma || 0);
    Rs = Rs ? Rs.map((v, i) => v * 0.72 + R[i] * 0.28) : R;
    lastOri = Date.now(); sensorOK = true;
  }
  function listen(on){
    const f = on ? 'addEventListener' : 'removeEventListener';
    window[f]('deviceorientationabsolute', onOri, true);
    window[f]('deviceorientation', onOri, true);
  }
  function setManual(m){
    manual = m;
    if(!m && !sensorOK) toast('حرّك جوالك… إذا ما تحرّكت السماء، الحساسات مو متاحة');
    if(m && Rs){ const f = fwd(Rs); view.az = (Math.atan2(f[0], f[1]) * R2D + 360) % 360; view.alt = Math.asin(Math.max(-1, Math.min(1, f[2]))) * R2D; }
    setSub();
  }
  const fwd = R => [-R[2], -R[5], -R[8]]; // اتجاه الكاميرا الخلفية
  function manualMat(){
    const az = view.az * D2R, al = Math.max(-89, Math.min(89, view.alt)) * D2R;
    const f = [Math.cos(al) * Math.sin(az), Math.cos(al) * Math.cos(az), Math.sin(al)];
    let r = [f[1] * 1 - f[2] * 0, f[2] * 0 - f[0] * 1, 0]; // f × أعلى
    const n = Math.hypot(r[0], r[1]) || 1; r = [r[0] / n, r[1] / n, 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return [r[0], u[0], -f[0], r[1], u[1], -f[1], r[2], u[2], -f[2]];
  }

  // ---------- المواقع في السماء ----------
  function enuFromEq(raDeg, dec, lst, sp, cp){
    const H = (lst - raDeg) * D2R, d = dec * D2R, cd = Math.cos(d), sd = Math.sin(d), cH = Math.cos(H);
    return [-cd * Math.sin(H), cp * sd - sp * cd * cH, sp * sd + cp * cd * cH];
  }
  const altAz = v => ({ alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) * R2D, az: (Math.atan2(v[0], v[1]) * R2D + 360) % 360 });
  function calc(){
    const A = window.Astronomy; if(!A) return;
    const p = me(), now = new Date();
    const lst = ((A.SiderealTime(now) * 15 + p.lon) % 360 + 360) % 360;
    const sp = Math.sin(p.lat * D2R), cp = Math.cos(p.lat * D2R);
    if(!stars.length){
      stars = window.SKY_STARS.map(s => ({ t:'star', ra:s[0], dec:s[1], mag:s[2], bv:s[3], ar:s[4] || '', en:s[5] || '', v:null }));
      lines = window.SKY_LINES.map(l => ({ pts:l, v:[] }));
      cons = window.SKY_CONS.map(c => ({ ra:c[0], dec:c[1], ar:c[2], v:null }));
    }
    for(const s of stars){ s.v = enuFromEq(s.ra, s.dec, lst, sp, cp); const h = altAz(s.v); s.alt = h.alt; s.az = h.az; }
    for(const l of lines) l.v = l.pts.map(q => enuFromEq(q[0], q[1], lst, sp, cp));
    for(const c of cons) c.v = enuFromEq(c.ra, c.dec, lst, sp, cp);
    const obs = new A.Observer(p.lat, p.lon, 0);
    bodies = BODIES.map(b => {
      try{
        const eq = A.Equator(b.key, now, obs, true, true);
        const hz = A.Horizon(now, obs, eq.ra, eq.dec, 'normal');
        const al = hz.altitude * D2R, az = hz.azimuth * D2R;
        let mag = null; try{ mag = A.Illumination(b.key, now).mag; }catch(e){}
        return Object.assign({}, b, { t:'body', alt:hz.altitude, az:hz.azimuth, v:[Math.cos(al) * Math.sin(az), Math.cos(al) * Math.cos(az), Math.sin(al)], mag, dist:eq.dist });
      }catch(e){ return null; }
    }).filter(Boolean);
    try{ const ph = A.MoonPhase(now); const m = bodies.find(b => b.key === 'Moon'); if(m) m.phase = ph; }catch(e){}
    lastCalc = Date.now();
    if(sel){ const o = findObj(idOf(sel)); if(o){ sel = o; if(target) target = o; } }
  }
  const idOf = o => o.t === 'body' ? 'b:' + o.key : 's:' + (o.en || o.ar);
  function findObj(id){
    if(!id) return null;
    if(id.startsWith('b:')) return bodies.find(b => 'b:' + b.key === id) || null;
    return stars.find(s => 's:' + (s.en || s.ar) === id) || null;
  }

  // ---------- الرسم ----------
  function proj(v, R, f){
    const dx = R[0] * v[0] + R[3] * v[1] + R[6] * v[2];
    const dy = R[1] * v[0] + R[4] * v[1] + R[7] * v[2];
    const dz = R[2] * v[0] + R[5] * v[1] + R[8] * v[2];
    if(dz >= -0.02) return { x:0, y:0, ok:false, dx, dy, dz };
    return { x: W / 2 + f * dx / -dz, y: H / 2 - f * dy / -dz, ok:true, dx, dy, dz };
  }
  const onScr = (p, m) => p.ok && p.x > -m && p.x < W + m && p.y > -m && p.y < H + m;
  function bvColor(bv){
    if(bv < 0) return '#aac4ff'; if(bv < 0.3) return '#d6e2ff'; if(bv < 0.6) return '#fbfbff';
    if(bv < 0.9) return '#fff1cf'; if(bv < 1.3) return '#ffd9a3'; return '#ffb58a';
  }

  function frame(){
    raf = requestAnimationFrame(frame);
    if(!ctx || !W) return;
    if(libsReady && Date.now() - lastCalc > 3000) calc();
    const R = (manual || !Rs) ? manualMat() : Rs;
    const fov = manual ? view.fov : arFov;
    const f = (H / 2) / Math.tan(fov / 2 * D2R);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if(stream){ ctx.fillStyle = 'rgba(0,4,20,.28)'; ctx.fillRect(0, 0, W, H); }
    else { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#02040c'); g.addColorStop(1, '#0a1433'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if(!libsReady){ ctx.fillStyle = '#fff'; ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('جاري تحميل خريطة السماء…', W / 2, H / 2); return; }

    // الأرض تحت الأفق (تظليل خفيف)
    const hz = [];
    for(let az = 0; az <= 360; az += 4){ const a = az * D2R; hz.push(proj([Math.sin(a), Math.cos(a), 0], R, f)); }
    ctx.strokeStyle = 'rgba(120,220,170,.75)'; ctx.lineWidth = 1.6; ctx.beginPath();
    let pen = false;
    for(const p of hz){ if(p.ok && Math.abs(p.x) < 4 * W && Math.abs(p.y) < 4 * H){ pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); pen = true; } else pen = false; }
    ctx.stroke();
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for(const d of DIRS){
      const a = d[0] * D2R, p = proj([Math.sin(a), Math.cos(a), 0], R, f);
      if(onScr(p, 20)){ ctx.fillStyle = d[0] === 0 ? '#ff8a8a' : 'rgba(170,255,210,.95)'; ctx.fillText(d[1], p.x, p.y + 14); }
    }

    // خطوط المجموعات النجمية
    ctx.strokeStyle = 'rgba(130,175,255,.38)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for(const l of lines){
      let prev = null;
      for(const v of l.v){
        const p = proj(v, R, f);
        if(prev && prev.ok && p.ok && (onScr(prev, 200) || onScr(p, 200))){ ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); }
        prev = p;
      }
    }
    ctx.stroke();
    ctx.font = '12px sans-serif'; ctx.fillStyle = 'rgba(150,190,255,.7)';
    for(const c of cons){ const p = proj(c.v, R, f); if(onScr(p, 0)) ctx.fillText(c.ar, p.x, p.y); }

    // النجوم
    const zoom = 62 / fov;
    const labels = [];
    for(const s of stars){
      const p = proj(s.v, R, f); if(!onScr(p, 10)) continue;
      const r = Math.max(0.7, (3.4 - 0.62 * s.mag) * Math.sqrt(zoom));
      ctx.globalAlpha = s.alt < 0 ? 0.35 : 1;
      ctx.fillStyle = bvColor(s.bv);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.2832); ctx.fill();
      if(s.mag < 1.2 && s.alt > -5){ ctx.globalAlpha = s.alt < 0 ? 0.12 : 0.25; ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, 6.2832); ctx.fill(); }
      if(s.ar && (s.mag < 1.9 || (fov < 45 && s.mag < 3.2) || (fov < 28))) labels.push([s.ar, p.x, p.y + r + 9, s.alt]);
    }
    ctx.globalAlpha = 1; ctx.font = '12px sans-serif';
    for(const L of labels){ ctx.fillStyle = L[3] < 0 ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.9)'; ctx.fillText(L[0], L[1], L[2]); }

    // الشمس والقمر والكواكب
    for(const b of bodies){
      const p = proj(b.v, R, f); if(!onScr(p, 30)) continue;
      ctx.globalAlpha = b.alt < 0 ? 0.45 : 1;
      if(b.key === 'Sun'){
        const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 38); g.addColorStop(0, 'rgba(255,230,120,.9)'); g.addColorStop(1, 'rgba(255,200,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 38, 0, 6.2832); ctx.fill();
      }
      const rr = b.r * Math.sqrt(zoom);
      if(b.key === 'Moon' && typeof b.phase === 'number'){
        // طور القمر (تقريبي): 0 محاق، 90 تربيع أول، 180 بدر، 270 تربيع أخير
        const c = Math.cos(b.phase * D2R), wax = b.phase < 180, dark = '#1c2236';
        ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, 6.2832); ctx.fill();
        ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(p.x, p.y, rr, -Math.PI / 2, Math.PI / 2, !wax); ctx.closePath(); ctx.fill();
        ctx.fillStyle = c > 0 ? dark : b.col; ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(0.1, Math.abs(c) * rr), rr, 0, 0, 6.2832); ctx.fill();
      } else {
        ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, 6.2832); ctx.fill();
      }
      if(b.key === 'Saturn'){ ctx.strokeStyle = b.col; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.ellipse(p.x, p.y, b.r * 2.1 * Math.sqrt(zoom), b.r * 0.7 * Math.sqrt(zoom), -0.35, 0, 6.2832); ctx.stroke(); }
      ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = b.key === 'Sun' ? '#ffe08a' : '#ffe9c2';
      ctx.fillText(b.ar, p.x, p.y + b.r * Math.sqrt(zoom) + 11);
    }
    ctx.globalAlpha = 1;

    // المختار + السهم للهدف
    if(sel){
      const p = proj(sel.v, R, f);
      if(onScr(p, 0)){ ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, 6.2832); ctx.stroke(); }
    }
    if(target){
      const p = proj(target.v, R, f);
      if(!onScr(p, -30)) arrow(p);
      else if(!manual && Math.hypot(p.x - W / 2, p.y - H / 2) < 60){ toast('✅ لقيته: ' + target.ar); target = null; }
    }
    // علامة المنتصف
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; ctx.beginPath();
    ctx.arc(W / 2, H / 2, 22, 0, 6.2832); ctx.moveTo(W / 2 - 30, H / 2); ctx.lineTo(W / 2 - 14, H / 2); ctx.moveTo(W / 2 + 14, H / 2); ctx.lineTo(W / 2 + 30, H / 2); ctx.stroke();

    // اللي في المنتصف يطلع في البطاقة تلقائياً (إذا ما اخترت شي بنفسك)
    if(!pinned){
      const c = nearest(W / 2, H / 2, 40, R, f);
      if(c !== sel){ sel = c; if(c) showInfo(c); else info.innerHTML = '<p>وجّه علامة المنتصف ⊕ على نجم أو كوكب، أو اضغط عليه ✨</p>'; }
    }

    // تنبيه إذا الحساسات وقفت
    if(!manual && sensorOK && Date.now() - lastOri > 3000){ sensorOK = false; toast('الحساسات وقفت — جرّب ✋ واسحب بإصبعك'); }
  }
  function arrow(p){
    let dx = p.dx, dy = -p.dy; if(p.dz >= 0 && Math.hypot(dx, dy) < 1e-3) dy = 1;
    const a = Math.atan2(dy, dx), cx = W / 2, cy = H / 2, rad = Math.min(W, H) * 0.34;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffd54a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(target.ar, cx + Math.cos(a) * (rad - 34), cy + Math.sin(a) * (rad - 34));
  }
  function nearest(x, y, maxPx, R, f){
    let best = null, bd = maxPx;
    for(const b of bodies){ const p = proj(b.v, R, f); if(!p.ok) continue; const d = Math.hypot(p.x - x, p.y - y) - 6; if(d < bd){ bd = d; best = b; } }
    for(const s of stars){ if(!s.ar || s.mag > 3.6) continue; const p = proj(s.v, R, f); if(!p.ok) continue; const d = Math.hypot(p.x - x, p.y - y) + s.mag * 2; if(d < bd){ bd = d; best = s; } }
    return best;
  }

  // ---------- بطاقة المعلومات ----------
  function riseSetBody(b){
    const A = window.Astronomy, p = me();
    try{
      const obs = new A.Observer(p.lat, p.lon, 0), now = new Date();
      const r = A.SearchRiseSet(b.key, obs, +1, now, 1.5), s = A.SearchRiseSet(b.key, obs, -1, now, 1.5);
      const parts = [];
      if(r) parts.push('يطلع ' + fDT.format(r.date));
      if(s) parts.push('يغيب ' + fDT.format(s.date));
      return parts.join(' · ');
    }catch(e){ return ''; }
  }
  function riseSetStar(s){
    const p = me(), phi = p.lat * D2R, d = s.dec * D2R;
    const c = (Math.sin(-0.57 * D2R) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d));
    if(c <= -1) return 'ما يغيب أبدًا من ' + p.name + ' 🌟';
    if(c >= 1) return 'ما يطلع أبدًا من ' + p.name;
    const H0 = Math.acos(c) * R2D, A = window.Astronomy, now = new Date();
    const lst = ((A.SiderealTime(now) * 15 + p.lon) % 360 + 360) % 360;
    const when = ang => new Date(now.getTime() + (((ang - lst) % 360 + 360) % 360) / 15.041 * 3600e3);
    return 'يطلع ' + fDT.format(when(s.ra - H0)) + ' · يغيب ' + fDT.format(when(s.ra + H0));
  }
  function showInfo(o){
    if(!o || !info) return;
    const pos = 'الارتفاع ' + Math.round(o.alt) + '° ' + (o.alt < 0 ? '(تحت الأفق الحين)' : '') + ' · جهة ' + dirName(o.az);
    let h = '', extra = '';
    if(o.t === 'body'){
      const mag = o.mag != null ? ' · السطوع ' + o.mag.toFixed(1) : '';
      if(o.key === 'Moon' && typeof o.phase === 'number'){ try{ const il = window.Astronomy.Illumination('Moon', new Date()); extra = ' · مضيء ' + Math.round(il.phase_fraction * 100) + '%'; }catch(e){} }
      if(o.key === 'Sun') extra = ' · ⚠️ لا تطالع الشمس مباشرة';
      h = `<h3>${o.ar}<span>${o.en} · ${o.kind}</span></h3><p>${pos}${mag}${extra}</p><p>${riseSetBody(o)}</p>`;
    } else {
      h = `<h3>⭐ ${o.ar || o.en}<span>${o.en && o.en !== o.ar ? o.en + ' · ' : ''}نجم · السطوع ${o.mag.toFixed(1)}</span></h3><p>${pos}</p><p>${riseSetStar(o)}</p>`;
    }
    info.innerHTML = num(h) + (pinned ? '<p style="opacity:.6;font-size:.78rem">اضغط مكان فاضي عشان يرجع يعرض اللي في المنتصف</p>' : '');
  }

  // ---------- البحث ----------
  function fillSearch(){
    const q = searchEl.querySelector('input').value.trim().toLowerCase();
    const list = searchEl.querySelector('.sk-list'); list.innerHTML = '';
    const items = bodies.map(b => ({ id:'b:' + b.key, ar:b.ar, en:b.en, alt:b.alt }))
      .concat(stars.filter(s => s.ar && s.mag < 3).map(s => ({ id:'s:' + (s.en || s.ar), ar:s.ar, en:s.en, alt:s.alt })));
    items.filter(i => !q || i.ar.toLowerCase().includes(q) || (i.en || '').toLowerCase().includes(q)).slice(0, 60).forEach(i => {
      const b = document.createElement('button'); b.dataset.a = 'go'; b.dataset.id = i.id;
      b.innerHTML = (i.id[0] === 'b' ? '🪐 ' : '⭐ ') + i.ar + '<i>' + (i.alt >= 0 ? 'فوق الأفق' : 'تحت الأفق') + '</i>';
      list.appendChild(b);
    });
    if(!list.children.length) list.innerHTML = '<p style="opacity:.7">ما لقينا شي بهالاسم</p>';
  }

  // ---------- اللمس ----------
  const ptr = new Map(); let pinch0 = 0, fov0 = 62, moved = false, sx = 0, sy = 0;
  function pDown(e){ cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = false; sx = e.clientX; sy = e.clientY;
    if(ptr.size === 2){ const a = [...ptr.values()]; pinch0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); fov0 = view.fov; } }
  function pMove(e){
    if(!ptr.has(e.pointerId)) return;
    const prev = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if(Math.hypot(e.clientX - sx, e.clientY - sy) > 8) moved = true;
    if(!manual) return;
    if(ptr.size === 2){ const a = [...ptr.values()]; const d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if(pinch0) view.fov = Math.max(15, Math.min(110, fov0 * pinch0 / d)); return; }
    const k = view.fov / H;
    view.az = (view.az - (e.clientX - prev[0]) * k + 360) % 360;
    view.alt = Math.max(-85, Math.min(89, view.alt + (e.clientY - prev[1]) * k));
  }
  function pUp(e){
    ptr.delete(e.pointerId); if(ptr.size < 2) pinch0 = 0;
    if(moved || ptr.size) return;
    const R = (manual || !Rs) ? manualMat() : Rs, f = (H / 2) / Math.tan((manual ? view.fov : arFov) / 2 * D2R);
    const o = nearest(e.clientX, e.clientY, 34, R, f);
    if(o){ sel = o; pinned = true; target = null; showInfo(o); }
    else { pinned = false; }
  }

  // ---------- فتح وإغلاق ----------
  function openSky(){
    // طلب إذن الحساسات في الآيفون لازم يكون مباشرة مع الضغطة
    let perm = Promise.resolve('granted');
    try{ if(typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') perm = DeviceOrientationEvent.requestPermission().catch(() => 'denied'); }catch(e){}
    if(!ov) build();
    ov.style.display = 'block'; open = true; size();
    sensorOK = false; Rs = null; iosOff = null; absSeen = false; manual = false; sel = null; target = null; pinned = false;
    try{ history.pushState({ sky:1 }, ''); }catch(e){}
    perm.then(st => {
      if(st !== 'granted'){ setManual(true); toast('ما انسمح للحساسات — اسحب السماء بإصبعك ✋', 4000); return; }
      listen(true);
      setTimeout(() => { if(open && !sensorOK && !manual){ setManual(true); toast('الحساسات مو متوفرة — اسحب السماء بإصبعك ✋', 4000); } }, 2500);
    });
    if(camWanted) startCam(false);
    setSub();
    loadLibs().then(() => { libsReady = true; calc(); }).catch(() => toast('تعذّر تحميل خريطة السماء'));
    cancelAnimationFrame(raf); frame();
    toast('وجّه جوالك للسماء ✨', 2200);
  }
  function close(){
    open = false; listen(false); stopCam(); cancelAnimationFrame(raf);
    if(ov) ov.style.display = 'none';
  }
  window.addEventListener('popstate', () => { if(open) close(); });
  document.addEventListener('visibilitychange', () => { if(!open) return; if(document.hidden) stopCam(); else if(camWanted) startCam(false); });

  window.manakhOpenSky = openSky;
})();
