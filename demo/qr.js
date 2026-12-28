/* Gerador de QR code em JavaScript puro (modo byte, correção de erro nível M), sem bibliotecas externas.
   Segue o algoritmo de referência do QR Code (ISO/IEC 18004), na forma descrita pelo Project Nayuki (licença MIT).
   Uso: QR.svg("https://...", {px: 4}) → string <svg>; QR.matriz(texto) → array de linhas com true/false. */
"use strict";
const QR = (() => {
  const ECC = [-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28];
  const BLOCOS = [-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49];
  const bruto = v => { let r = (16*v + 128)*v + 64; if (v >= 2){ const n = Math.floor(v/7) + 2; r -= (25*n - 10)*n - 55; if (v >= 7) r -= 36; } return r; };
  const dados = v => Math.floor(bruto(v)/8) - ECC[v]*BLOCOS[v];
  const bit = (x, i) => ((x >>> i) & 1) !== 0;
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--){ z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; };
  function divisor(g){ const r = new Array(g).fill(0); r[g-1] = 1; let raiz = 1;
    for (let i = 0; i < g; i++){ for (let j = 0; j < r.length; j++){ r[j] = mul(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j+1]; } raiz = mul(raiz, 0x02); } return r; }
  function resto(d, div){ const r = new Array(div.length).fill(0);
    for (const b of d){ const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => r[i] ^= mul(c, f)); } return r; }
  function utf8(t){ return Array.from(new TextEncoder().encode(t)); }

  function matriz(texto){
    const bytes = utf8(texto); let v = 1;
    for (; v <= 40; v++){ const cc = v <= 9 ? 8 : 16; if (4 + cc + bytes.length*8 <= dados(v)*8) break; }
    if (v > 40) throw new Error("Texto grande demais para QR code");
    // fluxo de bits
    const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v <= 9 ? 8 : 16); bytes.forEach(b => put(b, 8));
    const cap = dados(v)*8; put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
    const cw = []; for (let i = 0; i < bits.length; i += 8){ let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i+j]; cw.push(b); }
    // blocos + correção de erro + intercalação
    const nb = BLOCOS[v], ecl = ECC[v], raw = Math.floor(bruto(v)/8), curtos = nb - raw % nb, lenCurto = Math.floor(raw/nb), div = divisor(ecl), bl = [];
    for (let i = 0, k = 0; i < nb; i++){ const d = cw.slice(k, k + lenCurto - ecl + (i < curtos ? 0 : 1)); k += d.length; const e = resto(d, div); if (i < curtos) d.push(0); bl.push(d.concat(e)); }
    const fin = []; for (let i = 0; i < bl[0].length; i++) for (let j = 0; j < bl.length; j++) if (i !== lenCurto - ecl || j >= curtos) fin.push(bl[j][i]);
    // desenho
    const n = v*4 + 17, m = Array.from({length:n}, () => new Array(n).fill(false)), fn = Array.from({length:n}, () => new Array(n).fill(false));
    const setF = (x, y, on) => { m[y][x] = on; fn[y][x] = true; };
    for (let i = 0; i < n; i++){ setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    const finder = (x, y) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++){ const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy; if (xx >= 0 && xx < n && yy >= 0 && yy < n) setF(xx, yy, d !== 2 && d !== 4); } };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    const al = (() => { if (v === 1) return []; const na = Math.floor(v/7) + 2, step = v === 32 ? 26 : Math.ceil((v*4 + 4)/(na*2 - 2))*2, r = [6]; for (let p = n - 7; r.length < na; p -= step) r.splice(1, 0, p); return r; })();
    al.forEach((ax, i) => al.forEach((ay, j) => { if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const formato = mask => { const d = (0 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((d << 10) | r) ^ 0x5412;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(b, i)); setF(8, 7, bit(b, 6)); setF(8, 8, bit(b, 7)); setF(7, 8, bit(b, 8)); for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(b, i));
      for (let i = 0; i < 8; i++) setF(n - 1 - i, 8, bit(b, i)); for (let i = 8; i < 15; i++) setF(8, n - 15 + i, bit(b, i)); setF(8, n - 8, true); };
    formato(0);
    if (v >= 7){ let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = (v << 12) | r;
      for (let i = 0; i < 18; i++){ const on = bit(b, i), a = n - 11 + i % 3, c = Math.floor(i/3); setF(a, c, on); setF(c, a, on); } }
    let i = 0;
    for (let dir = n - 1; dir >= 1; dir -= 2){ if (dir === 6) dir = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++){ const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? n - 1 - vert : vert;
        if (!fn[y][x] && i < fin.length*8){ m[y][x] = bit(fin[i >>> 3], 7 - (i & 7)); i++; } } }
    const inv = (k, x, y) => [ (x+y)%2===0, y%2===0, x%3===0, (x+y)%3===0, (Math.floor(x/3)+Math.floor(y/2))%2===0, x*y%2+x*y%3===0, (x*y%2+x*y%3)%2===0, ((x+y)%2+x*y%3)%2===0 ][k];
    const aplicar = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x] && inv(k, x, y)) m[y][x] = !m[y][x]; };
    const pena = () => { let p = 0, esc = 0;
      for (let y = 0; y < n; y++){ let run = 1; for (let x = 1; x <= n; x++){ if (x < n && m[y][x] === m[y][x-1]) run++; else { if (run >= 5) p += run - 2; run = 1; } } }
      for (let x = 0; x < n; x++){ let run = 1; for (let y = 1; y <= n; y++){ if (y < n && m[y][x] === m[y-1][x]) run++; else { if (run >= 5) p += run - 2; run = 1; } } }
      for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++){ const c = m[y][x]; if (c === m[y][x+1] && c === m[y+1][x] && c === m[y+1][x+1]) p += 3; }
      m.forEach(l => l.forEach(c => { if (c) esc++; })); p += Math.floor(Math.abs(esc*20 - n*n*10) / (n*n)) * 10; return p; };
    let melhor = 0, menor = Infinity;
    for (let k = 0; k < 8; k++){ aplicar(k); formato(k); const p = pena(); if (p < menor){ menor = p; melhor = k; } aplicar(k); }
    aplicar(melhor); formato(melhor);
    return m;
  }
  function svg(texto, o){ o = o || {}; const m = matriz(texto), b = o.borda == null ? 4 : o.borda, n = m.length + b*2; let d = "";
    m.forEach((l, y) => l.forEach((c, x) => { if (c) d += `M${x + b},${y + b}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"${o.tam ? ` width="${o.tam}" height="${o.tam}"` : ""}><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; }
  return {matriz, svg};
})();
if (typeof module !== "undefined") module.exports = QR;
