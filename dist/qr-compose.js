/* qr-compose.js — shared composition + print-sheet + export engine
   One design spec -> identical pixels across live preview, PNG/JPG/WebP, SVG, Print Sheets, and PDF.
   Set window.QRC_BRAND before loading to brand the export UI (default: KoraQR). */
(function (global) {
  'use strict'

  var BRAND = global.QRC_BRAND || 'KoraQR'
  var BRAND_UPPER = String(BRAND).toUpperCase()
  var BRAND_SLUG = String(BRAND).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'qr'

  var FONT_MAP = {
    'IBM Plex Sans': "'IBM Plex Sans',Inter,system-ui,-apple-system,sans-serif",
    'Newsreader': "'Newsreader',Georgia,'Times New Roman',serif",
    'IBM Plex Mono': "'IBM Plex Mono','Space Mono',ui-monospace,monospace",
    'Space Grotesk': "'Space Grotesk','IBM Plex Sans',system-ui,sans-serif",
    'Playfair Display': "'Playfair Display',Georgia,'Times New Roman',serif",
    'Fraunces': "'Fraunces',Newsreader,Georgia,serif",
    'Oswald': "'Oswald','Arial Narrow',Impact,sans-serif",
    'Caveat': "'Caveat','Comic Sans MS',cursive,sans-serif",
    'Georgia': "Georgia,'Times New Roman',serif",
    'Impact': "Impact,'Arial Black',sans-serif"
  }

  // Per-frame starting points (pad/width are % of QR size; radius is % of card width)
  var FRAME_DEF = {
    none:          { pad: 0,  width: 0,   radius: 0 },
    border:        { pad: 8,  width: 2.2, radius: 0 },
    double:        { pad: 9,  width: 2.0, radius: 2 },
    shadow:        { pad: 8,  width: 0,   radius: 4, shadow: 1 },
    rounded:       { pad: 8,  width: 2.2, radius: 10 },
    corners:       { pad: 9,  width: 2.6, radius: 2 },
    scan:          { pad: 8,  width: 2.2, radius: 4, label: 'SCAN NOW' },
    ribbon:        { pad: 9,  width: 1.8, radius: 6, label: 'SCAN ME', barRadius: 50 },
    ticket:        { pad: 8,  width: 1.8, radius: 3, dash: 1, dashStyle: 'dashed' },
    badge:         { pad: 24, width: 2.4, radius: 50 },
    phone:         { pad: 9,  width: 3.4, radius: 9 },
    polaroid:      { pad: 6,  width: 0,   radius: 2, shadow: 1, polaroid: 1, label: 'SCAN TO OPEN' },
    card:          { pad: 9,  width: 1.4, radius: 6, shadow: 1, label: 'CRAFTED WITH ' + BRAND_UPPER },
    neon:          { pad: 8,  width: 1.6, radius: 6, glow: 1 },
    stamp:         { pad: 10, width: 2.0, radius: 2, dash: 1, dashStyle: 'dotted', label: 'VERIFIED' },
    'pill-top':    { pad: 8,  width: 2.0, radius: 8, label: 'SCAN HERE', labelPos: 'top', barRadius: 50 },
    split:         { pad: 9,  width: 1.6, radius: 5, shadow: 1, label: 'QUICK ACCESS' },
    'minimal-tag': { pad: 9,  width: 2.0, radius: 7, label: 'OPEN LINK' },
    bubble:        { pad: 9,  width: 2.2, radius: 10, label: 'SCAN ME', barRadius: 40 },
    'dashed-pro':  { pad: 9,  width: 2.4, radius: 4, dash: 1, dashStyle: 'dashed', label: 'REDEEM OFFER' }
  }

  function defaultsFor(frame) {
    var b = FRAME_DEF[frame] || FRAME_DEF.none
    return {
      frame: frame || 'none',
      color: '#1C1B19',
      color2: '#BF3B1E',
      frameGradient: false,
      width: b.width || 0,
      radius: b.radius || 0,
      pad: b.pad || 0,
      cardBg: '#FBF9F5',
      cardBg2: '#E7E2D8',
      cardGradient: false,
      cardTransparent: false,
      shadow: !!b.shadow,
      shadowBlur: 7,
      glow: !!b.glow,
      glowColor: '',
      dash: !!b.dash,
      dashStyle: b.dashStyle || (b.dash ? 'dashed' : 'solid'),
      polaroid: !!b.polaroid,
      label: {
        text: b.label || '',
        subtext: '',
        pos: b.labelPos || 'bottom',
        font: 'IBM Plex Sans',
        weight: 700,
        size: 100,
        tracking: 1,
        color: '',
        bg: '',
        barRadius: b.barRadius || 0,
        uppercase: true
      },
      bgImage: '',
      bgOpacity: 1,
      bgBlur: 0
    }
  }

  function norm(d, legacyFrame) {
    d = d || {}
    var out = defaultsFor(d.frame || legacyFrame || 'none')
    Object.keys(d).forEach(function (k) {
      if (k === 'label' || d[k] === undefined || d[k] === null) return
      out[k] = d[k]
    })
    if (d.label) {
      Object.keys(d.label).forEach(function (k) {
        if (d.label[k] !== undefined && d.label[k] !== null) out.label[k] = d.label[k]
      })
    }
    out.width = +out.width || 0
    out.radius = +out.radius || 0
    out.pad = +out.pad || 0
    out.bgOpacity = out.bgOpacity === '' ? 1 : +out.bgOpacity
    out.bgBlur = +out.bgBlur || 0
    out.shadowBlur = out.shadowBlur === undefined ? 7 : +out.shadowBlur
    if (!out.dashStyle) out.dashStyle = out.dash ? 'dashed' : 'solid'
    out.dash = out.dashStyle !== 'solid'
    out.label.size = +out.label.size || 100
    out.label.weight = +out.label.weight || 700
    out.label.tracking = out.label.tracking === undefined ? 1 : +out.label.tracking
    out.label.barRadius = +out.label.barRadius || 0
    return out
  }

  /* ---------- geometry ---------- */
  function layout(N, d) {
    var k = (d.shadow || d.glow || d.polaroid) ? 0.09 : (d.frame === 'bubble' ? 0.06 : 0)
    var padR = d.pad / 100
    var S = Math.max(64, Math.round(N / (1 + 2 * padR + 2 * k)))
    var om = Math.round(S * k), pad = Math.round(S * padR)
    var hasText = !!(d.label.text || d.label.subtext)
    var lh = (hasText && !d.polaroid) ? Math.round(S * (d.label.subtext ? 0.22 : 0.17) * (d.label.size / 100)) : 0
    var pe = d.polaroid ? Math.round(S * (d.label.subtext ? 0.23 : 0.17) * (d.label.size / 100)) : 0
    var te = d.frame === 'minimal-tag' ? Math.round(S * 0.075) : 0
    var cw = S + 2 * pad
    var ch = S + 2 * pad + lh + pe + te
    if (d.frame === 'badge' && !lh) ch = cw
    return {
      S: S, om: om, pad: pad, lh: lh, pe: pe, te: te, cw: cw, ch: ch,
      W: cw + 2 * om, H: ch + 2 * om + (d.frame === 'bubble' ? Math.round(S * 0.06) : 0),
      qx: om + pad, qy: om + pad + te + (d.label.pos === 'top' ? lh : 0)
    }
  }

  function f2(n) { return Math.round(n * 100) / 100 }

  function rr(x, y, w, h, r) {
    x = f2(x); y = f2(y); w = f2(w); h = f2(h)
    r = f2(Math.max(0, Math.min(r, w / 2, h / 2)))
    if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'z'
    return 'M' + (x + r) + ' ' + y + 'h' + f2(w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + f2(h - 2 * r) +
      'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + r + 'h' + f2(-(w - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + (-r) +
      'v' + f2(-(h - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + (-r) + 'z'
  }

  function ticketD(x, y, w, h, r, n) {
    r = Math.min(r, w / 4); var s = f2(h / 2 - n - r)
    return 'M' + f2(x + r) + ' ' + f2(y) + 'h' + f2(w - 2 * r) + 'a' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(r) + ' ' + f2(r) + 'v' + s +
      'a' + f2(n) + ' ' + f2(n) + ' 0 0 0 0 ' + f2(2 * n) + 'v' + s + 'a' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(-r) + ' ' + f2(r) +
      'h' + f2(-(w - 2 * r)) + 'a' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(-r) + ' ' + f2(-r) + 'v' + (-s) +
      'a' + f2(n) + ' ' + f2(n) + ' 0 0 0 0 ' + f2(-2 * n) + 'v' + (-s) + 'a' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' + f2(r) + ' ' + f2(-r) + 'z'
  }

  function cornersD(x, y, w, h, len) {
    len = f2(Math.min(len, w * 0.28, h * 0.28))
    return [
      'M' + f2(x) + ' ' + f2(y + len) + 'V' + f2(y) + 'H' + f2(x + len),
      'M' + f2(x + w - len) + ' ' + f2(y) + 'H' + f2(x + w) + 'V' + f2(y + len),
      'M' + f2(x + w) + ' ' + f2(y + h - len) + 'V' + f2(y + h) + 'H' + f2(x + w - len),
      'M' + f2(x + len) + ' ' + f2(y + h) + 'H' + f2(x) + 'V' + f2(y + h - len)
    ].join(' ')
  }

  /* ---------- drawing ops (shared by canvas + SVG renderers) ---------- */
  function buildOps(N, d) {
    var L = layout(N, d), ops = [], S = L.S
    var sw = f2(S * d.width / 100), rad = f2(L.cw * d.radius / 100)
    function shape(inset) {
      var x = L.om + inset, y = L.om + inset, w = L.cw - 2 * inset, h = L.ch - 2 * inset, r = Math.max(0, rad - inset)
      return d.frame === 'ticket' ? ticketD(x, y, w, h, r, S * 0.05) : rr(x, y, w, h, r)
    }

    var cardD = shape(0)
    var shadow = (d.shadow || d.polaroid) ? { blur: f2(S * ((d.shadowBlur || 7) / 100)), dy: f2(S * 0.025), color: 'rgba(28,27,25,.28)' } : null
    var cardFill = d.cardTransparent
      ? 'rgba(255,255,255,0.001)'
      : (d.cardGradient ? { g: [d.cardBg, d.cardBg2 || d.cardBg], x0: L.om, y0: L.om, x1: L.om + L.cw, y1: L.om + L.ch } : d.cardBg)

    if (!d.cardTransparent || shadow) {
      ops.push({ t: 'path', d: cardD, fill: cardFill, shadow: shadow })
    }
    if (d.bgImage) {
      ops.push({ t: 'img', href: d.bgImage, x: L.om, y: L.om, w: L.cw, h: L.ch, opacity: d.bgOpacity, blur: d.bgBlur, clipD: cardD })
    }

    var strokeStyle = d.frameGradient
      ? { g: [d.color, d.color2 || d.color], x0: L.om, y0: L.om, x1: L.om + L.cw, y1: L.om + L.ch }
      : d.color
    var dashArr = d.dashStyle === 'dotted' ? [f2(sw * 0.9), f2(sw * 1.4)] : (d.dashStyle === 'dashed' || d.dash) ? [f2(sw * 2.4), f2(sw * 1.6)] : null
    var glowShadow = d.glow ? { blur: f2(S * 0.06), dy: 0, color: d.glowColor || d.color } : null

    if (sw > 0) {
      if (d.frame === 'corners') {
        ops.push({ t: 'path', d: cornersD(L.om + sw / 2, L.om + sw / 2, L.cw - sw, L.ch - sw, S * 0.16), stroke: strokeStyle, sw: sw, cap: 'round', shadow: glowShadow })
      } else if (d.frame === 'double' || d.frame === 'stamp') {
        ops.push({ t: 'path', d: shape(sw / 2), stroke: strokeStyle, sw: sw, dash: dashArr, cap: d.frame === 'stamp' ? 'round' : undefined, shadow: glowShadow })
        ops.push({ t: 'path', d: shape(sw * 2.1), stroke: strokeStyle, sw: f2(Math.max(1, sw * 0.5)), dash: d.frame === 'stamp' ? null : dashArr })
      } else {
        ops.push({ t: 'path', d: shape(sw / 2), stroke: strokeStyle, sw: sw, dash: dashArr, shadow: glowShadow })
      }
    }

    if (d.frame === 'bubble') {
      var bxC = L.om + L.cw / 2, byB = L.om + L.ch - sw * 0.5, tw = f2(S * 0.055), th = f2(S * 0.068)
      ops.push({ t: 'path', d: 'M' + f2(bxC - tw) + ' ' + f2(byB - 2) + 'L' + f2(bxC) + ' ' + f2(byB + th) + 'L' + f2(bxC + tw) + ' ' + f2(byB - 2) + 'Z', fill: cardFill })
      if (sw > 0) ops.push({ t: 'path', d: 'M' + f2(bxC - tw) + ' ' + f2(byB) + 'L' + f2(bxC) + ' ' + f2(byB + th) + 'L' + f2(bxC + tw) + ' ' + f2(byB), stroke: strokeStyle, sw: sw, cap: 'round' })
    }

    if (d.frame === 'minimal-tag') {
      var hr = f2(Math.max(3, (L.te || S * 0.07) * 0.28)), hx = f2(L.om + L.cw / 2), hy = f2(L.om + sw + (L.te || S * 0.07) * 0.55)
      ops.push({ t: 'path', d: 'M' + f2(hx - hr) + ' ' + hy + 'a' + hr + ' ' + hr + ' 0 1 0 ' + f2(hr * 2) + ' 0a' + hr + ' ' + hr + ' 0 1 0 ' + f2(-hr * 2) + ' 0z', fill: 'rgba(28,27,25,0.08)', stroke: strokeStyle, sw: f2(Math.max(1.5, sw * 0.65)) })
    }

    if (d.frame === 'split') {
      ops.push({ t: 'path', d: rr(L.om + sw * 0.9, L.om + L.pad * 0.45, Math.max(3, S * 0.022), L.ch - L.pad * 0.9, 99), fill: strokeStyle })
    }

    if (d.frame === 'phone') {
      ops.push({ t: 'path', d: rr(L.om + L.cw / 2 - S * 0.09, L.om + sw + L.pad * 0.3, S * 0.18, Math.max(2, sw * 0.7), 99), fill: d.color })
      ops.push({ t: 'path', d: rr(L.om + L.cw / 2 - S * 0.02, L.om + L.ch - sw - L.pad * 0.55, S * 0.04, S * 0.04, 99), fill: d.color })
    }

    if (d.frame === 'card') {
      ops.push({ t: 'path', d: rr(L.om + L.pad * 0.6, L.om + sw + L.pad * 0.25, L.cw - L.pad * 1.2, Math.max(2, S * 0.012), 4), fill: d.color })
    }

    var lb = d.label
    var rawText = (lb.text || '').trim()
    var rawSub = (lb.subtext || '').trim()
    var mainStr = lb.uppercase ? rawText.toUpperCase() : rawText
    var subStr = rawSub
    var fontStack = FONT_MAP[lb.font] || FONT_MAP['IBM Plex Sans']

    if (mainStr || subStr) {
      var bar = d.frame === 'scan' || d.frame === 'ribbon' || d.frame === 'pill-top' || d.frame === 'dashed-pro' || !!lb.bg
      var pillBar = d.frame === 'ribbon' || d.frame === 'pill-top'
      var barFill = lb.bg || (d.frameGradient ? strokeStyle : d.color)
      var txtCol = lb.color || (bar ? '#FBF9F5' : d.color)
      var size = f2(S * 0.145 * (lb.size / 100) * 0.44)
      var subSize = f2(size * 0.68)
      var ls = f2((lb.tracking || 0) * (S / 320))

      if (d.polaroid) {
        var pyCenter = L.om + L.ch - L.pe / 2 - L.pad * 0.15
        if (mainStr) {
          ops.push({ t: 'text', s: mainStr, x: L.om + L.cw / 2, y: subStr ? pyCenter - subSize * 0.7 : pyCenter, size: f2(size * 1.05), weight: lb.weight || 700, font: fontStack, color: lb.color || d.color, ls: ls })
        }
        if (subStr) {
          ops.push({ t: 'text', s: subStr, x: L.om + L.cw / 2, y: mainStr ? pyCenter + size * 0.72 : pyCenter, size: subSize, weight: 500, font: FONT_MAP['IBM Plex Mono'], color: lb.color || d.color, ls: 0.4 })
        }
      } else {
        var ly = lb.pos === 'top' ? L.om + sw / 2 + (L.te || 0) : L.om + L.ch - L.lh - sw / 2
        if (bar) {
          var bx = pillBar ? L.om + L.pad * 0.9 : L.om + sw / 2
          var bw = pillBar ? L.cw - L.pad * 1.8 : L.cw - sw
          var by = pillBar ? ly + L.lh * 0.1 : ly
          var bh = pillBar ? L.lh * 0.8 : L.lh
          var br = f2(bh * (lb.barRadius || 0) / 100)
          ops.push({ t: 'path', d: rr(bx, by, bw, bh, br), fill: barFill, clipD: pillBar ? null : cardD })
        }
        var centerY = ly + L.lh / 2
        if (mainStr) {
          ops.push({ t: 'text', s: mainStr, x: L.om + L.cw / 2, y: subStr ? centerY - subSize * 0.65 : centerY, size: size, weight: lb.weight || 700, font: fontStack, color: txtCol, ls: ls })
        }
        if (subStr) {
          ops.push({ t: 'text', s: subStr, x: L.om + L.cw / 2, y: mainStr ? centerY + size * 0.68 : centerY, size: subSize, weight: 500, font: FONT_MAP['IBM Plex Mono'], color: txtCol, ls: 0.3 })
        }
      }
    }

    ops.push({ t: 'qr', x: L.qx, y: L.qy, s: S })
    return { L: L, ops: ops }
  }

  /* ---------- renderers ---------- */
  function loadImg(src) {
    return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i) }; i.onerror = rej; i.src = src })
  }
  function blobToImg(b) { var u = URL.createObjectURL(b); return loadImg(u).then(function (i) { setTimeout(function () { URL.revokeObjectURL(u) }, 4000); return i }) }

  function resolveStyle(ctx, style) {
    if (!style || typeof style === 'string') return style
    if (style.g) {
      var grad = ctx.createLinearGradient(style.x0, style.y0, style.x1, style.y1)
      grad.addColorStop(0, style.g[0])
      grad.addColorStop(1, style.g[1])
      return grad
    }
    return '#1C1B19'
  }

  function paint(ctx, ops, qrImg, bgImg) {
    ops.forEach(function (o) {
      ctx.save()
      if (o.t === 'path') {
        if (o.clipD) ctx.clip(new Path2D(o.clipD))
        if (o.shadow) { ctx.shadowColor = o.shadow.color; ctx.shadowBlur = o.shadow.blur; ctx.shadowOffsetY = o.shadow.dy }
        var p = new Path2D(o.d)
        if (o.fill) { ctx.fillStyle = resolveStyle(ctx, o.fill); ctx.fill(p) }
        if (o.stroke) {
          ctx.strokeStyle = resolveStyle(ctx, o.stroke)
          ctx.lineWidth = o.sw
          if (o.cap) ctx.lineCap = o.cap
          ctx.setLineDash(o.dash || [])
          ctx.stroke(p)
        }
      } else if (o.t === 'img' && bgImg) {
        ctx.clip(new Path2D(o.clipD))
        ctx.globalAlpha = o.opacity
        if (o.blur && 'filter' in ctx) ctx.filter = 'blur(' + o.blur + 'px)'
        var sc = Math.max(o.w / bgImg.width, o.h / bgImg.height), dw = bgImg.width * sc, dh = bgImg.height * sc
        ctx.drawImage(bgImg, o.x + (o.w - dw) / 2, o.y + (o.h - dh) / 2, dw, dh)
      } else if (o.t === 'text') {
        ctx.fillStyle = o.color
        ctx.font = o.weight + ' ' + o.size + 'px ' + (o.font || FONT_MAP['IBM Plex Sans'])
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        if ('letterSpacing' in ctx) ctx.letterSpacing = (o.ls || 0) + 'px'
        ctx.fillText(o.s, o.x, o.y)
      } else if (o.t === 'qr' && qrImg) {
        ctx.drawImage(qrImg, o.x, o.y, o.s, o.s)
      }
      ctx.restore()
    })
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') }

  function toSvg(built, qrSvg, tiny) {
    var L = built.L, defs = '', body = '', n = 0
    function svgColor(val) {
      if (!val) return 'none'
      if (typeof val === 'string') return val
      if (val.g) {
        if (tiny) return val.g[0]
        var gid = 'gr' + (++n)
        defs += '<linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="' + val.x0 + '" y1="' + val.y0 + '" x2="' + val.x1 + '" y2="' + val.y1 + '">' +
          '<stop offset="0%" stop-color="' + val.g[0] + '"/><stop offset="100%" stop-color="' + val.g[1] + '"/></linearGradient>'
        return 'url(#' + gid + ')'
      }
      return '#1C1B19'
    }
    built.ops.forEach(function (o) {
      if (o.t === 'path') {
        var attrs = ' d="' + o.d + '"' + (o.fill ? ' fill="' + svgColor(o.fill) + '"' : ' fill="none"')
        if (o.stroke) {
          attrs += ' stroke="' + svgColor(o.stroke) + '" stroke-width="' + o.sw + '"' +
            (o.cap ? ' stroke-linecap="' + o.cap + '"' : '') +
            (o.dash ? ' stroke-dasharray="' + o.dash.join(' ') + '"' : '')
        }
        if (o.shadow && !tiny) {
          var id = 'sh' + (++n)
          defs += '<filter id="' + id + '" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="' + o.shadow.dy + '" stdDeviation="' + f2(o.shadow.blur / 2) + '" flood-color="' + o.shadow.color + '"/></filter>'
          attrs += ' filter="url(#' + id + ')"'
        }
        if (o.clipD && !tiny) {
          var cid = 'cp' + (++n)
          defs += '<clipPath id="' + cid + '"><path d="' + o.clipD + '"/></clipPath>'
          body += '<g clip-path="url(#' + cid + ')"><path' + attrs + '/></g>'
        } else body += '<path' + attrs + '/>'
      } else if (o.t === 'img') {
        if (tiny) {
          body += '<image xlink:href="' + o.href + '" x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '" opacity="' + o.opacity + '"/>'
        } else {
          var c2 = 'cp' + (++n)
          defs += '<clipPath id="' + c2 + '"><path d="' + o.clipD + '"/></clipPath>'
          body += '<g clip-path="url(#' + c2 + ')"><image href="' + o.href + '" x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '" opacity="' + o.opacity + '" preserveAspectRatio="xMidYMid slice"/></g>'
        }
      } else if (o.t === 'text') {
        body += '<text x="' + o.x + '" y="' + o.y + '" font-family="' + esc(tiny ? 'Helvetica, Arial, sans-serif' : (o.font || FONT_MAP['IBM Plex Sans'])) + '" font-size="' + o.size + '" font-weight="' + o.weight + '" fill="' + o.color + '" text-anchor="middle" dominant-baseline="central" letter-spacing="' + (o.ls || 0) + '">' + esc(o.s) + '</text>'
      } else if (o.t === 'qr') {
        var cleanQr = qrSvg.replace(/<\?xml[^>]*\?>/, '')
        if (tiny) {
          cleanQr = cleanQr.replace(/<\/?defs[^>]*>/g, '').replace(/<clipPath[\s\S]*?<\/clipPath>/g, '')
        }
        body += '<g transform="translate(' + o.x + ' ' + o.y + ')">' + cleanQr + '</g>'
      }
    })
    var header = tiny
      ? '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.2" baseProfile="tiny" width="' + L.W + '" height="' + L.H + '" viewBox="0 0 ' + L.W + ' ' + L.H + '">' // DevSkim: ignore DS137138
      : '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + L.W + '" height="' + L.H + '" viewBox="0 0 ' + L.W + ' ' + L.H + '">' // DevSkim: ignore DS137138
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + header +
      (defs ? '<defs>' + defs + '</defs>' : '') + body + '</svg>'
  }

  /* ---------- custom vector QR engine ---------- */
  var NATIVE_DOTS = { square: 1, dots: 1, rounded: 1, 'extra-rounded': 1, classy: 1, 'classy-rounded': 1 }
  var NATIVE_CSQ = { square: 1, 'extra-rounded': 1, dot: 1 }
  var NATIVE_CDT = { square: 1, dot: 1 }

  function needsCustomQr(base) {
    if (!base) return false
    var dt = (base.dotsOptions && base.dotsOptions.type) || 'square'
    var csq = (base.cornersSquareOptions && base.cornersSquareOptions.type) || 'square'
    var cdt = (base.cornersDotOptions && base.cornersDotOptions.type) || 'square'
    var bgShape = base.image && base.imageOptions && base.imageOptions.bgShape
    return !NATIVE_DOTS[dt] || !NATIVE_CSQ[csq] || !NATIVE_CDT[cdt] || !!(bgShape && bgShape !== 'none')
  }

  function f3(n) { return Math.round(n * 1000) / 1000 }
  function polyD(pts) {
    var out = 'M' + f3(pts[0][0]) + ' ' + f3(pts[0][1])
    for (var i = 1; i < pts.length; i++) out += 'L' + f3(pts[i][0]) + ' ' + f3(pts[i][1])
    return out + 'Z'
  }
  function circleD(cx, cy, r) {
    r = f3(Math.max(0.01, r))
    return 'M' + f3(cx - r) + ' ' + f3(cy) + 'a' + r + ' ' + r + ' 0 1 0 ' + f3(r * 2) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + f3(-r * 2) + ' 0z'
  }
  function rectCornerD(x, y, w, h, tl, tr, br, bl) {
    var m = Math.min(w / 2, h / 2)
    tl = f3(Math.max(0, Math.min(tl || 0, m))); tr = f3(Math.max(0, Math.min(tr || 0, m)))
    br = f3(Math.max(0, Math.min(br || 0, m))); bl = f3(Math.max(0, Math.min(bl || 0, m)))
    var d = 'M' + f3(x + tl) + ' ' + f3(y) + 'H' + f3(x + w - tr)
    if (tr) d += 'A' + tr + ' ' + tr + ' 0 0 1 ' + f3(x + w) + ' ' + f3(y + tr)
    d += 'V' + f3(y + h - br)
    if (br) d += 'A' + br + ' ' + br + ' 0 0 1 ' + f3(x + w - br) + ' ' + f3(y + h)
    d += 'H' + f3(x + bl)
    if (bl) d += 'A' + bl + ' ' + bl + ' 0 0 1 ' + f3(x) + ' ' + f3(y + h - bl)
    d += 'V' + f3(y + tl)
    if (tl) d += 'A' + tl + ' ' + tl + ' 0 0 1 ' + f3(x + tl) + ' ' + f3(y)
    return d + 'Z'
  }
  function chamferD(x, y, w, h, tl, tr, br, bl) {
    var m = Math.min(w / 2, h / 2)
    tl = Math.max(0, Math.min(tl || 0, m)); tr = Math.max(0, Math.min(tr || 0, m))
    br = Math.max(0, Math.min(br || 0, m)); bl = Math.max(0, Math.min(bl || 0, m))
    var pts = []
    if (tl) { pts.push([x + tl, y]) } else { pts.push([x, y]) }
    if (tr) { pts.push([x + w - tr, y]); pts.push([x + w, y + tr]) } else { pts.push([x + w, y]) }
    if (br) { pts.push([x + w, y + h - br]); pts.push([x + w - br, y + h]) } else { pts.push([x + w, y + h]) }
    if (bl) { pts.push([x + bl, y + h]); pts.push([x, y + h - bl]) } else { pts.push([x, y + h]) }
    if (tl) pts.push([x, y + tl])
    return polyD(pts)
  }
  function superellipseD(cx, cy, rx, ry, n, steps) {
    var pts = [], exp = 2 / n
    for (var i = 0; i < steps; i++) {
      var a = (i / steps) * Math.PI * 2
      var ca = Math.cos(a), sa = Math.sin(a)
      pts.push([cx + (ca < 0 ? -1 : 1) * rx * Math.pow(Math.abs(ca), exp), cy + (sa < 0 ? -1 : 1) * ry * Math.pow(Math.abs(sa), exp)])
    }
    return polyD(pts)
  }
  function hexPts(cx, cy, rx, ry, rotDeg) {
    var pts = [], r0 = (rotDeg || 0) * Math.PI / 180
    for (var i = 0; i < 6; i++) {
      var a = r0 + (i * Math.PI) / 3
      pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)])
    }
    return pts
  }
  function heartD(x, y, s) {
    var cx = x + s * 0.5
    return 'M' + f3(cx) + ' ' + f3(y + s * 0.90) +
      'C' + f3(x + s * 0.08) + ' ' + f3(y + s * 0.63) + ' ' + f3(x + s * 0.03) + ' ' + f3(y + s * 0.34) + ' ' + f3(x + s * 0.24) + ' ' + f3(y + s * 0.19) +
      'C' + f3(x + s * 0.38) + ' ' + f3(y + s * 0.09) + ' ' + f3(cx - s * 0.04) + ' ' + f3(y + s * 0.22) + ' ' + f3(cx) + ' ' + f3(y + s * 0.31) +
      'C' + f3(cx + s * 0.04) + ' ' + f3(y + s * 0.22) + ' ' + f3(x + s * 0.62) + ' ' + f3(y + s * 0.09) + ' ' + f3(x + s * 0.76) + ' ' + f3(y + s * 0.19) +
      'C' + f3(x + s * 0.97) + ' ' + f3(y + s * 0.34) + ' ' + f3(x + s * 0.92) + ' ' + f3(y + s * 0.63) + ' ' + f3(cx) + ' ' + f3(y + s * 0.90) + 'Z'
  }
  function shieldD(x, y, w, h) {
    var cx = x + w * 0.5, r = w * 0.12
    return 'M' + f3(x + r) + ' ' + f3(y) + 'H' + f3(x + w - r) +
      'Q' + f3(x + w) + ' ' + f3(y) + ' ' + f3(x + w) + ' ' + f3(y + r) +
      'V' + f3(y + h * 0.48) +
      'C' + f3(x + w) + ' ' + f3(y + h * 0.77) + ' ' + f3(cx + w * 0.16) + ' ' + f3(y + h * 0.93) + ' ' + f3(cx) + ' ' + f3(y + h) +
      'C' + f3(cx - w * 0.16) + ' ' + f3(y + h * 0.93) + ' ' + f3(x) + ' ' + f3(y + h * 0.77) + ' ' + f3(x) + ' ' + f3(y + h * 0.48) +
      'V' + f3(y + r) + 'Q' + f3(x) + ' ' + f3(y) + ' ' + f3(x + r) + ' ' + f3(y) + 'Z'
  }

  var ALIGN_POS = [
    [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46],
    [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70],
    [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]
  ]

  function alignmentCenters(N) {
    var v = Math.round((N - 17) / 4)
    if (v < 2) return []
    var pos = ALIGN_POS[v - 1]
    if (!pos) {
      var n = Math.floor(v / 7) + 2, step = Math.ceil((N - 13) / (n - 1) / 2) * 2
      pos = [6]; for (var p = N - 7; pos.length < n; p -= step) pos.splice(1, 0, p)
    }
    var out = []
    for (var i = 0; i < pos.length; i++) {
      for (var j = 0; j < pos.length; j++) {
        var r = pos[i], col = pos[j]
        if ((r <= 8 && col <= 8) || (r <= 8 && col >= N - 9) || (r >= N - 9 && col <= 8)) continue
        out.push([r, col])
      }
    }
    return out
  }

  function buildDotPaths(qr, N, m, c, type, clearBox) {
    var aligns = alignmentCenters(N)
    function inFinder(r, col) {
      return (r < 7 && col < 7) || (r < 7 && col >= N - 7) || (r >= N - 7 && col < 7)
    }
    function inAlign(r, col) {
      for (var i = 0; i < aligns.length; i++) {
        if (Math.abs(r - aligns[i][0]) <= 2 && Math.abs(col - aligns[i][1]) <= 2) return true
      }
      return false
    }
    function inClear(r, col) {
      if (!clearBox) return false
      var x = m + col * c, y = m + r * c
      return x + c > clearBox.x0 && x < clearBox.x1 && y + c > clearBox.y0 && y < clearBox.y1
    }
    function isD(r, col) {
      if (r < 0 || col < 0 || r >= N || col >= N) return false
      if (inFinder(r, col) || inClear(r, col)) return false
      return qr.isDark(r, col)
    }
    var parts = [], bleed = c * 0.03
    for (var r = 0; r < N; r++) {
      for (var col = 0; col < N; col++) {
        if (!isD(r, col)) continue
        var x = m + col * c, y = m + r * c, cx = x + c * 0.5, cy = y + c * 0.5
        var tN = isD(r - 1, col), bN = isD(r + 1, col), lN = isD(r, col - 1), rN = isD(r, col + 1)
        if (inAlign(r, col)) {
          parts.push('M' + f3(x) + ' ' + f3(y) + 'h' + f3(c + (rN ? bleed : 0)) + 'v' + f3(c + (bN ? bleed : 0)) + 'h' + f3(-(c + (rN ? bleed : 0))) + 'z')
        } else if (type === 'v-bars') {
          if (tN && !inAlign(r - 1, col)) continue
          var rEnd = r; while (isD(rEnd + 1, col) && !inAlign(rEnd + 1, col)) rEnd++
          var bw = c * 0.86, bx = x + (c - bw) * 0.5, bh = (rEnd - r + 1) * c - c * 0.08
          parts.push(rr(bx, y + c * 0.04, bw, bh, bw * 0.5))
        } else if (type === 'h-bars') {
          if (lN && !inAlign(r, col - 1)) continue
          var cEnd = col; while (isD(r, cEnd + 1) && !inAlign(r, cEnd + 1)) cEnd++
          var hh = c * 0.86, hy = y + (c - hh) * 0.5, hw = (cEnd - col + 1) * c - c * 0.08
          parts.push(rr(x + c * 0.04, hy, hw, hh, hh * 0.5))
        } else if (type === 'dots') {
          parts.push(circleD(cx, cy, c * 0.48))
        } else if (type === 'rounded') {
          parts.push(rr(x + c * 0.04, y + c * 0.04, c * 0.92, c * 0.92, c * 0.26))
        } else if (type === 'extra-rounded') {
          parts.push(rectCornerD(x, y, c + (rN ? bleed : 0), c + (bN ? bleed : 0), (!tN && !lN) ? c * 0.48 : 0, (!tN && !rN) ? c * 0.48 : 0, (!bN && !rN) ? c * 0.48 : 0, (!bN && !lN) ? c * 0.48 : 0))
        } else if (type === 'classy') {
          parts.push(chamferD(x, y, c + (rN ? bleed : 0), c + (bN ? bleed : 0), (!tN && !lN) ? c * 0.36 : 0, 0, (!bN && !rN) ? c * 0.36 : 0, 0))
        } else if (type === 'classy-rounded') {
          parts.push(rectCornerD(x, y, c + (rN ? bleed : 0), c + (bN ? bleed : 0), (!tN && !lN) ? c * 0.48 : 0, 0, (!bN && !rN) ? c * 0.48 : 0, 0))
        } else if (type === 'diamond') {
          var dr = c * 0.50
          parts.push(polyD([[cx, cy - dr], [cx + dr, cy], [cx, cy + dr], [cx - dr, cy]]))
        } else if (type === 'star') {
          var sr = c * 0.50, sw2 = c * 0.22
          parts.push(polyD([
            [cx, cy - sr], [cx + sw2, cy - sw2], [cx + sr, cy], [cx + sw2, cy + sw2],
            [cx, cy + sr], [cx - sw2, cy + sw2], [cx - sr, cy], [cx - sw2, cy - sw2]
          ]))
        } else if (type === 'cross') {
          var a = c * 0.24, e = c * 0.48
          parts.push(polyD([
            [cx - a, cy - e], [cx + a, cy - e], [cx + a, cy - a], [cx + e, cy - a],
            [cx + e, cy + a], [cx + a, cy + a], [cx + a, cy + e], [cx - a, cy + e],
            [cx - a, cy + a], [cx - e, cy + a], [cx - e, cy - a], [cx - a, cy - a]
          ]))
        } else if (type === 'hexagon') {
          parts.push(polyD(hexPts(cx, cy, c * 0.50, c * 0.50, 30)))
        } else if (type === 'slash') {
          parts.push(polyD([[x + c * 0.20, y + c * 0.04], [x + c * 0.96, y + c * 0.04], [x + c * 0.80, y + c * 0.96], [x + c * 0.04, y + c * 0.96]]))
        } else if (type === 'heart') {
          parts.push(heartD(x + c * 0.02, y + c * 0.02, c * 0.96))
        } else {
          parts.push('M' + f3(x) + ' ' + f3(y) + 'h' + f3(c + (rN ? bleed : 0)) + 'v' + f3(c + (bN ? bleed : 0)) + 'h' + f3(-(c + (rN ? bleed : 0))) + 'z')
        }
      }
    }
    return parts.join('')
  }

  function buildCsqPath(ox, oy, c, type) {
    var w = 7 * c, cx = ox + 3.5 * c, cy = oy + 3.5 * c, inX = ox + c, inY = oy + c, inW = 5 * c
    if (type === 'rounded') return rr(ox, oy, w, w, c * 1.1) + ' ' + rr(inX, inY, inW, inW, c * 0.45)
    if (type === 'extra-rounded') return rr(ox, oy, w, w, c * 2.15) + ' ' + rr(inX, inY, inW, inW, c * 1.25)
    if (type === 'dot') return circleD(cx, cy, 3.5 * c) + ' ' + circleD(cx, cy, 2.5 * c)
    if (type === 'squircle') return superellipseD(cx, cy, 3.5 * c, 3.5 * c, 3.4, 36) + ' ' + superellipseD(cx, cy, 2.5 * c, 2.5 * c, 3.4, 36)
    if (type === 'classy') return chamferD(ox, oy, w, w, c * 1.35, 0, c * 1.35, 0) + ' ' + chamferD(inX, inY, inW, inW, c * 0.75, 0, c * 0.75, 0)
    if (type === 'classy-rounded') return rectCornerD(ox, oy, w, w, c * 2.15, c * 0.3, c * 2.15, c * 0.3) + ' ' + rectCornerD(inX, inY, inW, inW, c * 1.25, c * 0.15, c * 1.25, c * 0.15)
    if (type === 'bevel') return chamferD(ox, oy, w, w, c * 1.35, c * 1.35, c * 1.35, c * 1.35) + ' ' + chamferD(inX, inY, inW, inW, c * 0.75, c * 0.75, c * 0.75, c * 0.75)
    if (type === 'hexagon') {
      var oHex = polyD([[cx - 3.60 * c, cy], [cx - 2.65 * c, cy - 3.55 * c], [cx + 2.65 * c, cy - 3.55 * c], [cx + 3.60 * c, cy], [cx + 2.65 * c, cy + 3.55 * c], [cx - 2.65 * c, cy + 3.55 * c]])
      var iHex = polyD([[cx - 2.62 * c, cy], [cx - 1.98 * c, cy - 2.55 * c], [cx + 1.98 * c, cy - 2.55 * c], [cx + 2.62 * c, cy], [cx + 1.98 * c, cy + 2.55 * c], [cx - 1.98 * c, cy + 2.55 * c]])
      return oHex + ' ' + iHex
    }
    if (type === 'shield') {
      var oS = 'M' + f3(ox + 0.5 * c) + ' ' + f3(oy) + 'H' + f3(ox + w - 0.5 * c) + 'Q' + f3(ox + w) + ' ' + f3(oy) + ' ' + f3(ox + w) + ' ' + f3(oy + 0.5 * c) +
        'V' + f3(oy + 5.1 * c) + 'Q' + f3(ox + w) + ' ' + f3(oy + 6.45 * c) + ' ' + f3(cx) + ' ' + f3(oy + 7.15 * c) +
        'Q' + f3(ox) + ' ' + f3(oy + 6.45 * c) + ' ' + f3(ox) + ' ' + f3(oy + 5.1 * c) + 'V' + f3(oy + 0.5 * c) + 'Q' + f3(ox) + ' ' + f3(oy) + ' ' + f3(ox + 0.5 * c) + ' ' + f3(oy) + 'Z'
      var iS = 'M' + f3(inX + 0.25 * c) + ' ' + f3(inY) + 'H' + f3(inX + inW - 0.25 * c) + 'Q' + f3(inX + inW) + ' ' + f3(inY) + ' ' + f3(inX + inW) + ' ' + f3(inY + 0.25 * c) +
        'V' + f3(oy + 4.9 * c) + 'Q' + f3(inX + inW) + ' ' + f3(oy + 5.85 * c) + ' ' + f3(cx) + ' ' + f3(oy + 6.12 * c) +
        'Q' + f3(inX) + ' ' + f3(oy + 5.85 * c) + ' ' + f3(inX) + ' ' + f3(oy + 4.9 * c) + 'V' + f3(inY + 0.25 * c) + 'Q' + f3(inX) + ' ' + f3(inY) + ' ' + f3(inX + 0.25 * c) + ' ' + f3(inY) + 'Z'
      return oS + ' ' + iS
    }
    if (type === 'clover') {
      var oPts = [], iPts = []
      for (var i = 0; i < 48; i++) {
        var a = (i / 48) * Math.PI * 2, pinch = (1 - Math.cos(4 * a))
        var ro = 3.44 * c + 0.36 * c * pinch, ri = 2.44 * c + 0.36 * c * pinch
        oPts.push([cx + ro * Math.cos(a), cy + ro * Math.sin(a)])
        iPts.push([cx + ri * Math.cos(a), cy + ri * Math.sin(a)])
      }
      return polyD(oPts) + ' ' + polyD(iPts)
    }
    if (type === 'reticle') {
      var brk = 1.9 * c, ext = 0.22 * c
      var outerR = polyD([
        [ox - ext, oy - ext], [ox + brk, oy - ext], [ox + brk, oy], [ox + w - brk, oy], [ox + w - brk, oy - ext], [ox + w + ext, oy - ext],
        [ox + w + ext, oy + brk], [ox + w, oy + brk], [ox + w, oy + w - brk], [ox + w + ext, oy + w - brk], [ox + w + ext, oy + w + ext],
        [ox + w - brk, oy + w + ext], [ox + w - brk, oy + w], [ox + brk, oy + w], [ox + brk, oy + w + ext], [ox - ext, oy + w + ext],
        [ox - ext, oy + w - brk], [ox, oy + w - brk], [ox, oy + brk], [ox - ext, oy + brk]
      ])
      return outerR + ' ' + rr(inX, inY, inW, inW, 0)
    }
    return rr(ox, oy, w, w, 0) + ' ' + rr(inX, inY, inW, inW, 0)
  }

  function buildCdtPath(px, py, c, type) {
    var P = 3 * c, cx = px + 1.5 * c, cy = py + 1.5 * c
    if (type === 'dot') return circleD(cx, cy, 1.5 * c)
    if (type === 'rounded') return rr(px, py, P, P, c * 0.72)
    if (type === 'diamond') {
      var r = 1.72 * c, q = 1.66 * c
      return 'M' + f3(cx) + ' ' + f3(cy - r) +
        'Q' + f3(cx + q) + ' ' + f3(cy - q) + ' ' + f3(cx + r) + ' ' + f3(cy) +
        'Q' + f3(cx + q) + ' ' + f3(cy + q) + ' ' + f3(cx) + ' ' + f3(cy + r) +
        'Q' + f3(cx - q) + ' ' + f3(cy + q) + ' ' + f3(cx - r) + ' ' + f3(cy) +
        'Q' + f3(cx - q) + ' ' + f3(cy - q) + ' ' + f3(cx) + ' ' + f3(cy - r) + 'Z'
    }
    if (type === 'star') {
      var pts = [], rO = 1.86 * c, rI = 1.56 * c
      for (var i = 0; i < 10; i++) {
        var r2 = (i % 2 === 0) ? rO : rI, a = -Math.PI / 2 + (i * Math.PI) / 5
        pts.push([cx + r2 * Math.cos(a), cy + r2 * Math.sin(a)])
      }
      return polyD(pts)
    }
    if (type === 'spark') {
      var rO2 = 1.82 * c, wI = 1.24 * c
      return polyD([
        [cx, cy - rO2], [cx + wI, cy - wI], [cx + rO2, cy], [cx + wI, cy + wI],
        [cx, cy + rO2], [cx - wI, cy + wI], [cx - rO2, cy], [cx - wI, cy - wI]
      ])
    }
    if (type === 'plus') {
      var pl = 1.22 * c, e = 1.56 * c
      return polyD([
        [cx - pl, cy - e], [cx + pl, cy - e], [cx + pl, cy - pl], [cx + e, cy - pl],
        [cx + e, cy + pl], [cx + pl, cy + pl], [cx + pl, cy + e], [cx - pl, cy + e],
        [cx - pl, cy + pl], [cx - e, cy + pl], [cx - e, cy - pl], [cx - pl, cy - pl]
      ])
    }
    if (type === 'hexagon') {
      return polyD([[cx - 1.66 * c, cy], [cx - 1.12 * c, cy - 1.52 * c], [cx + 1.12 * c, cy - 1.52 * c], [cx + 1.66 * c, cy], [cx + 1.12 * c, cy + 1.52 * c], [cx - 1.12 * c, cy + 1.52 * c]])
    }
    if (type === 'octagon') return chamferD(px, py, P, P, c * 0.56, c * 0.56, c * 0.56, c * 0.56)
    if (type === 'leaf') return rectCornerD(px, py, P, P, c * 0.90, c * 0.16, c * 0.90, c * 0.16)
    if (type === 'heart') {
      return 'M' + f3(cx) + ' ' + f3(py + 3.12 * c) +
        'C' + f3(px - 0.16 * c) + ' ' + f3(py + 2.82 * c) + ' ' + f3(px - 0.24 * c) + ' ' + f3(py + 0.78 * c) + ' ' + f3(px + 0.28 * c) + ' ' + f3(py + 0.02 * c) +
        'C' + f3(cx - 0.56 * c) + ' ' + f3(py - 0.26 * c) + ' ' + f3(cx - 0.05 * c) + ' ' + f3(py + 0.06 * c) + ' ' + f3(cx) + ' ' + f3(py + 0.20 * c) +
        'C' + f3(cx + 0.05 * c) + ' ' + f3(py + 0.06 * c) + ' ' + f3(cx + 0.56 * c) + ' ' + f3(py - 0.26 * c) + ' ' + f3(px + 2.72 * c) + ' ' + f3(py + 0.02 * c) +
        'C' + f3(px + 3.24 * c) + ' ' + f3(py + 0.78 * c) + ' ' + f3(px + 3.16 * c) + ' ' + f3(py + 2.82 * c) + ' ' + f3(cx) + ' ' + f3(py + 3.12 * c) + 'Z'
    }
    if (type === 'shield') {
      return 'M' + f3(px + 0.2 * c) + ' ' + f3(py) + 'H' + f3(px + P - 0.2 * c) + 'Q' + f3(px + P) + ' ' + f3(py) + ' ' + f3(px + P) + ' ' + f3(py + 0.2 * c) +
        'V' + f3(py + 2.35 * c) + 'Q' + f3(px + P) + ' ' + f3(py + 2.85 * c) + ' ' + f3(cx) + ' ' + f3(py + 3.12 * c) +
        'Q' + f3(px) + ' ' + f3(py + 2.85 * c) + ' ' + f3(px) + ' ' + f3(py + 2.35 * c) + 'V' + f3(py + 0.2 * c) + 'Q' + f3(px) + ' ' + f3(py) + ' ' + f3(px + 0.2 * c) + ' ' + f3(py) + 'Z'
    }
    return 'M' + f3(px) + ' ' + f3(py) + 'h' + f3(P) + 'v' + f3(P) + 'h' + f3(-P) + 'z'
  }

  var _qrModelCache = Object.create(null), _qrModelKeys = []
  function extractQrModel(base, S) {
    var key = (base.data || '') + '|' + JSON.stringify(base.qrOptions || {})
    if (_qrModelCache[key]) return Promise.resolve(_qrModelCache[key])
    var probe = Object.assign({}, base, {
      width: S, height: S, type: 'svg', image: undefined,
      dotsOptions: { type: 'square', color: '#000' },
      cornersSquareOptions: { type: 'square', color: '#000' },
      cornersDotOptions: { type: 'square', color: '#000' }
    })
    var q = new global.QRCodeStyling(probe)
    return q.getRawData('svg').then(function () {
      if (q._qr) {
        if (!_qrModelCache[key]) {
          _qrModelKeys.push(key)
          if (_qrModelKeys.length > 16) delete _qrModelCache[_qrModelKeys.shift()]
        }
        _qrModelCache[key] = q._qr
      }
      return q._qr
    })
  }

  function qrPaintForCanvas(ctx, opt, S) {
    if (!opt) return '#1C1B19'
    if (opt.gradient && opt.gradient.colorStops && opt.gradient.colorStops.length) {
      var g = opt.gradient, stops = g.colorStops
      var cg
      if (g.type === 'radial') {
        cg = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.5)
      } else {
        var rot = g.rotation || 0, R = S * 0.5 * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)))
        cg = ctx.createLinearGradient(S / 2 - Math.cos(rot) * R, S / 2 - Math.sin(rot) * R, S / 2 + Math.cos(rot) * R, S / 2 + Math.sin(rot) * R)
      }
      stops.forEach(function (st) { cg.addColorStop(st.offset, st.color) })
      return cg
    }
    return opt.color || '#1C1B19'
  }

  function qrPaintForSvg(opt, S, gid, tiny, defsArr) {
    if (!opt) return '#1C1B19'
    if (opt.gradient && opt.gradient.colorStops && opt.gradient.colorStops.length) {
      var stops = opt.gradient.colorStops
      if (tiny) return stops[0].color || '#1C1B19'
      var g = opt.gradient, sXml = stops.map(function (st) {
        return '<stop offset="' + Math.round((st.offset || 0) * 100) + '%" stop-color="' + st.color + '"/>'
      }).join('')
      if (g.type === 'radial') {
        defsArr.push('<radialGradient id="' + gid + '" gradientUnits="userSpaceOnUse" cx="' + f2(S / 2) + '" cy="' + f2(S / 2) + '" r="' + f2(S * 0.5) + '">' + sXml + '</radialGradient>')
      } else {
        var rot = g.rotation || 0, R = S * 0.5 * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)))
        defsArr.push('<linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="' + f2(S / 2 - Math.cos(rot) * R) + '" y1="' + f2(S / 2 - Math.sin(rot) * R) + '" x2="' + f2(S / 2 + Math.cos(rot) * R) + '" y2="' + f2(S / 2 + Math.sin(rot) * R) + '">' + sXml + '</linearGradient>')
      }
      return 'url(#' + gid + ')'
    }
    return opt.color || '#1C1B19'
  }

  function buildQrVectorSpec(base, qr, S, logoImg) {
    var N = qr.getModuleCount(), m = base.margin || 0, G = Math.max(8, S - 2 * m), c = G / N
    var imgOpt = base.imageOptions || {}
    var logoBox = null, clearBox = null
    if (base.image && logoImg) {
      var imgSize = Math.max(0.1, Math.min(0.5, +imgOpt.imageSize || 0.35))
      var iw = logoImg.naturalWidth || logoImg.width || 100, ih = logoImg.naturalHeight || logoImg.height || 100
      var sc = Math.min((G * imgSize) / iw, (G * imgSize) / ih)
      var dw = iw * sc, dh = ih * sc, lx = (S - dw) / 2, ly = (S - dh) / 2
      logoBox = { x: lx, y: ly, w: dw, h: dh }
      if (imgOpt.hideBackgroundDots !== false) {
        var lm = (+imgOpt.margin || 0) * (S / 280)
        clearBox = { x0: lx - lm, y0: ly - lm, x1: lx + dw + lm, y1: ly + dh + lm }
      }
    }
    var dotOpt = base.dotsOptions || { type: 'square', color: '#1C1B19' }
    var csqRaw = base.cornersSquareOptions || {}
    var csqOpt = (csqRaw.color || csqRaw.gradient) ? Object.assign({}, csqRaw) : Object.assign({}, dotOpt, { type: csqRaw.type || 'square' })
    var cdtRaw = base.cornersDotOptions || {}
    var cdtOpt = (cdtRaw.color || cdtRaw.gradient) ? Object.assign({}, cdtRaw) : Object.assign({}, dotOpt, { type: cdtRaw.type || 'square' })

    var dotD = buildDotPaths(qr, N, m, c, dotOpt.type || 'square', clearBox)
    var eyeCoords = [[0, 0], [0, N - 7], [N - 7, 0]]
    var csqD = eyeCoords.map(function (ec) {
      return buildCsqPath(m + ec[1] * c, m + ec[0] * c, c, csqOpt.type || 'square')
    }).join(' ')
    var cdtD = eyeCoords.map(function (ec) {
      return buildCdtPath(m + (ec[1] + 2) * c, m + (ec[0] + 2) * c, c, cdtOpt.type || 'square')
    }).join(' ')

    var bgOpt = base.backgroundOptions || { color: '#FFFFFF' }
    var bgTransparent = bgOpt.color === '#00000000' || bgOpt.color === 'transparent'
    var badgeD = '', badgeFill = ''
    if (logoBox && imgOpt.bgShape && imgOpt.bgShape !== 'none') {
      var padB = Math.max(4, ((+imgOpt.margin || 6) * S / 280) * 0.72)
      var bx = logoBox.x - padB, by = logoBox.y - padB, bw = logoBox.w + 2 * padB, bh = logoBox.h + 2 * padB
      var bs = Math.max(bw, bh)
      badgeFill = (bgOpt && !bgTransparent && bgOpt.color) ? bgOpt.color : '#FFFFFF'
      if (imgOpt.bgShape === 'circle') badgeD = circleD(S / 2, S / 2, bs * 0.5)
      else badgeD = rr(bx, by, bw, bh, Math.min(bw, bh) * 0.22)
    }
    return {
      S: S, bgOpt: bgOpt, bgTransparent: bgTransparent,
      dotD: dotD, dotOpt: dotOpt, csqD: csqD, csqOpt: csqOpt, cdtD: cdtD, cdtOpt: cdtOpt,
      badgeD: badgeD, badgeFill: badgeFill, logoBox: logoBox, logoHref: base.image || '', logoImg: logoImg
    }
  }

  function renderCustomQrCanvas(entry, S, o) {
    var base = qrOptsFor(entry, S, o)
    var imgP = base.image ? loadImg(base.image).catch(function () { return null }) : Promise.resolve(null)
    return Promise.all([extractQrModel(base, S), imgP]).then(function (r) {
      var spec = buildQrVectorSpec(base, r[0], S, r[1])
      var cv = document.createElement('canvas'); cv.width = S; cv.height = S
      var ctx = cv.getContext('2d')
      if (!spec.bgTransparent) {
        ctx.fillStyle = qrPaintForCanvas(ctx, spec.bgOpt, S)
        ctx.fillRect(0, 0, S, S)
      }
      if (spec.dotD) { ctx.fillStyle = qrPaintForCanvas(ctx, spec.dotOpt, S); ctx.fill(new Path2D(spec.dotD), 'evenodd') }
      if (spec.csqD) { ctx.fillStyle = qrPaintForCanvas(ctx, spec.csqOpt, S); ctx.fill(new Path2D(spec.csqD), 'evenodd') }
      if (spec.cdtD) { ctx.fillStyle = qrPaintForCanvas(ctx, spec.cdtOpt, S); ctx.fill(new Path2D(spec.cdtD), 'evenodd') }
      if (spec.badgeD) { ctx.fillStyle = spec.badgeFill; ctx.fill(new Path2D(spec.badgeD)) }
      if (spec.logoBox && spec.logoImg) {
        ctx.drawImage(spec.logoImg, spec.logoBox.x, spec.logoBox.y, spec.logoBox.w, spec.logoBox.h)
      }
      return cv
    })
  }

  function renderCustomQrSvg(entry, S, o, tiny) {
    var base = qrOptsFor(entry, S, o)
    var imgP = base.image ? loadImg(base.image).catch(function () { return null }) : Promise.resolve(null)
    return Promise.all([extractQrModel(base, S), imgP]).then(function (r) {
      var spec = buildQrVectorSpec(base, r[0], S, r[1]), defs = [], body = []
      if (!spec.bgTransparent) {
        var bgF = qrPaintForSvg(spec.bgOpt, S, 'qrb_' + S, tiny, defs)
        body.push('<rect x="0" y="0" width="' + S + '" height="' + S + '" fill="' + bgF + '"/>')
      }
      if (spec.dotD) body.push('<path d="' + spec.dotD + '" fill="' + qrPaintForSvg(spec.dotOpt, S, 'qrd_' + S, tiny, defs) + '" fill-rule="evenodd"/>')
      if (spec.csqD) body.push('<path d="' + spec.csqD + '" fill="' + qrPaintForSvg(spec.csqOpt, S, 'qrc_' + S, tiny, defs) + '" fill-rule="evenodd"/>')
      if (spec.cdtD) body.push('<path d="' + spec.cdtD + '" fill="' + qrPaintForSvg(spec.cdtOpt, S, 'qrp_' + S, tiny, defs) + '" fill-rule="evenodd"/>')
      if (spec.badgeD) body.push('<path d="' + spec.badgeD + '" fill="' + spec.badgeFill + '"/>')
      if (spec.logoBox && spec.logoHref) {
        body.push('<image ' + (tiny ? 'xlink:href' : 'href') + '="' + esc(spec.logoHref) + '" x="' + f2(spec.logoBox.x) + '" y="' + f2(spec.logoBox.y) + '" width="' + f2(spec.logoBox.w) + '" height="' + f2(spec.logoBox.h) + '"/>')
      }
      return (defs.length && !tiny ? '<defs>' + defs.join('') + '</defs>' : '') + body.join('')
    })
  }

  /* ---------- core ---------- */
  function qrOptsFor(entry, S, o) {
    var base = Object.assign({}, entry.opts || {})
    base.width = S; base.height = S
    base.margin = Math.max(Math.round((base.margin || 0) * S / 280), Math.round(S * 0.055))
    if (o && o.transparent) base.backgroundOptions = Object.assign({}, base.backgroundOptions, { color: '#00000000' })
    return base
  }
  function designFor(entry, o) {
    var d = norm(entry.design, entry.frame)
    if (o && o.noFrame) { var keep = { cardBg: d.cardBg }; d = norm({ frame: 'none', cardBg: keep.cardBg }) }
    if (o && o.transparent) d.cardTransparent = true
    return d
  }
  function needLib() { if (typeof global.QRCodeStyling === 'undefined') throw new Error('QR library not loaded') }

  function renderCanvas(entry, o) {
    o = o || {}; needLib()
    var d = designFor(entry, o), size = Math.max(128, Math.min(6000, Math.round(o.size || 800)))
    var built = buildOps(size, d), L = built.L
    var fontsToLoad = [
      '700 20px "IBM Plex Sans"', '600 20px "Newsreader"', '500 18px "IBM Plex Mono"',
      '700 20px "Space Grotesk"', '700 20px "Playfair Display"', '700 20px "Oswald"', '700 20px "Caveat"'
    ]
    var fontP = (document.fonts && document.fonts.load)
      ? Promise.all(fontsToLoad.map(function (f) { return document.fonts.load(f).catch(function () {}) }))
      : Promise.resolve()
    var qrP = renderCustomQrCanvas(entry, L.S, o)
    var bgP = d.bgImage ? loadImg(d.bgImage).catch(function () { return null }) : Promise.resolve(null)
    return Promise.all([qrP, bgP, fontP]).then(function (r) {
      var cv = document.createElement('canvas'); cv.width = L.W; cv.height = L.H
      paint(cv.getContext('2d'), built.ops, r[0], r[1])
      return cv
    })
  }

  function renderSvg(entry, o) {
    o = o || {}; needLib()
    var d = designFor(entry, o), built = buildOps(Math.max(128, Math.min(6000, Math.round(o.size || 800))), d)
    return renderCustomQrSvg(entry, built.L.S, o, !!o.tiny).then(function (t) { return toSvg(built, t, !!o.tiny) })
  }

  function makeEps(canvas) {
    var w = canvas.width, h = canvas.height
    var ctx = canvas.getContext('2d')
    var data = ctx.getImageData(0, 0, w, h).data
    var ptW = f2(w * 72 / 300), ptH = f2(h * 72 / 300)
    var hex = '0123456789ABCDEF'
    var lines = [
      '%!PS-Adobe-3.0 EPSF-3.0',
      '%%Creator: ' + BRAND + ' Studio by Class Of Learners',
      '%%BoundingBox: 0 0 ' + Math.ceil(ptW) + ' ' + Math.ceil(ptH),
      '%%HiResBoundingBox: 0 0 ' + ptW + ' ' + ptH,
      '%%Pages: 1',
      '%%EndComments',
      'gsave',
      ptW + ' ' + ptH + ' scale',
      '/picstr ' + (w * 3) + ' string def',
      w + ' ' + h + ' 8',
      '[' + w + ' 0 0 -' + h + ' 0 ' + h + ']',
      '{ currentfile picstr readhexstring pop } false 3 colorimage'
    ]
    for (var y = 0; y < h; y++) {
      var row = ''
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4
        var a = data[i + 3] / 255
        var r = Math.round(data[i] * a + 255 * (1 - a))
        var g = Math.round(data[i + 1] * a + 255 * (1 - a))
        var b = Math.round(data[i + 2] * a + 255 * (1 - a))
        row += hex[r >> 4] + hex[r & 15] + hex[g >> 4] + hex[g & 15] + hex[b >> 4] + hex[b & 15]
      }
      lines.push(row)
    }
    lines.push('grestore', '%%EOF')
    return new Blob([lines.join('\n')], { type: 'application/postscript' })
  }

  function makePdf(jpeg, pw, ph, mm) {
    var enc = new TextEncoder(), parts = [], off = 0, xref = []
    function add(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); off += b.length }
    function obj(n, s) { xref[n] = off; add(n + ' 0 obj\n' + s + '\nendobj\n') }
    var PW = 595.28, PH = 841.89, w = mm / 25.4 * 72, h = w * ph / pw, x = (PW - w) / 2, y = PH - h - 90
    add('%PDF-1.4\n')
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>')
    xref[4] = off; add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pw + ' /Height ' + ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'); add(jpeg); add('\nendstream\nendobj\n')
    var c = 'q ' + f2(w) + ' 0 0 ' + f2(h) + ' ' + f2(x) + ' ' + f2(y) + ' cm /Im0 Do Q'
    obj(5, '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream')
    var xs = off, t = 'xref\n0 6\n0000000000 65535 f \n'
    for (var i = 1; i <= 5; i++) t += ('0000000000' + xref[i]).slice(-10) + ' 00000 n \n'
    add(t + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xs + '\n%%EOF')
    return new Blob(parts, { type: 'application/pdf' })
  }

  /* ---------- Print Sheet Composer (Sticker Grid / Table Tent / Poster A4) ---------- */
  function renderPrintSheetCanvas(entry, layoutType, headline, subline) {
    // 300 DPI A4 at 1240 x 1754 px (150 DPI crisp print speed)
    var W = 1240, H = 1754
    return renderCanvas(entry, { size: 900, transparent: false }).then(function (qrCv) {
      var sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H
      var ctx = sheet.getContext('2d')
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H)

      function drawCell(cx, cy, maxW, maxH, inverted) {
        ctx.save()
        ctx.translate(cx, cy)
        if (inverted) ctx.rotate(Math.PI)
        var s = Math.min(maxW, maxH * (qrCv.width / qrCv.height))
        var h = s * (qrCv.height / qrCv.width)
        ctx.drawImage(qrCv, -s / 2, -h / 2, s, h)
        ctx.restore()
      }

      if (layoutType === 'grid2x3' || layoutType === 'grid3x4') {
        var cols = layoutType === 'grid2x3' ? 2 : 3
        var rows = layoutType === 'grid2x3' ? 3 : 4
        var mx = 70, my = 80, cw = (W - 2 * mx) / cols, ch = (H - 2 * my) / rows
        ctx.strokeStyle = '#D5CFC3'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6])
        for (var r = 0; r < rows; r++) {
          for (var c = 0; c < cols; c++) {
            var x = mx + c * cw, y = my + r * ch
            ctx.strokeRect(x, y, cw, ch)
            drawCell(x + cw / 2, y + ch / 2, cw * 0.78, ch * 0.78, false)
          }
        }
      } else if (layoutType === 'tent') {
        // Folded Table Tent: top half inverted, bottom half upright, center fold line
        ctx.strokeStyle = '#BF3B1E'; ctx.lineWidth = 2; ctx.setLineDash([10, 8])
        ctx.beginPath(); ctx.moveTo(60, H / 2); ctx.lineTo(W - 60, H / 2); ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = '#5A564E'; ctx.font = '600 18px "IBM Plex Mono",monospace'; ctx.textAlign = 'center'
        ctx.fillText('FOLD ALONG THIS LINE', W / 2, H / 2 - 14)
        drawCell(W / 2, H * 0.74, 620, 620, false)
        drawCell(W / 2, H * 0.26, 620, 620, true)
      } else {
        // Single A4 Poster
        if (headline) {
          ctx.fillStyle = '#1C1B19'; ctx.font = '600 56px "Newsreader",Georgia,serif'; ctx.textAlign = 'center'
          ctx.fillText(headline.slice(0, 44), W / 2, 210)
        }
        if (subline) {
          ctx.fillStyle = '#5A564E'; ctx.font = '500 26px "IBM Plex Sans",sans-serif'; ctx.textAlign = 'center'
          ctx.fillText(subline.slice(0, 72), W / 2, 275)
        }
        drawCell(W / 2, H / 2 + 40, 840, 840, false)
        ctx.fillStyle = '#5A564E'; ctx.font = '500 20px "IBM Plex Mono",monospace'; ctx.textAlign = 'center'
        ctx.fillText('CRAFTED WITH ' + BRAND_UPPER + ' · CLASS OF LEARNERS', W / 2, H - 100)
      }
      return sheet
    })
  }

  function downloadPrintSheet(entry, layoutType, headline, subline) {
    return renderPrintSheetCanvas(entry, layoutType, headline, subline).then(function (sheet) {
      return canvasBlob(sheet, 'image/jpeg', 0.94).then(function (b) { return b.arrayBuffer() }).then(function (ab) {
        var pdf = makePdfFullPage(new Uint8Array(ab), sheet.width, sheet.height)
        saveBlob(pdf, fileName(entry, 'pdf', { name: ((entry.advSettings && entry.advSettings.name) || BRAND_SLUG) + '-' + (layoutType || 'poster') }))
        return pdf
      })
    })
  }

  function makePdfFullPage(jpeg, pw, ph) {
    var enc = new TextEncoder(), parts = [], off = 0, xref = []
    function add(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); off += b.length }
    function obj(n, s) { xref[n] = off; add(n + ' 0 obj\n' + s + '\nendobj\n') }
    var PW = 595.28, PH = 841.89
    add('%PDF-1.4\n')
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>')
    xref[4] = off; add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pw + ' /Height ' + ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'); add(jpeg); add('\nendstream\nendobj\n')
    var c = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im0 Do Q'
    obj(5, '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream')
    var xs = off, t = 'xref\n0 6\n0000000000 65535 f \n'
    for (var i = 1; i <= 5; i++) t += ('0000000000' + xref[i]).slice(-10) + ' 00000 n \n'
    add(t + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xs + '\n%%EOF')
    return new Blob(parts, { type: 'application/pdf' })
  }

  function canvasBlob(cv, mime, q) { return new Promise(function (r) { cv.toBlob(r, mime, q) }) }
  function flatten(cv) { var c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(cv, 0, 0); return c }

  function exportBlob(entry, o) {
    o = Object.assign({ format: 'png', size: 1024, quality: 0.92 }, o || {})
    var f = o.format
    if (f === 'svg' || f === 'svg-tiny') {
      return renderSvg(entry, Object.assign({}, o, { tiny: f === 'svg-tiny' })).then(function (s) {
        return { blob: new Blob([s], { type: 'image/svg+xml' }), ext: 'svg', text: s }
      })
    }
    if (f === 'eps') {
      var epsPx = Math.max(512, Math.min(2048, o.size || 1024))
      return renderCanvas(entry, Object.assign({}, o, { size: epsPx, transparent: false })).then(function (cv) {
        return { blob: makeEps(flatten(cv)), ext: 'eps' }
      })
    }
    if (f === 'pdf') {
      var mm = Math.max(20, Math.min(190, o.mm || 80)), px = Math.round(mm / 25.4 * 300)
      return renderCanvas(entry, Object.assign({}, o, { size: px, transparent: false })).then(function (cv) {
        return canvasBlob(flatten(cv), 'image/jpeg', 0.95).then(function (b) { return b.arrayBuffer() }).then(function (ab) {
          return { blob: makePdf(new Uint8Array(ab), cv.width, cv.height, mm), ext: 'pdf' }
        })
      })
    }
    return renderCanvas(entry, o).then(function (cv) {
      var mime = f === 'jpg' || f === 'jpeg' ? 'image/jpeg' : f === 'webp' ? 'image/webp' : 'image/png'
      var src = mime === 'image/jpeg' ? flatten(cv) : cv
      return canvasBlob(src, mime, o.quality).then(function (b) { return { blob: b, ext: mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png' } })
    })
  }

  function fileName(entry, ext, o) {
    var n = (o && o.name) || (entry.advSettings && entry.advSettings.name) || (BRAND_SLUG + '-' + (entry.type || 'code'))
    n = String(n).trim().replace(/[^\w\-. ]+/g, '').replace(/\s+/g, '-').slice(0, 60) || (BRAND_SLUG + '-code')
    return n + '.' + ext
  }
  function saveBlob(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href) }, 4000)
  }
  function say(m, c) { if (typeof global.toast === 'function') global.toast(m, c) }
  function store(k, v) {
    try { if (v === undefined) return global.Storage && global.Storage.get ? global.Storage.get(k) : localStorage.getItem(k); if (global.Storage && global.Storage.set) global.Storage.set(k, v); else localStorage.setItem(k, v) } catch (e) { return null }
  }
  function download(entry, o) {
    return exportBlob(entry, o).then(function (r) { saveBlob(r.blob, fileName(entry, r.ext, o)); return r })
      .catch(function (e) { console.error(e); say('Export failed: ' + (e && e.message || 'unknown error'), '') })
  }
  function copy(entry, o) {
    if (!(navigator.clipboard && global.ClipboardItem)) { say('Clipboard images are not supported in this browser.', ''); return Promise.resolve() }
    return exportBlob(entry, Object.assign({}, o, { format: 'png' })).then(function (r) {
      return navigator.clipboard.write([new ClipboardItem({ 'image/png': r.blob })])
    }).then(function () { say('QR image copied to clipboard', 'green') }).catch(function () { say('Copy failed. Try downloading instead.', '') })
  }
  function defaults() {
    var s = parseInt(store('col_qr_def_sz'), 10), f = store('col_qr_def_fmt')
    return { size: s >= 128 ? s : 1024, format: /^(png|jpg|webp|svg|svg-tiny|eps|pdf)$/.test(f) ? f : 'png' }
  }

  /* ---------- Export & Saved Modals ---------- */
  var CSS = '.qrc-bd{position:fixed;inset:0;z-index:99999;background:rgba(28,27,25,.58);display:none;align-items:center;justify-content:center;padding:16px;overflow:auto}' +
    '.qrc-bd.on{display:flex}.qrc-m{width:min(820px,100%);max-height:90dvh;display:flex;flex-direction:column;background:var(--surface-card,#FBF9F5);color:var(--ink-primary,#1C1B19);border:1px solid var(--border-strong,#B8B0A0);border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.28);font-family:var(--font-main,sans-serif);overflow:hidden}' +
    '.qrc-h{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--border-subtle,#D5CFC3);flex-shrink:0}.qrc-h h2{font:600 1.25rem/1.2 var(--font-display,Newsreader,Georgia,serif);margin:0}' +
    '.qrc-x{background:none;border:0;color:inherit;font-size:1.5rem;cursor:pointer;line-height:1;padding:6px 10px;border-radius:8px;min-width:40px;min-height:40px}.qrc-x:hover{background:var(--surface-subtle,#E7E2D8)}' +
    '.qrc-content{overflow-y:auto;display:flex;flex-direction:column;flex:1;min-height:0}' +
    '.qrc-b{display:grid;grid-template-columns:minmax(0,270px) minmax(0,1fr);gap:22px;padding:20px;overflow-y:auto;flex:1}@media(max-width:640px){.qrc-b{grid-template-columns:1fr}}' +
    '.qrc-pv{display:flex;align-items:center;justify-content:center;min-height:240px;padding:14px;border:1px dashed var(--border-strong,#B8B0A0);border-radius:10px;background:repeating-conic-gradient(rgba(90,86,78,.10) 0 25%,transparent 0 50%) 0 0/16px 16px}.qrc-pv canvas{max-width:100%;max-height:310px;height:auto}' +
    '.qrc-f{display:flex;flex-direction:column;gap:14px}.qrc-l{font:500 .7rem/1 var(--font-mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-muted,#5A564E);margin-bottom:6px;display:block}' +
    '.qrc-seg{display:flex;gap:6px;flex-wrap:wrap}.qrc-seg button,.qrc-chip{border:1px solid var(--border-subtle,#D5CFC3);background:var(--surface-card,#FBF9F5);color:var(--ink-primary,#1C1B19);border-radius:8px;padding:7px 12px;font:600 .82rem var(--font-main,sans-serif);cursor:pointer;min-height:36px}' +
    '.qrc-seg button.on,.qrc-chip.on{background:var(--accent,#BF3B1E);border-color:var(--accent,#BF3B1E);color:var(--accent-contrast,#FBF9F5)}.qrc-in{width:100%;padding:9px 11px;border-radius:8px;border:1px solid var(--border-subtle,#D5CFC3);background:var(--surface-card,#FBF9F5);color:inherit;font:500 .9rem var(--font-main,sans-serif)}' +
    '.qrc-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.qrc-ck{display:flex;align-items:center;gap:8px;font-size:.86rem;cursor:pointer}.qrc-ck input{accent-color:var(--accent,#BF3B1E)}.qrc-note{font-size:.78rem;color:var(--ink-muted,#5A564E);line-height:1.45}' +
    '.qrc-ft{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;padding:14px 20px;border-top:1px solid var(--border-subtle,#D5CFC3);background:var(--surface-subtle,#E7E2D8);position:sticky;bottom:0;z-index:2;flex-shrink:0}.qrc-btn{border:1px solid var(--border-subtle,#D5CFC3);background:var(--surface-card,#FBF9F5);color:var(--ink-primary,#1C1B19);border-radius:8px;padding:10px 16px;font:600 .86rem var(--font-main,sans-serif);cursor:pointer;min-height:42px}' +
    '.qrc-btn.pri{background:var(--accent,#BF3B1E);border-color:var(--accent,#BF3B1E);color:var(--accent-contrast,#FBF9F5)}.qrc-btn.sec{background:var(--tint,#DCE7E3);border-color:var(--secondary,#22544C);color:var(--secondary,#22544C)}.qrc-btn:disabled{opacity:.5;cursor:wait}.qrc-url{display:flex;gap:8px;align-items:center;padding:9px 11px;border:1px solid var(--border-subtle,#D5CFC3);border-radius:8px;font:500 .8rem var(--font-mono,monospace);word-break:break-all;background:var(--surface-subtle,#E7E2D8)}'

  function ensureUI() {
    if (document.getElementById('qrcStyle')) return
    var s = document.createElement('style'); s.id = 'qrcStyle'; s.textContent = CSS; document.head.appendChild(s)
  }
  function shell(id, title) {
    ensureUI(); var old = document.getElementById(id); if (old) old.remove()
    var host = document.getElementById('kqrExportPageHost')
    if (host) {
      var prevSibling = host.dataset.prevHide ? document.getElementById(host.dataset.prevHide) : null
      if (prevSibling) prevSibling.style.display = 'none'
      host.innerHTML = ''
      host.style.display = 'block'
      var card = document.createElement('div')
      card.id = id
      card.className = 'qrc-m qrc-page-card'
      card.innerHTML = '<div class="qrc-h"><div style="display:flex;align-items:center;gap:12px;"><button type="button" class="qrc-btn qrc-back" style="padding:7px 12px;min-height:36px;">&larr; Back</button><h2>' + esc(title) + '</h2></div></div><div class="qrc-content"></div>'
      host.appendChild(card)
      function closePage() {
        host.style.display = 'none'
        host.innerHTML = ''
        if (prevSibling) prevSibling.style.display = ''
        document.removeEventListener('keydown', keyPage)
      }
      function keyPage(e) { if (e.key === 'Escape') closePage() }
      card.querySelector('.qrc-back').onclick = closePage
      document.addEventListener('keydown', keyPage)
      try { host.scrollIntoView({ behavior: 'smooth', block: 'start' }) } catch (_e) {}
      return { bd: host, body: card.querySelector('.qrc-content'), close: closePage }
    }
    var bd = document.createElement('div'); bd.className = 'qrc-bd'; bd.id = id; bd.setAttribute('role', 'dialog'); bd.setAttribute('aria-modal', 'true')
    bd.innerHTML = '<div class="qrc-m"><div class="qrc-h"><h2>' + esc(title) + '</h2><button class="qrc-x" aria-label="Close">&times;</button></div><div class="qrc-content"></div></div>'
    document.body.appendChild(bd)
    function close() { bd.remove(); document.removeEventListener('keydown', key) }
    function key(e) { if (e.key === 'Escape') close() }
    bd.addEventListener('mousedown', function (e) { if (e.target === bd) close() })
    bd.querySelector('.qrc-x').onclick = close; document.addEventListener('keydown', key)
    requestAnimationFrame(function () { bd.classList.add('on') })
    return { bd: bd, body: bd.querySelector('.qrc-content'), close: close }
  }

  function openExport(entry, cfg) {
    cfg = cfg || {}
    var D = defaults(), st = { format: D.format, size: D.size, mm: 80, quality: 0.92, transparent: false, noFrame: false, name: '', printLayout: 'single', printTitle: '' }
    st.name = (entry.advSettings && entry.advSettings.name) || ''
    var ui = shell('qrcExport', BRAND + ' Export & Print Studio'), b = ui.body, timer = null
    b.innerHTML = '<div class="qrc-b"><div class="qrc-pv" id="qrcPv"></div><div class="qrc-f">' +
      '<div><span class="qrc-l">Export Format</span><div class="qrc-seg" id="qrcFmt"></div></div>' +
      '<div id="qrcSzBox"><span class="qrc-l">Resolution (px)</span><div class="qrc-row"><input class="qrc-in" id="qrcSz" type="number" min="128" max="6000" step="1" style="max-width:120px"><div class="qrc-seg" id="qrcPre"></div></div></div>' +
      '<div id="qrcMmBox" style="display:none"><span class="qrc-l">Print Layout (A4 PDF)</span><div class="qrc-seg" id="qrcPl"></div><div id="qrcPlTitleWrap" style="margin-top:8px"><input class="qrc-in" id="qrcPlTitle" placeholder="Poster headline (optional)"></div><div id="qrcMmWrap" style="margin-top:8px"><span class="qrc-l">Single Code Width (mm)</span><input class="qrc-in" id="qrcMm" type="number" min="20" max="190" style="max-width:120px"></div></div>' +
      '<div id="qrcQBox"><span class="qrc-l">Compression Quality <b id="qrcQv"></b></span><input type="range" id="qrcQ" min="50" max="100" style="width:100%;accent-color:var(--accent,#BF3B1E)"></div>' +
      '<div class="qrc-row"><label class="qrc-ck"><input type="checkbox" id="qrcTr"> Transparent background</label><label class="qrc-ck"><input type="checkbox" id="qrcNf"> Raw QR only (strip frame)</label></div>' +
      '<div><span class="qrc-l">File name</span><input class="qrc-in" id="qrcName" placeholder="' + BRAND_SLUG + '-code"></div>' +
      '<div class="qrc-note" id="qrcNote"></div></div></div>' +
      '<div class="qrc-ft"><button class="qrc-btn" id="qrcCopySvg">Copy SVG Code</button><button class="qrc-btn sec" id="qrcCopy">Copy Image</button><button class="qrc-btn pri" id="qrcGo">Download</button></div>'
    function $(i) { return b.querySelector('#' + i) }
    ;[['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WEBP'], ['svg', 'SVG'], ['svg-tiny', 'SVG Tiny'], ['eps', 'EPS'], ['pdf', 'PDF']].forEach(function (pair) {
      var x = document.createElement('button'); x.type = 'button'; x.textContent = pair[1]; x.dataset.f = pair[0]
      x.onclick = function () { st.format = pair[0]; sync(); prev() }; $('qrcFmt').appendChild(x)
    })
    ;[512, 1024, 2048, 4096].forEach(function (n) {
      var x = document.createElement('button'); x.type = 'button'; x.textContent = n; x.className = 'qrc-chip'; x.dataset.n = n
      x.onclick = function () { st.size = n; sync() }; $('qrcPre').appendChild(x)
    })
    ;[
      ['single', 'Poster (1×1)'],
      ['grid2x3', 'Stickers (2×3)'],
      ['grid3x4', 'Labels (3×4)'],
      ['tent', 'Table Tent']
    ].forEach(function (pl) {
      var x = document.createElement('button'); x.type = 'button'; x.textContent = pl[1]; x.dataset.pl = pl[0]
      x.onclick = function () { st.printLayout = pl[0]; sync() }; $('qrcPl').appendChild(x)
    })

    function sync() {
      var f = st.format
      b.querySelectorAll('#qrcFmt button').forEach(function (x) { x.classList.toggle('on', x.dataset.f === f) })
      b.querySelectorAll('#qrcPre .qrc-chip').forEach(function (x) { x.classList.toggle('on', +x.dataset.n === st.size) })
      b.querySelectorAll('#qrcPl button').forEach(function (x) { x.classList.toggle('on', x.dataset.pl === st.printLayout) })
      $('qrcSz').value = st.size; $('qrcMm').value = st.mm; $('qrcQ').value = Math.round(st.quality * 100); $('qrcQv').textContent = Math.round(st.quality * 100) + '%'
      $('qrcSzBox').style.display = f === 'pdf' ? 'none' : ''
      $('qrcMmBox').style.display = f === 'pdf' ? '' : 'none'
      $('qrcPlTitleWrap').style.display = (f === 'pdf' && st.printLayout === 'single') ? '' : 'none'
      $('qrcMmWrap').style.display = 'none'
      $('qrcQBox').style.display = (f === 'jpg' || f === 'webp') ? '' : 'none'
      var tr = $('qrcTr'); tr.disabled = f === 'jpg' || f === 'pdf' || f === 'eps'; if (tr.disabled) { tr.checked = false; st.transparent = false } else tr.checked = st.transparent
      $('qrcNf').checked = st.noFrame; $('qrcName').value = st.name
      $('qrcNote').textContent = f === 'svg'
        ? 'Pure vector SVG preserves every custom frame, label, gradient, and module shape at infinite scale.'
        : f === 'svg-tiny'
        ? 'SVG Tiny 1.2 flattens filters & clip-paths for clean import into Adobe Illustrator and legacy vector editors.'
        : f === 'eps'
        ? 'Encapsulated PostScript (.eps) ready for print shops, Illustrator, CorelDraw, and InDesign.'
        : f === 'pdf'
        ? 'Generates a print-ready A4 PDF sheet with crop marks (Stickers/Labels) or fold guide (Table Tent).'
        : f === 'jpg' ? 'JPG flattens transparency onto a crisp white sheet.' : '2048px–4096px is recommended for flyers and signage.'
    }
    function opt() { return { format: st.format, size: st.size, mm: st.mm, quality: st.quality, transparent: st.transparent, noFrame: st.noFrame, name: st.name } }
    function prev() {
      clearTimeout(timer)
      timer = setTimeout(function () {
        renderCanvas(entry, { size: 440, transparent: st.transparent, noFrame: st.noFrame }).then(function (cv) {
          var pv = $('qrcPv'); if (pv) { pv.innerHTML = ''; pv.appendChild(cv) }
        }).catch(function () { var pv = $('qrcPv'); if (pv) pv.textContent = 'Preview unavailable' })
      }, 100)
    }
    $('qrcSz').oninput = function () { st.size = Math.max(128, Math.min(6000, parseInt(this.value, 10) || 1024)); b.querySelectorAll('#qrcPre .qrc-chip').forEach(function (x) { x.classList.toggle('on', +x.dataset.n === st.size) }) }
    $('qrcMm').oninput = function () { st.mm = Math.max(20, Math.min(190, parseInt(this.value, 10) || 80)) }
    $('qrcQ').oninput = function () { st.quality = this.value / 100; $('qrcQv').textContent = this.value + '%' }
    $('qrcTr').onchange = function () { st.transparent = this.checked; prev() }
    $('qrcNf').onchange = function () { st.noFrame = this.checked; prev() }
    $('qrcName').oninput = function () { st.name = this.value }
    $('qrcPlTitle').oninput = function () { st.printTitle = this.value }
    $('qrcGo').onclick = function () {
      var btn = this; btn.disabled = true; btn.textContent = 'Rendering…'
      store('col_qr_def_fmt', st.format); store('col_qr_def_sz', String(st.size))
      var p = st.format === 'pdf'
        ? downloadPrintSheet(entry, st.printLayout, st.printTitle || st.name, entry.shortUrl || '')
        : download(entry, opt())
      p.then(function (r) { btn.disabled = false; btn.textContent = 'Download'; if (r) say('Downloaded ' + st.format.toUpperCase(), 'green') })
        .catch(function () { btn.disabled = false; btn.textContent = 'Download' })
    }
    $('qrcCopy').onclick = function () { copy(entry, opt()) }
    $('qrcCopySvg').onclick = function () {
      renderSvg(entry, { size: st.size, transparent: st.transparent, noFrame: st.noFrame }).then(function (svgStr) {
        return navigator.clipboard.writeText(svgStr).then(function () { say('SVG markup copied to clipboard', 'green') })
      }).catch(function () { say('Could not copy SVG', '') })
    }
    sync(); prev()
    return ui
  }

  function openSaved(entry, cb) {
    cb = cb || {}
    var ui = shell('qrcSaved', 'Saved to ' + BRAND + ' Library'), b = ui.body, D = defaults()
    var link = entry.shortUrl || ''
    b.innerHTML = '<div class="qrc-b"><div class="qrc-pv" id="qrcPv2"></div><div class="qrc-f">' +
      '<div><span class="qrc-l">Title</span><div style="font:600 1.15rem var(--font-display,Newsreader,Georgia,serif)">' + esc((entry.advSettings && entry.advSettings.name) || entry.typeName || (BRAND + ' Code')) + '</div></div>' +
      (link ? '<div><span class="qrc-l">Dynamic Short Link (permanent across destination edits)</span><div class="qrc-url"><span style="flex:1">' + esc(link) + '</span><button class="qrc-btn" id="qrcCp" style="padding:6px 12px;min-height:34px">Copy</button></div></div>' : '') +
      '<div><span class="qrc-l">Quick Export</span><div class="qrc-seg" id="qrcQuick"></div></div>' +
      '<div class="qrc-note">Your custom frame, label typography, colors, and routing rules are saved together and ready for editing anytime.</div></div></div>' +
      '<div class="qrc-ft"><button class="qrc-btn" id="qrcKeep">Keep Editing</button><button class="qrc-btn pri" id="qrcDash">Open Library</button></div>'
    function $(i) { return b.querySelector('#' + i) }
    renderCanvas(entry, { size: 440 }).then(function (cv) { var pv = $('qrcPv2'); if (pv) pv.appendChild(cv) })
    ;[['png', 'PNG'], ['svg', 'SVG'], ['pdf', 'Print PDF']].forEach(function (a) {
      var x = document.createElement('button'); x.type = 'button'; x.textContent = a[1]
      x.onclick = function () { x.disabled = true; download(entry, { format: a[0], size: Math.max(D.size, 1024) }).then(function () { x.disabled = false }) }
      $('qrcQuick').appendChild(x)
    })
    var more = document.createElement('button'); more.type = 'button'; more.textContent = 'Print Sheets & Options…'; more.onclick = function () { ui.close(); openExport(entry) }; $('qrcQuick').appendChild(more)
    if ($('qrcCp')) $('qrcCp').onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { say('Dynamic link copied', 'green') }, function () { say('Copy failed', '') }) }
    $('qrcKeep').onclick = function () { ui.close(); if (cb.keep) cb.keep() }
    $('qrcDash').onclick = function () { ui.close(); if (cb.dashboard) cb.dashboard() }
    return ui
  }

  function thumb(entry, px) { return renderCanvas(entry, { size: px || 220 }).then(function (cv) { return cv.toDataURL('image/png') }) }

  /* ---------- Custom Theme-Matched Select Dropdowns ---------- */
  function closeAllDD(except) {
    document.querySelectorAll('.kqr-dd-wrap.open').forEach(function (w) {
      if (w === except) return
      w.classList.remove('open', 'flip-up')
      var b = w.querySelector('.kqr-dd-btn'); if (b) b.setAttribute('aria-expanded', 'false')
    })
  }
  function syncSelectEl(sel) {
    var wrap = sel._kqrWrap; if (!wrap) return
    var btn = wrap.querySelector('.kqr-dd-btn'), lbl = wrap.querySelector('.kqr-dd-lbl'), menu = wrap.querySelector('.kqr-dd-menu')
    var opts = Array.prototype.slice.call(sel.options || [])
    var chosen = opts[sel.selectedIndex] || opts[0]
    if (lbl) lbl.textContent = chosen ? chosen.textContent : ''
    if (btn) btn.disabled = !!sel.disabled
    var sig = opts.map(function (op) {
      return (op.disabled && op.hidden) ? '' : (op.value + '\x00' + op.textContent + '\x00' + (op.disabled ? '1' : '0'))
    }).join('\x01') + '#' + sel.selectedIndex
    if (menu && sel._kqrSig !== sig) {
      sel._kqrSig = sig
      menu.innerHTML = ''
      var frag = document.createDocumentFragment()
      opts.forEach(function (op, idx) {
        if (op.disabled && op.hidden) return
        var item = document.createElement('button')
        item.type = 'button'
        item.className = 'kqr-dd-opt' + (idx === sel.selectedIndex ? ' sel' : '')
        item.setAttribute('role', 'option')
        item.setAttribute('aria-selected', String(idx === sel.selectedIndex))
        if (op.disabled) item.disabled = true
        var sp = document.createElement('span'); sp.textContent = op.textContent
        item.appendChild(sp)
        if (idx === sel.selectedIndex) {
          var chk = document.createElement('span'); chk.className = 'kqr-dd-chk'; chk.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>'
          item.appendChild(chk)
        }
        item.onclick = function (ev) {
          ev.stopPropagation()
          sel.selectedIndex = idx
          sel.value = op.value
          syncSelectEl(sel)
          closeAllDD()
          sel.dispatchEvent(new Event('input', { bubbles: true }))
          sel.dispatchEvent(new Event('change', { bubbles: true }))
        }
        frag.appendChild(item)
      })
      menu.appendChild(frag)
    }
  }
  function enhanceSelects(root) {
    var scope = root || document
    if (!scope || !scope.querySelectorAll) return
    scope.querySelectorAll('select').forEach(function (sel) {
      if (sel.dataset.native === '1') return
      if (sel._kqrWrap) { syncSelectEl(sel); return }
      var wrap = document.createElement('div')
      wrap.className = 'kqr-dd-wrap'
      if (sel.style && sel.style.width) wrap.style.width = sel.style.width
      if (sel.style && sel.style.flex) wrap.style.flex = sel.style.flex
      if (sel.classList.contains('dl-sz')) wrap.classList.add('kqr-dd-compact')
      sel.parentNode.insertBefore(wrap, sel)
      wrap.appendChild(sel)
      sel.classList.add('kqr-native-hidden')
      sel.tabIndex = -1
      sel._kqrWrap = wrap
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'kqr-dd-btn'
      btn.setAttribute('aria-haspopup', 'listbox')
      btn.setAttribute('aria-expanded', 'false')
      if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'))
      btn.innerHTML = '<span class="kqr-dd-lbl"></span><svg class="kqr-dd-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>'
      var menu = document.createElement('div')
      menu.className = 'kqr-dd-menu'
      menu.setAttribute('role', 'listbox')
      btn.onclick = function (ev) {
        ev.stopPropagation()
        var isOpen = wrap.classList.contains('open')
        closeAllDD(isOpen ? null : wrap)
        if (!isOpen) {
          syncSelectEl(sel)
          wrap.classList.add('open')
          btn.setAttribute('aria-expanded', 'true')
          var rect = btn.getBoundingClientRect()
          wrap.classList.toggle('flip-up', rect.bottom + 240 > window.innerHeight && rect.top > 240)
          wrap.classList.toggle('align-right', rect.left + 220 > window.innerWidth && rect.right > 220)
          var activeOpt = menu.querySelector('.kqr-dd-opt.sel')
          if (activeOpt && activeOpt.scrollIntoView) activeOpt.scrollIntoView({ block: 'nearest' })
        }
      }
      btn.onkeydown = function (ev) {
        if (ev.key === 'Escape') closeAllDD()
        else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          ev.preventDefault()
          var dir = ev.key === 'ArrowDown' ? 1 : -1
          var next = Math.max(0, Math.min(sel.options.length - 1, sel.selectedIndex + dir))
          if (next !== sel.selectedIndex) {
            sel.selectedIndex = next
            syncSelectEl(sel)
            sel.dispatchEvent(new Event('change', { bubbles: true }))
          }
        }
      }
      wrap.appendChild(btn)
      wrap.appendChild(menu)
      sel.addEventListener('change', function () { syncSelectEl(sel) })
      syncSelectEl(sel)
    })
  }
  function syncSelects(root) {
    var scope = root || document
    if (!scope || !scope.querySelectorAll) return
    scope.querySelectorAll('select').forEach(function (sel) {
      if (sel._kqrWrap) syncSelectEl(sel)
      else enhanceSelects(sel.parentNode || document)
    })
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', function () { closeAllDD() })
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAllDD() })
    var bootSelects = function () {
      enhanceSelects(document)
      if (typeof MutationObserver === 'function' && document.body) {
        var pending = [], rafId = 0
        var flushSelects = function () {
          rafId = 0
          var list = pending.splice(0, pending.length)
          for (var i = 0; i < list.length; i++) {
            var nd = list[i]
            if (nd.isConnected) enhanceSelects(nd)
          }
        }
        var obs = new MutationObserver(function (muts) {
          for (var i = 0; i < muts.length; i++) {
            var added = muts[i].addedNodes
            for (var j = 0; j < added.length; j++) {
              var nd = added[j]
              if (!nd || nd.nodeType !== 1) continue
              var tn = nd.tagName
              if (tn === 'CANVAS' || tn === 'SVG' || tn === 'PATH' || tn === 'IMG') continue
              if (nd.classList && (nd.classList.contains('kqr-dd-wrap') || nd.classList.contains('kqr-dd-menu') || nd.classList.contains('kqr-dd-opt'))) continue
              if (tn === 'SELECT' || (nd.querySelector && nd.querySelector('select:not(.kqr-native-hidden)'))) {
                pending.push(nd)
              }
            }
          }
          if (pending.length && !rafId) {
            rafId = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame(flushSelects) : setTimeout(function () { flushSelects() }, 16)
          }
        })
        obs.observe(document.body, { childList: true, subtree: true })
      }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootSelects)
    else bootSelects()
  }

  global.QRC = {
    norm: norm, defaultsFor: defaultsFor, layout: layout, buildOps: buildOps, toSvg: toSvg, needsCustomQr: needsCustomQr,
    renderCanvas: renderCanvas, renderSvg: renderSvg, renderPrintSheetCanvas: renderPrintSheetCanvas,
    downloadPrintSheet: downloadPrintSheet, exportBlob: exportBlob, download: download, copy: copy,
    openExport: openExport, openSaved: openSaved, thumb: thumb, enhanceSelects: enhanceSelects, syncSelects: syncSelects,
    FRAME_DEF: FRAME_DEF, FONT_MAP: FONT_MAP
  }
})(typeof window !== 'undefined' ? window : globalThis)
