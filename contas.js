// Contas da calculadora de carga. Sem tela e sem rede: roda no app e nos testes.
(function (raiz) {
  'use strict';

  const numero = (texto) => {
    const t = String(texto == null ? '' : texto).trim().replace(',', '.');
    return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
  };
  // A soma minúscula evita que 0,005 vire 0,00 por causa do ponto flutuante.
  const fmt = (v, min) => (v + 1e-9).toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: 2 });
  const n2 = (v) => fmt(v, 2);
  const curto = (v) => fmt(v, 0);

  // Divisões na ordem em que aparecem. 'mais1' e 'mais2' são cargas iguais e menores, com 1 e 2 voos além do mínimo.
  const DIVISOES = ['iguais', 'quebrado', 'mais1', 'mais2'];
  const nomeDivisao = (k, d) => k === 'quebrado' ? 'Cheio + último quebrado' : k === 'mais1' ? 'Cargas iguais, 1 voo a mais' : k === 'mais2' ? 'Cargas iguais, 2 voos a mais' : d.iguais[0].voos > 1 ? 'Cargas iguais' : 'Voo único';

  // Devolve as divisões possíveis; 'quebrado' é nulo quando não sobra um último voo menor.
  function dividir(carga, vazao, area) {
    if (!(carga > 0 && vazao > 0 && area > 0)) return null;
    const total = area * vazao;
    const voos = Math.ceil(total / carga - 1e-9);
    const haCheio = carga / vazao;
    const haUltimo = area - (voos - 1) * haCheio;
    const bloco = (q, ha) => ({ voos: q, ha, calda: ha * vazao });
    const iguais = (q) => [bloco(q, area / q)];
    const r = { iguais: iguais(voos), quebrado: null, mais1: iguais(voos + 1), mais2: iguais(voos + 2) };
    if (voos > 1 && haCheio - haUltimo > 1e-6) r.quebrado = [bloco(voos - 1, haCheio), bloco(1, haUltimo)];
    return r;
  }

  const somaLiquidos = (itens) => itens.reduce((s, p) => s + (p.u === 'L' ? numero(p.d) : 0), 0);

  // Lista o que falta para a receita sair. Vazia = pode calcular.
  function pendencias(c) {
    const f = [];
    if (!(numero(c.carga) > 0)) f.push('Informe a carga');
    if (!(numero(c.vazao) > 0)) f.push('Informe a vazão');
    if (!(numero(c.area) > 0)) f.push('Informe a área');
    if (f.length) return f;
    if (!c.div) f.push('Escolha a divisão dos voos');
    if (!c.itens.length) f.push('Adicione os produtos');
    c.itens.forEach((p) => { if (!(numero(p.d) > 0)) f.push('Informe a dose de ' + p.n); });
    if (!f.length && somaLiquidos(c.itens) > numero(c.vazao) + 1e-9) f.push('Os produtos líquidos passam da calda. Confira as doses');
    return f;
  }

  // Blocos da receita: líquido entra na calda e desconta da água; pó não desconta.
  function receita(c) {
    const d = dividir(numero(c.carga), numero(c.vazao), numero(c.area));
    const liquidos = somaLiquidos(c.itens);
    const blocos = (DIVISOES.includes(c.div) && d[c.div]) || d.iguais;
    return blocos.map((b) => ({
      ...b,
      agua: b.calda - b.ha * liquidos,
      produtos: c.itens.map((p) => ({ n: p.n, u: p.u, d: numero(p.d).toLocaleString('pt-BR', { maximumFractionDigits: 6 }), q: numero(p.d) * b.ha }))
    }));
  }

  const plural = (q) => q + (q > 1 ? ' voos' : ' voo');
  const bloco = (b) => plural(b.voos) + ' de ' + curto(b.ha) + ' ha (' + curto(b.calda) + ' L)';

  // Texto do WhatsApp, no modelo aprovado em 23/12/2026; a dose por ha entre parênteses entrou em 24/12/2026.
  function mensagem(c) {
    const b = receita(c);
    const linha = '━━━━━━━━━━━━━━';
    const t = [];
    const local = [c.grupo, c.fazenda].filter(Boolean).join(' · ').toUpperCase();
    if (local) t.push('🏢 ' + local);
    if (c.os) t.push('📄 OS ' + c.os);
    if (c.talhao) t.push('📍 ' + c.talhao);
    if (t.length) t.push('');
    t.push('🌾 ' + curto(numero(c.area)) + ' ha', '💦 ' + curto(numero(c.vazao)) + ' L/ha');
    if (b.length === 1) t.push('✈️ ' + plural(b[0].voos) + (b[0].voos > 1 ? ' iguais' : '') + ' (' + n2(b[0].ha) + ' ha)');
    else t.push('✈️ ' + b[0].voos + (b[0].voos > 1 ? ' voos cheios' : ' voo cheio') + ' (' + n2(b[0].ha) + ' ha)', '✈️ 1 último voo (' + n2(b[1].ha) + ' ha)');
    b.forEach((x, i) => {
      const titulo = i ? 'ÚLTIMO VOO' : b.length > 1 ? 'CADA VOO CHEIO' : 'CADA VOO';
      const calda = n2(x.calda), agua = n2(x.agua);
      t.push('', linha, '🛩️ ' + titulo, '', '🛢️ Calda: ' + calda + ' L', '💧 Água: ' + ' '.repeat(Math.max(0, calda.length - agua.length + 1)) + agua + ' L');
      t.push('', linha, '🧪 PRODUTOS');
      x.produtos.forEach((p) => t.push('', '▪️ ' + p.n + ' (' + p.d + ')', '    ' + n2(p.q) + ' ' + p.u));
    });
    return t.join('\n');
  }

  const api = { numero, n2, curto, plural, bloco, DIVISOES, nomeDivisao, dividir, pendencias, receita, mensagem };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Contas = api;
})(typeof self !== 'undefined' ? self : this);
