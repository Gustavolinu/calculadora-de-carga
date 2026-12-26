// Lê o texto digitado ou colado: "Fox 0,4, Ares 0,05" ou o bloco completo com GRUPO, FAZENDA, CARGA...
// Regra da casa: o que for ambíguo volta em `duvidas`, nunca é adivinhado. Sem tela e sem rede.
(function (raiz) {
  'use strict';
  const limpo = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  const chave = (t) => limpo(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const CAMPOS = { grupo: 'grupo', fazenda: 'fazenda', talhao: 'talhao', os: 'os', carga: 'carga', vazao: 'vazao', area: 'area' };
  const NOMES = { carga: 'Carga', vazao: 'Vazão', area: 'Área' };
  const LITRO = /^(l|lt|lts|litro|litros)$/, QUILO = /^(kg|kgs|quilo|quilos|kilo|kilos)$/, OUTRA = /^(ml|g|gr|grs|mg|grama|gramas|%|cc|gal)$/;
  const RESERVADOS = /^(grupo|fazenda|talhao|os|carga|vazao|area|calda|agua|produtos?)$/;
  const FICHA_NUM = /^(\d+(?:[.,]\d+)?)([a-z%]*)$/;

  const unidade = (t) => { const k = chave(t).replace(/\/(ha|hectare)$/, '').replace(/\.$/, ''); return LITRO.test(k) ? 'L' : QUILO.test(k) ? 'kg' : OUTRA.test(k) ? 'x' : null; };

  // "0,40" → "0,4". Devolve null quando o ponto pode ser milhar ou decimal.
  function dose(t) {
    if (/^[1-9]\d{0,2}\.\d{3}$/.test(t)) return null;
    let [i, d] = t.replace('.', ',').split(',');
    i = i.replace(/^0+(?=\d)/, ''); d = (d || '').replace(/0+$/, '');
    return d ? i + ',' + d : i;
  }

  // Número do cabeçalho, com ou sem unidade e ponto de milhar.
  function medida(campo, valor) {
    const m = limpo(valor).match(/^(\d[\d.,]*)\s*(.*)$/), un = { carga: /^(l|litros?)?$/, vazao: /^((l|litros?)(\/ha)?)?$/, area: /^(ha|hectares?)?$/ }[campo];
    if (!m || !un.test(chave(m[2]))) return null;
    let n = m[1];
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) {
      if (campo !== 'carga' && !n.includes(',')) return null;            // 1.190 ha: milhar ou decimal?
      n = n.replace(/\./g, '');
    } else if (/^\d+\.\d+$/.test(n)) n = n.replace('.', ',');
    if (!/^\d+(,\d+)?$/.test(n)) return null;
    let [i, d] = n.split(',');
    i = i.replace(/^0+(?=\d)/, ''); d = (d || '').replace(/0+$/, '');
    const cabe = campo === 'carga' ? !d && i.length <= 4 : campo === 'vazao' ? d.length <= 2 && (i + d).length <= 3 : d.length <= 2 && i.length <= 4;
    return cabe && Number(i + '.' + (d || 0)) > 0 ? (d ? i + ',' + d : i) : null;
  }

  function lerTrecho(trecho, salvos, itens, duvidas) {
    const bruto = limpo(trecho);
    const duvida = (motivo) => duvidas.push({ texto: bruto, motivo });
    const fichas = bruto.replace(/\((\s*\d[^)]*)\)/g, ' $1 ').replace(/[=:](?=\s|\d|$)/g, ' ').split(/\s+/).filter(Boolean);
    const salvo = (partes) => salvos.find((p) => chave(p.n) === chave(partes.join(' ')));
    const num = (f) => f && chave(f).replace(/\.$/, '').replace(/\/(ha|hectare)$/, '').match(FICHA_NUM);
    const ehDose = (f) => { const m = num(f); return m && (!m[2] || unidade(m[2])) ? m : null; };
    const achados = [];
    let nome = [];
    for (let i = 0; i < fichas.length; i++) {
      const m = ehDose(fichas[i]);
      if (!m) { nome.push(fichas[i]); continue; }
      let j = i + 1, u = m[2] ? unidade(m[2]) : null;
      if (!u && j < fichas.length && unidade(fichas[j])) u = unidade(fichas[j++]);
      while (j < fichas.length && /^(\/|por|ha|\/ha|hectare)$/.test(chave(fichas[j]))) j++;
      const resto = fichas.slice(j);
      if (resto.length && !u && ehDose(resto[0])) { nome.push(fichas[i]); continue; }     // "Nutri Mag 2 0,2": o 2 é do nome
      if (resto.length && !u && !/[.,]/.test(m[1])) {
        // Número inteiro no meio, sem unidade: só aceito se um nome já salvo resolver.
        const ate = resto.findIndex(ehDose), completo = ate < 0 ? null : salvo([...nome, fichas[i], ...resto.slice(0, ate)]);
        if (completo) { nome.push(fichas[i]); continue; }
        if (!salvo(nome)) return duvida('Não sei se o ' + m[1] + ' é dose ou parte do nome. Coloque um produto por linha');
      }
      achados.push({ nome, valor: m[1], u, inteiro: !u && !/[.,]/.test(m[1]) });
      nome = []; i = j - 1;
    }
    if (nome.length === 1 && /^[.\-–]$/.test(nome[0])) nome = [];
    if (!achados.length) return duvida('Sem dose');
    if (nome.length) return duvida(unidade(nome[0]) === 'x' ? 'Só L ou kg por ha' : 'Não entendi "' + nome.join(' ') + '"');
    const prontos = [];
    for (let k = 0; k < achados.length; k++) {
      const a = achados[k];
      if (k && a.nome.length > 1 && /^(e|\+)$/i.test(a.nome[0])) a.nome.shift();
      while (a.nome.length && /^[-–.•]+$/.test(a.nome[a.nome.length - 1])) a.nome.pop();
      const n = limpo(a.nome.join(' ')).replace(/\s*[-–:=]+$/, '');
      if (!/[a-z]/i.test(chave(n))) return duvida('Sem nome do produto');
      if (RESERVADOS.test(chave(n))) return duvida('Escreva com dois-pontos, como "OS: 123"');
      if (a.u === 'x') return duvida('Só L ou kg por ha');
      if (n.length > 40) return duvida('Nome comprido demais');
      if (a.inteiro && salvo([n, a.valor])) return duvida('Falta a dose de ' + salvo([n, a.valor]).n);
      const d = dose(a.valor);
      if (d === null) return duvida('Escreva a dose com vírgula, sem ponto');
      if (!(Number(d.replace(',', '.')) > 0) || d.length > 7) return duvida('Dose inválida');
      const s = salvos.find((p) => chave(p.n) === chave(n));
      // Unidade só vem do texto ou do produto salvo. Se as duas discordam, pergunta.
      prontos.push({ n: s ? s.n : n, d, u: a.u && s && a.u !== s.u ? null : a.u || (s ? s.u : null), novo: !s });
    }
    for (const p of prontos) {
      if (itens.some((x) => chave(x.n) === chave(p.n))) duvidas.push({ texto: p.n + ' ' + p.d, motivo: 'Produto repetido' });
      else itens.push(p);
    }
  }

  // Vírgula entre dois números colados é decimal; as outras separam produtos.
  // (Sem lookbehind na expressão: iPhones com iOS antigo não aceitam.)
  const partir = (linha) => linha.replace(/(\d),(?=\d)/g, '$1\u0001').split(/[;,]/).map((t) => limpo(t.replace(/\u0001/g, ','))).filter(Boolean);

  function ler(texto, salvos) {
    const r = { cabecalho: false, campos: {}, itens: [], duvidas: [] };
    const linhas = String(texto || '').replace(/[\u200b-\u200f\ufe0f\u2060]/g, '').replace(/\u00a0/g, ' ').split(/\r?\n/)
      .map((l) => limpo(l.replace(/[*_`]+/g, ' ')).replace(/^(?:[•▪●·>]|[-–](?=\s))\s*/u, '')).filter(Boolean);
    if (linhas.some((l) => /━━|^\W*(cada voo|[uú]ltimo voo)/iu.test(l))) {
      r.duvidas.push({ texto: 'Receita pronta', motivo: 'Este texto já traz quantidades por voo. Cole o texto com a dose por ha' });
      return r;
    }
    linhas.forEach((l) => {
      const m = l.match(/^([^:\d]{2,10}?)\s*:\s*(.*)$/), k = m && chave(m[1]);
      if (k === 'produtos' || k === 'produto') { if (m[2]) partir(m[2]).forEach((t) => lerTrecho(t, salvos, r.itens, r.duvidas)); return; }
      if (k === 'produtos' || chave(l) === 'produtos') return;
      if (!m || !Object.prototype.hasOwnProperty.call(CAMPOS, k)) { partir(l).forEach((t) => lerTrecho(t, salvos, r.itens, r.duvidas)); return; }
      const c = CAMPOS[k], v = limpo(m[2]);
      r.cabecalho = true;
      if (!v) return;
      if (r.campos[c] !== undefined) { r.duvidas.push({ texto: l, motivo: 'Informação repetida' }); return; }
      if (NOMES[c]) {
        const n = medida(c, v);
        if (n === null) r.duvidas.push({ texto: l, motivo: 'Não entendi este número de ' + NOMES[c].toLowerCase() }); else r.campos[c] = n;
      } else if (v.length > 40) r.duvidas.push({ texto: l, motivo: 'Texto comprido demais' });
      else r.campos[c] = v;
    });
    return r;
  }

  /* ---------- cópia de segurança ---------- */
  const texto = (v, max) => (typeof v === 'string' ? limpo(v).slice(0, max || 40) : '');
  const itensOk = (l) => Array.isArray(l) ? l.filter((p) => p && texto(p.n) && (p.u === 'L' || p.u === 'kg')).map((p) => ({ n: texto(p.n), d: texto(p.d, 7), u: p.u })) : [];
  const fazerCopia = (D, agora) => JSON.stringify({ tipo: 'calculadora-carga', versao: 1, feita: agora, fazendas: D.fazendas, talhoes: D.talhoes, os: D.os, produtos: D.produtos, historico: D.historico });

  // Junta a cópia com o que já está no aparelho. Nunca apaga nem troca o que existe. `valida` confere cada conta.
  function juntarCopia(D, conteudo, valida) {
    let c;
    try { c = JSON.parse(String(conteudo).replace(/^\ufeff/, '')); } catch (e) { return null; }
    if (!c || c.tipo !== 'calculadora-carga' || c.versao !== 1) return null;
    const lista = (l) => (Array.isArray(l) ? l.filter((x) => x && typeof x === 'object') : []);
    const N = JSON.parse(JSON.stringify(D)), novos = { historico: 0, listas: 0 };
    const por = (alvo, x, igual) => { if (x.n && !alvo.some(igual)) { alvo.push(x); novos.listas++; } };
    lista(c.fazendas).forEach((f) => {
      const x = { n: texto(f.n), g: texto(f.g) }, ja = N.fazendas.find((y) => chave(y.n) === chave(x.n));
      if (ja) { if (!ja.g) ja.g = x.g; } else por(N.fazendas, x, () => false);
    });
    const dona = (f) => { const y = N.fazendas.find((z) => chave(z.n) === chave(texto(f))); return y ? y.n : ''; };
    ['talhoes', 'os'].forEach((k) => lista(c[k]).forEach((t) => { const x = { n: texto(t.n), f: dona(t.f) }; por(N[k], x, (y) => chave(y.n) === chave(x.n) && y.f === x.f); }));
    itensOk(c.produtos).forEach((p) => por(N.produtos, { n: p.n, u: p.u }, (y) => chave(y.n) === chave(p.n)));
    N.produtos.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'));
    lista(c.historico).forEach((h) => {
      const k = h.conta || {}, id = String(h.id || '');
      if (!/^[a-z0-9]{6,24}$/.test(id) || !(h.quando > 0) || N.historico.some((y) => y.id === id)) return;
      const conta = { carga: texto(k.carga, 7), vazao: texto(k.vazao, 7), area: texto(k.area, 7), div: ['quebrado', 'mais1', 'mais2'].includes(k.div) ? k.div : 'iguais', fazenda: texto(k.fazenda), grupo: texto(k.grupo), talhao: texto(k.talhao), os: texto(k.os), itens: itensOk(k.itens) };
      if (!valida(conta)) return;
      N.historico.push({ id, quando: Number(h.quando), conta }); novos.historico++;
    });
    N.historico.sort((a, b) => b.quando - a.quando);
    return { dados: N, novos };
  }

  const api = { limpo, chave, ler, fazerCopia, juntarCopia };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Leitor = api;
})(typeof self !== 'undefined' ? self : this);
