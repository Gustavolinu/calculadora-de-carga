// Lê receituário ou ordem de serviço (PDF, print ou foto) dentro do aparelho. Nada sai pela rede.
// `extrair` transforma as linhas lidas em produtos e doses; `ler` abre o arquivo. O que não fica provado volta com certo:false.
(function (raiz) {
  'use strict';
  const limpo = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  const chave = (t) => limpo(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const NUM = '\\d[\\d.,]*\\d|\\d';

  // "1.190,38" → 1190.38. NaN quando a escrita não é um número brasileiro inteiro.
  function numero(t) {
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) || /^\d+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
    return NaN;
  }
  const escrito = (n, casas) => String(Number(n.toFixed(casas))).replace('.', ',');
  const unidade = (t) => { const k = chave(t).replace(/[^a-z]/g, ''); return /^(l|lt|litros?)$/.test(k) ? 'L' : /^(kg|quilos?)$/.test(k) ? 'kg' : null; };
  const bate = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= 0.006 + b * 0.0002;
  const nomeLimpo = (t) => limpo(limpo(t).replace(/_/g, ' ').replace(/^[^\p{L}\d]+/u, '').replace(/[\s+|=—–:;,.\-]+$/, ''));

  // Tabela com um produto por coluna: nomes em cima, uma linha só de doses embaixo.
  function porColunas(linhas) {
    const itens = [];
    linhas.forEach((l, i) => {
      const v = (l.p || []).filter((w) => !/^[|\[\]_.\-—]+$/.test(w.t));
      if (v.length < 2 || !v.every((w) => /^\d{1,2},\d{1,4}$/.test(w.t))) return;
      const alto = Math.max(...v.map((w) => w.y1 - w.y0)), topo = Math.min(...v.map((w) => w.y0));
      const nomes = v.map(() => []);
      linhas.slice(0, i).forEach((c) => (c.p || []).forEach((w) => {
        if (w.y1 > topo + alto / 2 || w.y0 < topo - alto * 6.5 || !/[\p{L}\d]/u.test(w.t)) return;
        const meio = (w.x0 + w.x1) / 2, k = v.findIndex((x) => meio <= x.x1 + alto * 0.7);
        if (k >= 0) nomes[k].push(w);
      }));
      v.forEach((w, k) => {
        const n = nomeLimpo(nomes[k].sort((a, b) => (Math.abs(a.y0 - b.y0) > alto * 0.6 ? a.y0 - b.y0 : a.x0 - b.x0)).map((x) => x.t).join(' '));
        itens.push({ n, d: numero(w.t), u: null, q: NaN });
      });
    });
    return itens;
  }

  // paginas: [{ foto: bool, linhas: [{ t: texto, p: [{t,x0,x1,y0,y1}] }] }]
  function extrair(paginas) {
    const foto = paginas.some((p) => p.foto), todas = [].concat(...paginas.map((p) => p.linhas)), textos = todas.map((l) => limpo(l.t));
    const areas = [], vazoes = [], os = [], itens = [], voos = [], tabela = [];
    let dentro = false, previsao = false, receita = null, m;
    const pega = (l, exp) => { const r = l.match(new RegExp(exp, 'i')); return r ? r[1] : null; };
    const por = (alvo, v) => { if (v > 0 && v < 10000 && !alvo.includes(v)) alvo.push(v); };
    for (const l of textos) {
      let v;
      if ((v = pega(l, '[ÁA]rea\\s*(?:da Opera\\S+|\\(ha\\)|total)?\\s*:\\s*(' + NUM + ')(?:\\s|$)'))) por(areas, numero(v));
      if ((v = pega(l, 'Vaz[ãa]o\\s*(?:\\([^)]{1,6}\\))?\\s*:?\\s*(' + NUM + ')(?:\\s|$)')) || (v = pega(l, '^Calda\\s*:?\\s*(' + NUM + ')\\s*(?:L|Litros)\\s*/\\s*ha'))) por(vazoes, numero(v));
      if ((m = l.match(/(?:^|\s)OS\s*(?:n[º°o.]*)?\s*[-–—:]\s*(\d{3,8})(?:\s|$)/i)) && !os.includes(m[1])) os.push(m[1]);
      if ((m = l.match(new RegExp('Tanque.*?:\\s*(\\d{1,3})\\s.*?\\(L\\)\\s*:?\\s*(' + NUM + ')\\s.*Extra.*\\(L\\)\\s*:?\\s*(' + NUM + ')', 'i')))) voos.push(numero(m[1]) * numero(m[2]) + numero(m[3]));

      // Receituário agronômico: Produto, Dose e Quantidade em linhas próprias.
      if ((m = l.match(/^Produto\s*:\s*(.{2,})$/i))) { receita = { n: nomeLimpo(m[1].replace(/\(.*/, '')), d: NaN, u: null, q: NaN }; continue; }
      if (receita && /^Dose\b/i.test(l)) {
        m = l.match(new RegExp('^Dose\\s*:?\\s*(' + NUM + ')\\s*(\\S+?)\\s*/\\s*ha(?:\\s|$)', 'i'));
        if (m) { receita.d = numero(m[1]); receita.lida = m[1]; receita.u = unidade(m[2]); receita.fora = !receita.u && /^(ml|g|gr|mg)$/i.test(m[2]); }
        itens.push(receita); continue;
      }
      if (receita && (m = l.match(new RegExp('^Quantidade\\s*:?\\s*(' + NUM + ')\\s*(\\S*)', 'i')))) { if (unidade(m[2]) === receita.u) receita.q = numero(m[1]); receita = null; continue; }

      // Ordem de serviço: um produto por linha, com unidade, quantidade prevista e dose.
      if (/Previs[ãa]o Lavoura/i.test(l) || /Tanque.*Caixa.*:/i.test(l)) { dentro = false; previsao = true; continue; }
      if (/Retirar do Estoque/i.test(l) || (/Produto/i.test(l) && /Dose/i.test(l))) { dentro = true; previsao = false; continue; }
      if (previsao) {
        m = l.match(new RegExp('^(.+?) (' + NUM + ') (\\S{1,3}) (' + NUM + ')(?: (\\S{1,3}))?(?: \\D{0,3})?$'));
        if (m && /\p{L}{3}/u.test(m[1]) && !/:/.test(l)) tabela.push({ n: chave(nomeLimpo(m[1])), u: unidade(m[3]) || unidade(m[5]) });
        continue;
      }
      // Segunda página da ordem: a lista de produtos continua sem repetir o título.
      const solto = new RegExp('^\\W*\\d{6,7}\\W* .+ (?:L|KG) (?:' + NUM + ') (?:' + NUM + ')(?: \\D{0,4})?$').test(l);
      if ((!dentro && !solto) || /Q[tu]de|Apli\.?:|Ret\.?:|^\W*\d{1,2}\s*[-–—]\s*\D|Opera[çc]|P[áa]gina|powered|SAFRA|Guia de|Ordem|OS\s*[-–—]/i.test(l)) continue;
      m = l.match(new RegExp('(?:^|\\s)\\D{0,3}\\d{5,7}\\W* (.+?) (\\S{1,3}) (' + NUM + ') (' + NUM + ')(?: \\D{0,4})?$'));
      if (m) itens.push({ n: nomeLimpo(m[1]), u: unidade(m[2]), q: numero(m[3]), d: numero(m[4]), lida: m[4] });
      else if (/\d{5}/.test(l) && /\p{L}{3}/u.test(l)) {
        const n = nomeLimpo(l.replace(/^.*?\d{5,7}\S*\s/, '').replace(/\s\S{1,3}(\s+[^\p{L}]*\d[\d.,\s]*)?$/u, ''));
        itens.push({ n, u: null, q: NaN, d: NaN });
      }
    }
    if (!itens.length) itens.push(...porColunas(todas));

    const area = areas.length === 1 ? areas[0] : 0, vazao = vazoes.length === 1 && vazoes[0] <= 100 ? vazoes[0] : 0;
    const vistos = [], repetidos = [], provadas = areas.filter((a) => itens.some((i) => bate(i.d * a, i.q)));
    for (const i of itens) {
      if (!i.u) { const t = tabela.find((x) => x.n === chave(i.n) && x.u); if (t && !i.fora) i.u = t.u; }
      i.certo = areas.some((a) => bate(i.d * a, i.q));
      if (!i.certo && i.lida && i.q > 0) {
        // Vírgula perdida na foto ("0250"): a conta do próprio documento mostra a dose, mas a pessoa confirma.
        const a = provadas.find((x) => { const s = (i.q / x).toFixed(4); return Number(s) > 0 && s.replace(/\D/g, '').replace(/^0+|0+$/g, '') === i.lida.replace(/\D/g, '').replace(/^0+|0+$/g, ''); });
        if (a) i.d = Number((i.q / a).toFixed(4)); else if (!/,/.test(i.lida)) i.d = NaN;
      }
      if (!(i.d > 0 && i.d < 100)) { i.d = NaN; i.certo = false; }
      const igual = vistos.find((x) => chave(x.n) === chave(i.n) && i.n);
      if (igual) { if (igual.d === i.d && igual.u === i.u) igual.certo = igual.certo && i.certo; else { igual.certo = false; repetidos.push(i); } } else vistos.push(i);
    }
    const provada = area > 0 && vistos.some((i) => i.certo);
    return {
      foto, area: area ? escrito(area, 2) : '', vazao: vazao ? escrito(vazao, 2) : '', os: os.length === 1 ? os[0] : '',
      areaCerta: area > 0 && (!foto || provada), vazaoCerta: vazao > 0 && (!foto || (area > 0 && voos.some((v) => Math.abs(v - area * vazao) <= 1))), osCerta: !foto,
      variasOrdens: os.length > 1 || areas.length > 1, esperados: Math.max(tabela.length, vistos.length),
      itens: vistos.concat(repetidos).map((i) => ({ n: i.n.slice(0, 40).trim(), d: i.d > 0 ? escrito(i.d, 4) : '', u: i.u, certo: !!i.certo, repetido: repetidos.includes(i) }))
    };
  }

  /* ---------- parte que só roda no navegador ---------- */
  const PASTA = 'leitura/', GAVETA = 'leitura-1', PDF = ['pdf.js', 'pdf.worker.js'], FOTO = ['tesseract.js', 'tesseract.worker.js', 'tesseract.core.js', 'por.traineddata.gz'];
  // Os leitores somam uns 7 MB. Ficam numa gaveta à parte para não baixar de novo a cada versão do app.
  async function pedaco(nome) {
    const url = new URL(PASTA + nome, document.baseURI).href;
    let c = null;
    try { c = await caches.open(GAVETA); const r = await c.match(url); if (r) return r; } catch (e) { /* sem gaveta: usa a rede */ }
    let r;
    try { r = await fetch(url); } catch (e) { r = null; }
    if (!r || !r.ok) throw Object.assign(new Error('sem leitor'), { leitor: true });
    if (c) await c.put(url, r.clone()).catch(() => {});
    return r;
  }
  async function guardarLeitores() { for (const n of PDF.concat(FOTO)) await pedaco(n); }
  const emUrl = (partes, tipo) => URL.createObjectURL(new Blob(partes, { type: tipo || 'text/javascript' }));

  let pdfjs = null;
  async function abrirPdf(dados) {
    if (!pdfjs) {
      const [a, b] = await Promise.all(PDF.map((n) => pedaco(n).then((r) => r.text())));
      const x = await import(emUrl([a]));
      x.GlobalWorkerOptions.workerPort = new Worker(emUrl([b]), { type: 'module' });
      pdfjs = x;
    }
    return pdfjs.getDocument({ data: dados, isEvalSupported: false }).promise;
  }
  function linhasDoPdf(conteudo) {
    const l = [];
    for (const i of conteudo.items) {
      if (!i.str || !i.str.trim()) continue;
      const x0 = i.transform[4], y = -i.transform[5], alto = i.height || 8;
      let g = l.find((k) => Math.abs(k.y - y) < 3);
      if (!g) l.push(g = { y, p: [] });
      g.p.push({ t: limpo(i.str), x0, x1: x0 + i.width, y0: y - alto, y1: y });
    }
    return l.sort((a, b) => a.y - b.y).map((g) => { g.p.sort((a, b) => a.x0 - b.x0); return { t: g.p.map((w) => w.t).join(' '), p: g.p }; });
  }

  let leitorFoto = null;
  async function abrirLeitorFoto() {
    if (leitorFoto) return leitorFoto;
    const [tela, trabalho, nucleo, lingua] = await Promise.all(FOTO.map((n) => pedaco(n).then((r) => r.blob())));
    if (!raiz.Tesseract) await new Promise((ok, erro) => { const s = document.createElement('script'); s.src = emUrl([tela]); s.onload = ok; s.onerror = erro; document.head.append(s); });
    const idioma = emUrl([lingua], 'application/octet-stream');
    // Tudo num arquivo só: o trabalho em segundo plano não depende de buscar nada na rede.
    const junto = emUrl(['const busca=self.fetch.bind(self);self.fetch=(u,o)=>String(u).endsWith(".traineddata.gz")?busca("' + idioma + '"):busca(u,o);\n', nucleo, '\n;', trabalho]);
    const t = await raiz.Tesseract.createWorker('por', 1, { workerPath: junto, workerBlobURL: false, corePath: 'nucleo.js', langPath: 'lingua', cacheMethod: 'none' });
    await t.setParameters({ tessedit_pageseg_mode: '6' });
    return (leitorFoto = t);
  }

  // Clareia sombras e apaga as linhas da tabela, que atrapalham a leitura dos números.
  function preparar(g, W, H) {
    const img = g.getImageData(0, 0, W, H), d = img.data, cinza = new Uint8ClampedArray(W * H);
    for (let i = 0, j = 0; j < cinza.length; i += 4, j++) cinza[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    const B = 32, w = Math.ceil(W / B), h = Math.ceil(H / B), papel = new Float32Array(w * h), hist = new Uint16Array(256);
    for (let by = 0; by < h; by++) for (let bx = 0; bx < w; bx++) {
      hist.fill(0); let n = 0;
      for (let y = by * B; y < Math.min(H, by * B + B); y += 2) for (let x = bx * B; x < Math.min(W, bx * B + B); x += 2) { hist[cinza[y * W + x]]++; n++; }
      let s = 0, v = 255; for (; v > 0; v--) { s += hist[v]; if (s > n * 0.2) break; }
      papel[by * w + bx] = Math.max(40, v);
    }
    const fundo = (x, y) => {
      const fx = Math.min(w - 1, Math.max(0, x / B - 0.5)), fy = Math.min(h - 1, Math.max(0, y / B - 0.5)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), a = fx - x0, b = fy - y0;
      return (papel[y0 * w + x0] * (1 - a) + papel[y0 * w + x1] * a) * (1 - b) + (papel[y1 * w + x0] * (1 - a) + papel[y1 * w + x1] * a) * b;
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = cinza[y * W + x] / fundo(x, y); cinza[y * W + x] = c > 0.93 ? 255 : Math.max(0, (c - 0.2) * 349); }
    const tira = new Uint8Array(W * H), LH = Math.round(W * 0.065), LV = Math.round(W * 0.038);
    for (let y = 0; y < H; y++) for (let x = 0, s = -1; x <= W; x++) {
      const p = x < W && cinza[y * W + x] < 140;
      if (p) { if (s < 0) s = x; } else if (s >= 0) { if (x - s >= LH) for (let k = Math.max(0, y - 3); k <= Math.min(H - 1, y + 3); k++) tira.fill(1, k * W + s, k * W + x); s = -1; }
    }
    for (let x = 0; x < W; x++) for (let y = 0, s = -1; y <= H; y++) {
      const p = y < H && cinza[y * W + x] < 140;
      if (p) { if (s < 0) s = y; } else if (s >= 0) { if (y - s >= LV) for (let k = s; k < y; k++) for (let c = Math.max(0, x - 3); c <= Math.min(W - 1, x + 3); c++) tira[k * W + c] = 1; s = -1; }
    }
    for (let i = 0, j = 0; j < cinza.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = tira[j] ? 255 : cinza[j]; d[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  }
  async function linhasDaImagem(fonte, larg, alt, pinta) {
    const e = Math.min(1.4, 3000 / Math.max(larg, alt)), tela = document.createElement('canvas');
    const W = tela.width = Math.round(larg * e), H = tela.height = Math.round(alt * e), g = tela.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
    if (pinta) await pinta(g, e); else g.drawImage(fonte, 0, 0, W, H);
    preparar(g, W, H);
    const t = await abrirLeitorFoto(), r = await t.recognize(tela, { rotateAuto: true }, { text: false, blocks: true });
    tela.width = tela.height = 0;                                        // devolve a memória no iPhone
    const l = [];
    (r.data.blocks || []).forEach((b) => b.paragraphs.forEach((p) => p.lines.forEach((k) => {
      const ws = k.words.map((x) => ({ t: limpo(x.text), x0: x.bbox.x0, x1: x.bbox.x1, y0: x.bbox.y0, y1: x.bbox.y1 })).filter((x) => x.t);
      if (ws.length) l.push({ t: ws.map((x) => x.t).join(' '), p: ws });
    })));
    return l;
  }
  const ehPdf = async (a) => a.type === 'application/pdf' || /^%PDF/.test(await a.slice(0, 5).text());
  function abrirImagem(a) {
    return new Promise((ok, erro) => { const i = new Image(), u = URL.createObjectURL(a); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 60000); }; i.onerror = () => { URL.revokeObjectURL(u); erro(new Error('imagem')); }; i.src = u; });
  }

  // arquivos: File[]. andamento(texto) informa a tela. parou() interrompe entre as páginas.
  async function ler(arquivos, andamento, parou) {
    const paginas = [];
    try {
      for (const a of arquivos) {
        if (parou()) return null;
        if (await ehPdf(a)) {
          andamento('Abrindo o PDF');
          const doc = await abrirPdf(await a.arrayBuffer()), textos = [], semTexto = [];
          for (let k = 1; k <= doc.numPages && k <= 30; k++) {
            const pg = await doc.getPage(k), l = linhasDoPdf(await pg.getTextContent());
            if (l.length > 3) textos.push({ foto: false, linhas: l }); else semTexto.push(k);
          }
          if (textos.length && extrair(textos).itens.length) paginas.push(...textos);
          else for (const k of semTexto.slice(0, 4)) {
            if (parou()) break;
            andamento('Lendo a página ' + k);
            const pg = await doc.getPage(k), v = pg.getViewport({ scale: 1 }), f = 1600 / Math.max(v.width, v.height);
            paginas.push({ foto: true, linhas: await linhasDaImagem(null, v.width * f, v.height * f, (g, e) => pg.render({ canvasContext: g, canvas: g.canvas, viewport: pg.getViewport({ scale: f * e }) }).promise) });
          }
          await doc.loadingTask.destroy();
        } else {
          andamento(arquivos.length > 1 ? 'Lendo a imagem ' + (arquivos.indexOf(a) + 1) + ' de ' + arquivos.length : 'Lendo a imagem');
          const i = await abrirImagem(a);
          paginas.push({ foto: true, linhas: await linhasDaImagem(i, i.naturalWidth, i.naturalHeight) });
        }
      }
    } finally {
      if (leitorFoto) { const t = leitorFoto; leitorFoto = null; t.terminate().catch(() => {}); }
    }
    return parou() ? null : extrair(paginas);
  }

  const api = { extrair, ler, guardarLeitores };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Documento = api;
})(typeof self !== 'undefined' ? self : this);
