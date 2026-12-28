(function () {
  'use strict';
  const C = window.Contas, L = window.Leitor, R = window.Documento;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const { limpo, chave } = L;
  const tablet = matchMedia('(min-width:740px) and (min-height:600px)');

  /* ---------- dados guardados no aparelho ---------- */
  const GAVETA = 'calculadora-carga.v1';
  const conta = () => ({ carga: '', vazao: '', area: '', div: null, fazenda: '', grupo: '', talhao: '', os: '', itens: [] });
  const inicial = () => ({ conta: conta(), campo: 'carga', fazendas: [], talhoes: [], os: [], produtos: [], historico: [], excluida: '', copia: 0 });
  let D = inicial(), semGravar = false;
  function carregar() {
    try { D = Object.assign(inicial(), JSON.parse(localStorage.getItem(GAVETA)) || {}); D.conta = Object.assign(conta(), D.conta); }
    catch (e) { semGravar = true; }
  }
  function guardar() {
    try { localStorage.setItem(GAVETA, JSON.stringify(D)); semGravar = false; return true; }
    catch (e) { if (!semGravar) avisar('Este aparelho não está guardando os dados'); semGravar = true; return false; }
  }

  /* ---------- estado só da tela ---------- */
  let aba = 'calculo', novoNumero = true, ordenar = false, folha = null, aberta = null, buscaHist = '', rascunho = '', baixar = null;
  const CAMPOS = { carga: ['Carga', 'L', 4, 0], vazao: ['Vazão', 'L/ha', 3, 2], area: ['Área', 'ha', 6, 2] };
  const ICONE = {
    calculo: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.1M12 12h.1M16 12h.1M8 16h.1M12 16h.1M16 16h.1"/>',
    produtos: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9"/>',
    receita: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>',
    historico: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    apagar: '<path d="M9 5h12v14H9l-6-7zM12 9l6 6M18 9l-6 6"/>',
    local: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    sobe: '<path d="M6 15l6-6 6 6"/>', desce: '<path d="M6 9l6 6 6-6"/>', x: '<path d="M7 7l10 10M17 7L7 17"/>'
  };
  const svg = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONE[n] + '</svg>';
  const seta = '<span class="seta" aria-hidden="true">›</span>';
  let relogio;
  function avisar(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('on'); clearTimeout(relogio); relogio = setTimeout(() => a.classList.remove('on'), 2600); }

  /* ---------- peças ---------- */
  const nomeLocal = (c) => [c.grupo, c.fazenda].filter(Boolean).join(' · ');
  const detalhe = (c) => [c.os && 'OS ' + c.os, c.talhao].filter(Boolean).join(' · ');
  const divisao = () => C.dividir(C.numero(D.conta.carga), C.numero(D.conta.vazao), C.numero(D.conta.area));
  const escolhida = (d) => (!d || !D.conta.div ? null : C.DIVISOES.includes(D.conta.div) && d[D.conta.div] ? D.conta.div : 'iguais');

  function pLocal() {
    const c = D.conta;
    const falta = !c.fazenda ? 'Fica salvo no histórico' : !c.talhao ? 'Falta o talhão' : '';
    return '<button class="local marca-local' + (falta ? ' falta' : '') + '" data-a="local" id="b-local">' + svg('local') + '<span>' + (esc(nomeLocal(c)) || 'Informe a fazenda e o talhão') + '<small>' + [detalhe(c) && esc(detalhe(c)), falta].filter(Boolean).join(' · ') + '</small></span>' + seta + '</button>';
  }
  const localPendente = () => (D.conta.fazenda && D.conta.talhao ? '' : pLocal());        // lembrete nas telas seguintes
  function visor(k) {
    const [nome, un, dig] = CAMPOS[k], v = D.conta[k], fundo = '8'.repeat(k === 'vazao' ? Math.max(2, v.replace(',', '').length) : dig);
    return '<button data-a="campo" data-v="' + k + '" class="' + (D.campo === k ? 'ativo' : '') + '" aria-label="' + nome + ': ' + (v || 'vazio') + ' ' + un + '"><span>' + nome + '<small>' + un + '</small></span><b data-g="' + fundo + '">' + v.replace(',', '.<i></i>') + '</b></button>';
  }
  function pCalc() {
    const t = (n) => '<button data-a="tecla" data-v="' + n + '"' + (n === '0' ? ' class="zero"' : '') + '>' + n + '</button>';
    return '<section class="calc"><div class="marca"><h1>Calculadora de carga</h1><button data-a="colar">Colar</button><button data-a="nova">Nova</button></div><div class="lcd">' + Object.keys(CAMPOS).map(visor).join('') + '</div><div class="teclas">' +
      '789'.split('').map(t).join('') + '<button class="apaga" data-a="tecla" data-v="apaga" aria-label="Apagar último número">' + svg('apagar') + '</button>' +
      '456'.split('').map(t).join('') + '<button class="limpa" data-a="tecla" data-v="C" aria-label="Limpar campo">C</button>' +
      '123'.split('').map(t).join('') + '<button class="prox" data-a="tecla" data-v="prox">Próximo</button>' + t('0') + '<button data-a="tecla" data-v="," aria-label="Vírgula">,</button></div></section>';
  }
  function pDivisao() {
    const d = divisao();
    if (!d) return '<p class="vazio">Preencha carga, vazão e área para ver a divisão dos voos.</p>' + (tablet.matches || temConta() ? '' : botaoEnviar);
    const op = (k) => '<button class="op' + (escolhida(d) === k ? ' sel' : '') + '" data-a="div" data-v="' + k + '" aria-pressed="' + (escolhida(d) === k) + '"><span><strong>' + C.nomeDivisao(k, d) + '</strong>' +
      d[k].map((b) => '<p><span>' + C.plural(b.voos) + '</span><b>' + C.n2(b.calda) + ' L</b><span>' + C.n2(b.ha) + ' ha</span></p>').join('') + '</span>' + seta + '</button>';
    return '<h3>Toque na divisão</h3><div class="ops">' + C.DIVISOES.filter((k) => d[k]).map(op).join('') + '</div>';
  }
  const botaoEnviar = '<label class="novo arq envia"><span>Enviar receituário</span><small>PDF, print ou foto da ordem</small><input type="file" data-envia accept="image/*,application/pdf" multiple aria-label="Enviar receituário: PDF, print ou foto da ordem"></label>';
  function pItem(p, i) {
    const n = D.conta.itens.length;
    if (ordenar) return '<div class="lin"><span>' + esc(p.n) + '</span><div class="mov"><button data-a="sobe" data-v="' + i + '" aria-label="Subir ' + esc(p.n) + '"' + (i ? '' : ' disabled') + '>' + svg('sobe') + '</button><button data-a="desce" data-v="' + i + '" aria-label="Descer ' + esc(p.n) + '"' + (i < n - 1 ? '' : ' disabled') + '>' + svg('desce') + '</button><button class="tira" data-a="tira" data-v="' + i + '" aria-label="Tirar ' + esc(p.n) + '">' + svg('x') + '</button></div></div>';
    const u = (x) => '<button data-a="un" data-i="' + i + '" data-v="' + x + '" class="' + (p.u === x ? 'sel' : '') + '" aria-pressed="' + (p.u === x) + '">' + x + '</button>';
    return '<div class="lin"><span>' + esc(p.n) + '</span><input class="dose" id="dose-' + i + '" data-dose="' + i + '" inputmode="decimal" autocomplete="off" aria-label="Dose por ha de ' + esc(p.n) + '" placeholder="0,0" value="' + esc(p.d) + '"><div class="un">' + u('L') + u('kg') + '</div></div>';
  }
  function pLista(colunas) {
    const it = D.conta.itens;
    if (!it.length) return '<p class="vazio">Digite nome e dose, na ordem em que quer ver na receita. Exemplo: Fox 0,4</p>';
    if (!colunas) return (ordenar ? '' : '<div class="lin leg"><span>Produto</span><span>Dose por ha</span></div>') + it.map(pItem).join('');
    const m = Math.ceil(it.length / 2), h = it.map(pItem);
    return '<div class="grade"><div>' + h.slice(0, m).join('') + '</div><div>' + h.slice(m).join('') + '</div></div>';
  }
  const botaoOrdem = () => (D.conta.itens.length ? '<button class="edita" data-a="ordem">' + (ordenar ? 'Pronto' : 'Editar ordem') + '</button>' : '');
  const botaoReceita = '<div class="pe"><button class="acao" data-a="receita">Ver receita</button></div>';

  function pReceita(c) {
    const b = C.receita(c);
    let h = '<div class="local"><span>' + (esc(nomeLocal(c)) || 'Sem fazenda') + '<small>' + esc(detalhe(c)) + '</small></span><span class="dir">' + C.curto(C.numero(c.area)) + ' ha<small>' + C.curto(C.numero(c.vazao)) + ' L/ha</small></span></div>';
    if (b.length === 1) {
      const x = b[0];
      h += '<p class="voo"><b>Cada voo</b> · ' + C.plural(x.voos) + (x.voos > 1 ? ' iguais' : '') + ' de ' + C.n2(x.ha) + ' ha</p><div class="tanque"><div><span>Calda</span><b>' + C.n2(x.calda) + ' L</b></div><div><span>Água</span><b>' + C.n2(x.agua) + ' L</b></div></div><table><tbody>' +
        x.produtos.map((p) => '<tr><td>' + esc(p.n) + '</td><td>' + C.n2(p.q) + ' ' + p.u + '</td></tr>').join('') + '</tbody></table>';
    } else {
      const lin = (n, f, cl) => '<tr' + (cl ? ' class="forte"' : '') + '><td>' + n + '</td><td>' + f(b[0]) + '</td><td>' + f(b[1]) + '</td></tr>';
      h += '<table><thead><tr><th></th><th>' + C.plural(b[0].voos) + '<br>' + C.n2(b[0].ha) + ' ha</th><th>Último<br>' + C.n2(b[1].ha) + ' ha</th></tr></thead><tbody>' +
        lin('Calda', (x) => C.n2(x.calda) + ' L', 1) + lin('Água', (x) => C.n2(x.agua) + ' L', 1) +
        c.itens.map((p, i) => lin(esc(p.n), (x) => C.n2(x.produtos[i].q) + ' ' + p.u)).join('') + '</tbody></table>';
    }
    return h;
  }

  /* ---------- telas ---------- */
  const TELAS = {
    calculo() {
      if (!tablet.matches) return '<div class="pagina">' + pCalc() + '<div class="corpo" style="padding-top:12px">' + pLocal() + pDivisao() + '</div></div>';
      return '<div class="duplo"><div class="lado esq">' + pLocal() + pCalc() + '</div><div class="lado dir2">' + pDivisao() +
        '<div class="faixa"><h2>Produtos <small style="font-weight:400;font-size:14px;color:var(--fraco)">dose por ha</small></h2><div>' + botaoOrdem() + '<button class="novo" data-a="produtos">+ Digitar ou colar</button></div></div>' + botaoEnviar + pLista(true) + botaoReceita + '</div></div>';
    },
    produtos() {
      const d = divisao(), k = escolhida(d);
      const r = !k ? '<span>Divisão ainda não escolhida</span>' : '<span>' + C.nomeDivisao(k, d) + '</span><b>' + d[k].map(C.bloco).join('<br>') + '</b>';
      return '<div class="pagina"><header class="cab"><h1>Produtos</h1>' + botaoOrdem() + '</header><div class="corpo">' + localPendente() + '<div class="resumo">' + r + '</div><button class="novo" data-a="produtos">+ Digitar ou colar</button>' + botaoEnviar + pLista(false) + botaoReceita + '</div></div>';
    },
    receita() {
      const f = C.pendencias(D.conta);
      const corpo = f.length ? '<div class="vazio">Falta para a receita sair:<ul>' + f.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul></div>'
        : localPendente() + pReceita(D.conta) + '<div class="pe"><button class="acao wa" data-a="copiar">Copiar para o WhatsApp</button></div>';
      return '<div class="pagina"><header class="cab estreita"><h1>Receita</h1></header><div class="corpo estreita">' + corpo + '</div></div>';
    },
    historico() {
      const h = aberta && D.historico.find((x) => x.id === aberta);
      if (h) return '<div class="pagina"><header class="cab estreita"><button data-a="volta">‹ Voltar</button><h1>' + data(h.quando) + '</h1><button data-a="excluir" data-v="' + h.id + '" style="color:var(--erro)">Excluir</button></header><div class="corpo estreita">' + pReceita(h.conta) + '<div class="pe"><button class="acao wa" data-a="copiar" data-v="' + h.id + '">Copiar para o WhatsApp</button></div></div></div>';
      return '<div class="pagina"><header class="cab estreita"><h1>Histórico</h1></header><div class="corpo estreita"><input class="busca" id="busca-hist" type="search" placeholder="Buscar fazenda, OS ou talhão" aria-label="Buscar no histórico" autocomplete="off" value="' + esc(buscaHist) + '"><button class="resumo linha" data-a="copia"><span>Cópia de segurança</span><b>' + (D.copia ? 'Feita em ' + data(D.copia) : 'Nunca feita') + ' ›</b></button><div id="lista-hist">' + pHist() + '</div></div></div>';
    }
  };
  const data = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  function pHist() {
    if (!D.historico.length) return '<p class="vazio">Todo cálculo que chegar à receita fica guardado aqui.</p>';
    const q = chave(buscaHist), l = D.historico.filter((h) => !q || chave(nomeLocal(h.conta) + ' OS ' + h.conta.os + ' ' + h.conta.talhao).includes(q));
    if (!l.length) return '<p class="vazio">Nada encontrado.</p>';
    let dia = '';
    return l.map((h) => {
      const c = h.conta, b = C.receita(c), d = data(h.quando), t = d === dia ? '' : '<h3 class="dia">' + d + '</h3>'; dia = d;
      return t + '<div class="hist"><button class="abre" data-a="abre" data-v="' + h.id + '"><b>' + (esc(nomeLocal(c)) || 'Sem fazenda') + '</b><small>' + esc(detalhe(c)) + '</small><small class="med">' + C.curto(C.numero(c.area)) + ' ha · ' + b.map(C.bloco).join(' + ') + '</small></button><div class="acoes"><button class="copia" data-a="copiar" data-v="' + h.id + '">Copiar</button><button class="copia exclui" data-a="excluir" data-v="' + h.id + '">Excluir</button></div></div>';
    }).join('');
  }

  function desenhar(topo) {
    if (tablet.matches && aba === 'produtos') aba = 'calculo';
    if (aba === 'receita') registrar();
    const t = $('#tela'), y = t.scrollTop;
    t.innerHTML = TELAS[aba]();
    t.scrollTop = topo ? 0 : y;
    $('#abas').innerHTML = [['calculo', 'Cálculo'], ['produtos', 'Produtos'], ['receita', 'Receita'], ['historico', 'Histórico']].filter((x) => !(tablet.matches && x[0] === 'produtos'))
      .map((x) => '<button data-a="aba" data-v="' + x[0] + '" class="' + (aba === x[0] ? 'sel' : '') + '"' + (aba === x[0] ? ' aria-current="page"' : '') + '>' + svg(x[0]) + x[1] + '</button>').join('');
  }
  function ir(a) { aba = a; ordenar = false; aberta = null; desenhar(true); }

  /* ---------- histórico: cada receita diferente entra uma vez ---------- */
  function registrar() {
    if (C.pendencias(D.conta).length) return;
    const c = JSON.parse(JSON.stringify(D.conta));
    c.div = escolhida(divisao());
    const igual = JSON.stringify(c);
    if (igual === D.excluida) return;               // excluída pelo piloto: não volta só por abrir a Receita de novo
    const i = D.historico.findIndex((h) => JSON.stringify(h.conta) === igual && data(h.quando) === data(Date.now()));
    if (i >= 0) return;
    // Mesma conta salva há pouco sem fazenda, talhão ou OS: completa o registro em vez de criar outro.
    const LOCAL = ['fazenda', 'grupo', 'talhao', 'os'], semLocal = (x) => JSON.stringify({ ...x, fazenda: '', grupo: '', talhao: '', os: '' });
    const h = D.historico.find((x) => data(x.quando) === data(Date.now()) && semLocal(x.conta) === semLocal(c) && LOCAL.every((k) => !x.conta[k] || x.conta[k] === c[k]));
    if (h) { h.conta = c; return guardar(); }
    D.historico.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), quando: Date.now(), conta: c });
    guardar();
  }

  /* ---------- teclado da calculadora ---------- */
  function tecla(v) {
    const k = D.campo, [, , dig, casas] = CAMPOS[k];
    let t = D.conta[k];
    if (v === 'prox') { const l = Object.keys(CAMPOS); D.campo = l[(l.indexOf(k) + 1) % 3]; novoNumero = true; }
    else if (v === 'C') { D.conta[k] = ''; novoNumero = false; }
    else if (v === 'apaga') { D.conta[k] = t.slice(0, -1); novoNumero = false; }
    else {
      if (novoNumero) t = '';
      novoNumero = false;
      if (v === ',') { if (casas && !t.includes(',')) t = (t || '0') + ','; }
      else {
        if (t === '0') t = '';
        const [int, dec] = t.split(',');
        const cabe = dec === undefined ? int.length < dig - (k === 'area' ? casas : 0) : dec.length < casas && (int + dec).length < dig;
        if (cabe) t += v;
      }
      D.conta[k] = t;
    }
    guardar(); desenhar();
  }

  /* ---------- folhas ---------- */
  function abrirFolha(f) { folha = f; $('#aviso').classList.remove('on'); desenharFolha(); const c = $('.folha'); if (c) c.focus({ preventScroll: true }); }
  function fecharFolha() { if (folha && folha.fotos) folha.fotos.forEach((u) => URL.revokeObjectURL(u)); folha = null; $('#folha').innerHTML = ''; desenhar(); }
  function moldura(titulo, corpo, editar, fechar) {
    return '<div class="fundo" data-a="fora"><div class="folha" role="dialog" aria-modal="true" aria-label="' + titulo + '" tabindex="-1" style="outline:0"><header><h2>' + titulo + '</h2><div>' + (editar ? '<button data-a="editar">' + (folha.editar ? 'Voltar' : 'Editar lista') + '</button>' : '') + (folha.tipo === 'texto' && !folha.editar && rascunho.trim() ? '<button data-a="limpatexto">Limpar</button>' : '') + (editar === undefined ? '' : '<button data-a="fecha">' + (fechar || 'Pronto') + '</button>') + '</div></header>' + corpo + '</div></div>';
  }
  function fichas(tipo, titulo, lista, atual, botao) {
    const f = folha.novo === tipo ? '<form class="entra" data-novo="' + tipo + '"><input class="busca" id="novo-' + tipo + '" autocomplete="off" autocapitalize="characters" maxlength="40" aria-label="' + titulo + '" placeholder="' + titulo + '"><button>Salvar</button></form>' : folha.editar ? '' : '<button class="mais" data-a="mais" data-v="' + tipo + '">' + botao + '</button>';
    return '<h3>' + titulo + '</h3><div class="fichas">' + lista.map((n) => folha.editar ? '<button class="tira" data-a="esquece" data-t="' + tipo + '" data-v="' + esc(n) + '" aria-label="Apagar ' + esc(n) + ' da lista">' + esc(n) + ' ×</button>'
      : '<button class="' + (n === atual ? 'sel' : '') + '" data-a="escolhe" data-t="' + tipo + '" data-v="' + esc(n) + '" aria-pressed="' + (n === atual) + '">' + esc(n) + '</button>').join('') + f + '</div>';
  }
  const daFazenda = (l) => l.filter((x) => x.f === D.conta.fazenda).map((x) => x.n);
  function desenharFolha() {
    const c = D.conta, alvo = $('#folha'), y = $('.folha') ? $('.folha').scrollTop : 0;
    if (folha.tipo === 'local') {
      alvo.innerHTML = moldura('Local', fichas('fazenda', 'Fazenda', D.fazendas.map((x) => x.n), c.fazenda, '+ Nova') +
        (c.fazenda && !folha.editar ? '<h3>Grupo (em branco se não tiver certeza)</h3><input class="busca" id="grupo" autocomplete="off" maxlength="40" aria-label="Grupo" value="' + esc(c.grupo) + '">' : '') +
        fichas('talhao', 'Talhão', daFazenda(D.talhoes), c.talhao, '+ Novo') + fichas('os', 'OS', daFazenda(D.os), c.os, '+ Nova'), D.fazendas.length + D.talhoes.length + D.os.length > 0);
    } else if (folha.tipo === 'texto') {
      alvo.innerHTML = moldura('Digitar ou colar', (folha.editar ? '' : '<textarea id="texto" rows="4" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" aria-label="Produtos e doses por ha" placeholder="Fox 0,4&#10;Ares 0,05&#10;Clorpirifos 1,0">' + esc(rascunho) + '</textarea>') + '<div id="leitura">' + pLeitura() + '</div>', D.produtos.length > 0 && (folha.editar || !rascunho.trim()), 'Fechar');
    } else if (folha.tipo === 'documento') {
      alvo.innerHTML = moldura(folha.itens ? 'Conferir receituário' : 'Enviar receituário', pDocumento(), false, 'Fechar');
    } else if (folha.tipo === 'copia') {
      alvo.innerHTML = moldura('Cópia de segurança', '<p class="fala">O arquivo leva o histórico e as listas. Guarde no iCloud ou envie para o outro aparelho.</p><button class="acao" data-a="salvarcopia">Salvar cópia</button><label class="acao neutra arq">Recuperar de um arquivo<input type="file" id="arquivo" accept=".txt,.json,text/plain,application/json"></label><p class="fala">Recuperar junta com o que já está aqui. Nada é apagado.</p>', false);
    } else {
      alvo.innerHTML = moldura(folha.titulo, '<p style="line-height:1.5">' + folha.texto + '</p><div class="duas"><button class="acao neutra" data-a="fecha">Cancelar</button><button class="acao ' + (folha.classe || '') + '" data-a="confirma">' + folha.sim + '</button></div>');
    }
    $('.folha').scrollTop = y;
  }

  /* ---------- campo único: digitar ou colar ---------- */
  function leitura() {
    const r = L.ler(rascunho, D.produtos);
    r.itens.forEach((p) => { if (!p.u) { p.pergunta = true; p.u = folha.un[chave(p.n)] || null; } });
    r.faltam = r.duvidas.length + r.itens.filter((p) => !p.u).length;
    return r;
  }
  // Pedaço de nome que está sendo digitado no fim do campo, para sugerir os produtos salvos.
  function pedaco() { const m = rascunho.match(/(?:^|[\n;]|,(?!\d))[ \t]*([^\n;,]*)$/); return m && !/\s\d/.test(m[1]) ? m[1] : ''; }
  function pLeitura() {
    if (folha.editar) return D.produtos.map((p) => '<button class="item" data-a="esquece" data-t="produto" data-v="' + esc(p.n) + '"><span>' + esc(p.n) + '</span><b class="tira">Apagar</b></button>').join('');
    if (!rascunho.trim()) {
      return D.produtos.length ? '<h3>Produtos salvos</h3><div class="fichas">' + D.produtos.map((p) => '<button data-a="usa" data-v="' + esc(p.n) + '">' + esc(p.n) + '</button>').join('') + '</div>'
        : '<p class="vazio">Um produto por linha, ou separados por vírgula. Também dá para colar aqui o texto da conversa de cálculos.</p>';
    }
    const r = leitura(), q = chave(pedaco()), c = r.campos;
    const sug = q ? D.produtos.filter((p) => chave(p.n).includes(q) && chave(p.n) !== q).slice(0, 6) : [];
    let h = !sug.length ? '' : '<div class="fichas sug">' + sug.map((p) => '<button data-a="usa" data-v="' + esc(p.n) + '">' + esc(p.n) + '</button>').join('') + '</div>';
    if (r.cabecalho) {
      const nums = [c.carga && c.carga + ' L', c.vazao && c.vazao + ' L/ha', c.area && c.area + ' ha'].filter(Boolean).join(' · ');
      h += '<div class="resumo bloco"><b>' + (esc(nomeLocal(c)) || 'Sem fazenda') + '</b><span>' + esc(detalhe(c)) + '</span><span>' + esc(nums) + '</span></div>' + (temConta() ? '<p class="fala">Substitui a conta que está aberta.</p>' : '');
    }
    h += r.itens.map((p) => {
      const ja = !r.cabecalho && D.conta.itens.find((x) => chave(x.n) === chave(p.n));
      const u = (x) => '<button data-a="unlida" data-i="' + esc(chave(p.n)) + '" data-v="' + x + '" class="' + (p.u === x ? 'sel' : '') + '" aria-pressed="' + (p.u === x) + '">' + x + '</button>';
      return '<div class="lin' + (p.u ? '' : ' marca-un') + '"><span>' + esc(p.n) + (p.u ? '' : '<small>É L ou kg?</small>') + (ja && ja.d && ja.d !== p.d ? '<small>Troca a dose ' + esc(ja.d) + '</small>' : '') + '</span><b>' + esc(p.d) + '</b>' + (p.pergunta ? '<div class="un">' + u('L') + u('kg') + '</div>' : '<span class="fixa">' + p.u + '/ha</span>') + '</div>';
    }).join('');
    const escrevendo = limpo(pedaco());
    h += r.duvidas.map((d, i) => '<div class="lin duvida' + (i === r.duvidas.length - 1 && d.texto === escrevendo && /dose/.test(d.motivo) ? ' escrevendo' : '') + '"><span><b>' + esc(d.texto) + '</b><small>' + esc(d.motivo) + '</small></span></div>').join('');
    const n = r.itens.length;
    return h + '<div class="pe"><button class="acao" data-a="usatexto"' + (r.faltam || !(n || r.cabecalho) ? ' disabled' : '') + '>' + (r.faltam ? 'Confira ' + (r.faltam > 1 ? 'os ' + r.faltam + ' marcados' : 'o marcado') : r.cabecalho ? 'Preencher a calculadora' : 'Usar ' + (n > 1 ? 'estes ' + n + ' produtos' : 'este produto')) + '</button></div>';
  }
  const temConta = () => { const c = D.conta; return !!(c.carga || c.vazao || c.area || c.itens.length || c.fazenda); };
  function escreverTexto(t, foco) { rascunho = t; desenharFolha(); const x = $('#texto'); if (x && foco) { x.focus(); x.setSelectionRange(t.length, t.length); } }
  // Põe na conta aberta e na lista de produtos salvos. Produto que já está na conta só troca a dose.
  function juntarProdutos(itens) {
    itens.forEach((p) => {
      const s = D.produtos.find((x) => chave(x.n) === chave(p.n)), ja = D.conta.itens.find((x) => chave(x.n) === chave(p.n));
      if (s) s.u = p.u; else D.produtos.push({ n: p.n, u: p.u });
      if (ja) Object.assign(ja, p); else D.conta.itens.push(p);
    });
    D.produtos.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'));
  }
  function usarTexto() {
    const r = leitura();
    if (r.faltam || !(r.itens.length || r.cabecalho)) return;
    const itens = r.itens.map((p) => ({ n: p.n, d: p.d, u: p.u }));
    if (r.cabecalho) {
      const c = D.conta = conta(), v = r.campos;
      ['carga', 'vazao', 'area'].forEach((k) => { c[k] = v[k] || ''; });
      if (v.fazenda) salvarNovo('fazenda', v.fazenda);
      if (v.talhao) salvarNovo('talhao', v.talhao);
      if (v.os) salvarNovo('os', v.os);
      if (v.grupo) { c.grupo = v.grupo; const f = D.fazendas.find((x) => x.n === c.fazenda); if (f && !f.g) f.g = v.grupo; }
      juntarProdutos(itens);
      D.campo = ['carga', 'vazao', 'area'].find((k) => !c[k]) || 'carga'; novoNumero = true; aba = 'calculo'; aberta = null;
    } else juntarProdutos(itens);
    rascunho = ''; ordenar = false; guardar(); fecharFolha();
    if (r.cabecalho) $('#tela').scrollTop = 0;
  }

  /* ---------- receituário ou ordem em PDF, print ou foto ---------- */
  const valida = (d) => /^\d{1,2}(,\d{1,4})?$/.test(d) && C.numero(d) > 0;
  const COMPARE = 'Compare com o documento';
  const falta = (p, lista) => (!limpo(p.n) ? 'Escreva o nome' : lista.some((x) => x !== p && chave(x.n) === chave(p.n)) ? 'Produto repetido' : !valida(p.d) ? 'Escreva a dose por ha' : !p.u ? 'É L ou kg?' : !p.certo ? COMPARE : '');
  const DADOS = { os: ['OS', ''], area: ['Área', ' ha'], vazao: ['Vazão', ' L/ha'] };
  async function enviar(arquivos) {
    const f = { tipo: 'documento', texto: 'Abrindo o arquivo', fotos: [] };
    abrirFolha(f);
    const parou = () => folha !== f;
    let r = null, erro = '', relogioLeitura;
    try {
      r = await Promise.race([R.ler(arquivos, (t) => { if (!parou()) { f.texto = t; desenharFolha(); } }, parou), new Promise((_, nao) => { relogioLeitura = setTimeout(() => nao(new Error('demorou')), 150000); })]);
      if (r && !r.itens.length) erro = 'Não encontrei produtos com dose impressa. Dose escrita à mão não é lida. Se for foto, tente mais de perto, reta e com boa luz.';
    } catch (e) {
      erro = e && e.leitor ? 'Falta baixar o leitor. Abra o app uma vez com internet, espere um minuto e tente de novo. Depois disso funciona sem sinal.' : 'Não consegui ler este arquivo. Tente outra foto ou o PDF original.';
    }
    clearTimeout(relogioLeitura);
    if (parou()) return;
    if (erro) { f.erro = erro; return desenharFolha(); }
    f.fotos = r.foto ? arquivos.filter((a) => a.type.startsWith('image/')).map((a) => URL.createObjectURL(a)) : [];
    f.foto = r.foto; f.esperados = r.esperados; f.varias = r.variasOrdens; f.troca = false;
    f.itens = r.itens.map((p) => {
      const s = D.produtos.find((x) => chave(x.n) === chave(p.n));
      return { n: s ? s.n : p.n, d: p.d, u: p.u && s && p.u !== s.u ? null : p.u || (s ? s.u : null), certo: p.certo };
    });
    // Só entra sozinho o que o documento prova e a calculadora ainda não tem.
    f.dados = Object.keys(DADOS).filter((k) => r[k] && r[k] !== D.conta[k]).map((k) => ({ k, v: r[k], certo: r[k + 'Certa'], usa: r[k + 'Certa'] && !D.conta[k] }));
    desenharFolha();
  }
  function pDocumento() {
    if (folha.erro) return '<p class="fala">' + folha.erro + '</p><label class="acao arq"><span>Enviar outro</span><input type="file" data-envia accept="image/*,application/pdf" multiple aria-label="Enviar outro arquivo"></label>';
    if (!folha.itens) return '<div class="lendo" role="status"><i></i><b>' + folha.texto + '</b><small>O arquivo não sai do aparelho</small></div>';
    const l = folha.itens, n = l.length, tem = D.conta.itens.length, un = (p, i, x) => '<button data-a="docun" data-i="' + i + '" data-v="' + x + '" class="' + (p.u === x ? 'sel' : '') + '" aria-pressed="' + (p.u === x) + '">' + x + '</button>';
    let h = folha.fotos.length ? '<details class="papel"><summary>Ver o documento</summary><div>' + folha.fotos.map((u) => '<img src="' + u + '" alt="Documento enviado">').join('') + '</div></details>' : '';
    if (folha.varias) h += '<div class="duvida"><small>O envio tem mais de uma ordem ou área. Confira se os produtos são do mesmo serviço.</small></div>';
    if (folha.esperados > n) h += '<div class="duvida"><small>O documento parece ter ' + folha.esperados + ' produtos e li ' + n + '. Pode faltar uma página.</small></div>';
    h += folha.dados.map((x, i) => '<button class="dado' + (x.usa ? ' sel' : '') + '" data-a="docdado" data-v="' + i + '" aria-pressed="' + x.usa + '"><i></i><span>' + DADOS[x.k][0] + ' <b>' + esc(x.k === 'area' ? C.curto(C.numero(x.v)) : x.v) + DADOS[x.k][1] + '</b>' +
      (D.conta[x.k] ? '<small>Na calculadora está ' + esc(D.conta[x.k]) + '</small>' : x.certo ? '' : '<small>Compare e toque para usar</small>') + '</span></button>').join('');
    if (tem) h += '<button class="dado' + (folha.troca ? ' sel' : '') + '" data-a="doctroca" aria-pressed="' + folha.troca + '"><i></i><span>Tirar ' + (tem > 1 ? 'os ' + tem + ' produtos que já estão' : 'o produto que já está') + ' na conta</span></button>';
    h += '<h3>Produtos, dose por ha</h3>' + l.map((p, i) => {
      const f = falta(p, l);
      return '<div class="doc' + (f ? ' pede' : '') + '"><input class="nome" data-docnome="' + i + '" maxlength="40" autocomplete="off" aria-label="Nome do produto ' + (i + 1) + '" value="' + esc(p.n) + '"><button class="tira" data-a="doctira" data-v="' + i + '" aria-label="Tirar ' + esc(p.n) + '">' + svg('x') + '</button>' +
        '<span class="estado">' + (f || 'Confere') + '</span>' + '<button class="ok" data-a="docok" data-v="' + i + '"' + (f === COMPARE ? '' : ' hidden') + '>Está certo</button>' +
        '<input class="dose" data-docdose="' + i + '" inputmode="decimal" autocomplete="off" aria-label="Dose por ha de ' + esc(p.n) + '" placeholder="0,0" value="' + esc(p.d) + '"><div class="un">' + un(p, i, 'L') + un(p, i, 'kg') + '</div></div>';
    }).join('') + '<button class="novo" data-a="docmais">+ Produto</button>';
    return h + '<div class="pe" id="pe-doc">' + peDocumento() + '</div>';
  }
  function peDocumento() {
    const l = folha.itens, n = l.length, faltam = l.filter((p) => falta(p, l)).length, prods = n + (n > 1 ? ' produtos' : ' produto');
    return '<button class="acao" data-a="docusa"' + (faltam || !n ? ' disabled' : '') + '>' + (faltam ? 'Confira ' + (faltam > 1 ? 'os ' + faltam + ' marcados' : 'o marcado') : folha.esperados > n ? 'Usar só ' + prods : folha.foto ? 'Conferi: ' + (n > 1 ? 'são ' : 'é ') + prods : 'Usar ' + prods) + '</button>';
  }
  // Enquanto a pessoa digita, muda só os avisos: refazer os campos fecharia o teclado do iPhone.
  function reverDocumento() {
    document.querySelectorAll('.doc').forEach((d, i) => {
      const f = falta(folha.itens[i], folha.itens);
      d.classList.toggle('pede', !!f); $('.estado', d).textContent = f || 'Confere'; $('.ok', d).hidden = f !== COMPARE;
    });
    $('#pe-doc').innerHTML = peDocumento();
  }
  function usarDocumento() {
    const l = folha.itens, c = D.conta;
    if (!l.length || l.some((p) => falta(p, l))) return;
    folha.dados.filter((x) => x.usa).forEach((x) => { if (x.k === 'os') { if (c.os !== x.v) salvarNovo('os', x.v); } else c[x.k] = x.v; });
    if (folha.troca) c.itens = [];
    juntarProdutos(l.map((p) => ({ n: limpo(p.n), d: p.d, u: p.u })));
    D.campo = ['carga', 'vazao', 'area'].find((k) => !c[k]) || 'carga'; novoNumero = true; ordenar = false;
    guardar(); fecharFolha();
    if (!divisao()) ir('calculo');
    avisar(divisao() ? 'Produtos na conta' : 'Produtos na conta. Falta ' + CAMPOS[D.campo][0].toLowerCase());
  }

  /* ---------- cópia de segurança ---------- */
  async function salvarCopia() {
    const agora = Date.now(), d = new Date(agora), p = (n) => String(n).padStart(2, '0');
    const nome = 'calculadora-carga_' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.txt', texto = L.fazerCopia(D, agora);
    try {
      const arq = new File([texto], nome, { type: 'text/plain' });
      if (baixar) await baixar.save({ filename: nome, data: texto });
      else if (navigator.canShare && navigator.canShare({ files: [arq] }) && matchMedia('(pointer:coarse)').matches) await navigator.share({ files: [arq] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    } catch (e) { return avisar('A cópia não foi salva'); }
    D.copia = agora; guardar(); fecharFolha(); avisar('Cópia gerada');
  }
  async function recuperar(arq) {
    let r = null;
    try { r = L.juntarCopia(D, await arq.text(), (c) => !C.pendencias(c).length); } catch (e) { /* arquivo ilegível */ }
    if (!r) return avisar('Este arquivo não é uma cópia da calculadora');
    const antes = D; D = r.dados;
    if (!guardar()) { D = antes; return; }
    fecharFolha();
    const h = r.novos.historico, l = r.novos.listas;
    avisar(h || l ? 'Recuperado: ' + h + (h === 1 ? ' conta' : ' contas') + ' e ' + l + (l === 1 ? ' item' : ' itens') + ' das listas' : 'Tudo da cópia já estava aqui');
  }

  function escolher(tipo, n) {
    const c = D.conta;
    if (tipo === 'fazenda') {
      const nova = c.fazenda === n ? '' : n, f = D.fazendas.find((x) => x.n === nova);
      c.fazenda = nova; c.grupo = (f && f.g) || ''; c.talhao = ''; c.os = '';
    } else c[tipo] = c[tipo] === n ? '' : n;
  }
  function salvarNovo(tipo, texto) {
    const n = limpo(texto);
    if (!n) { folha.novo = null; return; }
    const lista = tipo === 'fazenda' ? D.fazendas : tipo === 'os' ? D.os : D.talhoes;
    const existe = lista.find((x) => chave(x.n) === chave(n) && (tipo === 'fazenda' || x.f === D.conta.fazenda));
    if (!existe) lista.push(tipo === 'fazenda' ? { n, g: '' } : { n, f: D.conta.fazenda });
    const nome = existe ? existe.n : n;
    if (D.conta[tipo] !== nome) escolher(tipo, nome);
    folha.novo = null;
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch (e) { /* tenta o jeito antigo */ }
    const t = document.createElement('textarea');
    t.value = texto; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    document.body.append(t); t.select(); t.setSelectionRange(0, texto.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* sem cópia */ }
    t.remove(); return ok;
  }

  /* ---------- toques ---------- */
  const ACOES = {
    aba: (v) => ir(v),
    campo: (v) => { D.campo = v; novoNumero = true; guardar(); desenhar(); },
    tecla,
    nova: () => {
      if (!temConta()) return;
      abrirFolha({ tipo: 'confirma', titulo: 'Nova conta', texto: 'Limpar os números, o local e os produtos desta conta? As listas e o histórico continuam guardados.', sim: 'Limpar', acao: () => { D.conta = conta(); D.excluida = ''; D.campo = 'carga'; novoNumero = true; ordenar = false; guardar(); } });
    },
    div: (v) => { D.conta.div = v; guardar(); if (tablet.matches) desenhar(); else ir('produtos'); },
    local: () => abrirFolha({ tipo: 'local' }),
    produtos: () => { abrirFolha({ tipo: 'texto', un: {} }); $('#texto').focus(); },
    colar: async () => {
      abrirFolha({ tipo: 'texto', un: {} });
      let t = '';
      try { t = await navigator.clipboard.readText(); } catch (e) { /* o aparelho não deixou: a pessoa cola no campo */ }
      if (!folha || folha.tipo !== 'texto' || rascunho.trim()) return;
      const r = L.ler(t, D.produtos);
      if (r.cabecalho || r.itens.length) escreverTexto(t.trim()); else { const x = $('#texto'); if (x) x.focus(); }
    },
    usa: (v) => { const q = pedaco(); escreverTexto(q ? rascunho.slice(0, rascunho.length - q.length) + v + ' ' : (rascunho.trim() ? rascunho.trimEnd() + '\n' : '') + v + ' ', true); },
    limpatexto: () => escreverTexto('', true),
    unlida: (v, b) => { folha.un[b.dataset.i] = v; $('#leitura').innerHTML = pLeitura(); },
    usatexto: usarTexto,
    docun: (v, b) => { folha.itens[+b.dataset.i].u = v; desenharFolha(); },
    docok: (v) => { folha.itens[+v].certo = true; desenharFolha(); },
    doctira: (v) => { folha.itens.splice(+v, 1); desenharFolha(); },
    docmais: () => { folha.itens.push({ n: '', d: '', u: null, certo: true }); desenharFolha(); const x = [...document.querySelectorAll('[data-docnome]')].pop(); x.scrollIntoView({ block: 'center' }); x.focus(); },
    docdado: (v) => { folha.dados[+v].usa = !folha.dados[+v].usa; desenharFolha(); },
    doctroca: () => { folha.troca = !folha.troca; desenharFolha(); },
    docusa: usarDocumento,
    copia: () => abrirFolha({ tipo: 'copia' }),
    salvarcopia: salvarCopia,
    ordem: () => { ordenar = !ordenar; desenhar(); },
    sobe: (v) => mover(+v, -1), desce: (v) => mover(+v, 1),
    tira: (v) => { D.conta.itens.splice(+v, 1); if (!D.conta.itens.length) ordenar = false; guardar(); desenhar(); },
    un: (v, b) => { const p = D.conta.itens[+b.dataset.i], s = D.produtos.find((x) => x.n === p.n); p.u = v; if (s) s.u = v; guardar(); desenhar(); },
    receita: () => {
      const f = C.pendencias(D.conta);
      if (!f.length) return ir('receita');
      avisar(f[0]);
      document.querySelectorAll('.dose').forEach((i) => i.classList.toggle('falta', !(C.numero(i.value) > 0)));
      const p = $('.dose.falta'); if (p) p.scrollIntoView({ block: 'center' });
    },
    copiar: async (v) => {
      const c = v ? D.historico.find((h) => h.id === v).conta : D.conta;
      avisar(await copiar(C.mensagem(c)) ? 'Copiado. É só colar no WhatsApp' : 'Não consegui copiar neste aparelho');
    },
    abre: (v) => { aberta = v; desenhar(true); },
    volta: () => { aberta = null; desenhar(true); },
    excluir: (v) => {
      const h = D.historico.find((x) => x.id === v), c = h.conta;
      const nome = '<b>' + (esc(nomeLocal(c)) || 'Sem fazenda') + '</b>' + (detalhe(c) ? '<br>' + esc(detalhe(c)) : '') + '<br>' + C.receita(c).map(C.bloco).join(' + ');
      abrirFolha({ tipo: 'confirma', titulo: 'Excluir do histórico?', texto: nome + '<br><br>Não dá para desfazer.', sim: 'Excluir', classe: 'apagar', acao: () => {
        D.historico = D.historico.filter((x) => x.id !== v); D.excluida = JSON.stringify(c); aberta = null; guardar();
      } });
    },
    fecha: fecharFolha,
    confirma: () => { folha.acao(); fecharFolha(); },
    editar: () => { folha.editar = !folha.editar; folha.novo = null; desenharFolha(); },
    mais: (v) => { folha.novo = v; desenharFolha(); $('#novo-' + v).focus(); },
    escolhe: (v, b) => { escolher(b.dataset.t, v); guardar(); desenharFolha(); },
    esquece: (v, b) => {
      const t = b.dataset.t, c = D.conta;
      if (t === 'produto') D.produtos = D.produtos.filter((p) => p.n !== v);
      else if (t === 'fazenda') { D.fazendas = D.fazendas.filter((x) => x.n !== v); D.talhoes = D.talhoes.filter((x) => x.f !== v); D.os = D.os.filter((x) => x.f !== v); if (c.fazenda === v) escolher('fazenda', v); }
      else { const k = t === 'os' ? 'os' : 'talhoes'; D[k] = D[k].filter((x) => !(x.n === v && x.f === c.fazenda)); if (c[t] === v) c[t] = ''; }
      if (!D.produtos.length && t === 'produto') folha.editar = false;
      guardar(); desenharFolha();
    }
  };
  function mover(i, passo) { const l = D.conta.itens, [p] = l.splice(i, 1); l.splice(i + passo, 0, p); guardar(); desenhar(); }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    if (b.dataset.a === 'fora') { if (e.target === b && folha.tipo !== 'documento') fecharFolha(); return; }          // a conferência não se perde num toque fora
    ACOES[b.dataset.a](b.dataset.v, b);
  });
  document.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; salvarNovo(f.dataset.novo, $('input', f).value); guardar(); desenharFolha(); });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.dose !== undefined) {
      const v = t.value.replace(/\./g, ',').replace(/[^\d,]/g, '').replace(/^([^,]*,[^,]*),.*$/, '$1').slice(0, 7);
      if (v !== t.value) t.value = v;
      D.conta.itens[+t.dataset.dose].d = v; t.classList.remove('falta'); guardar();
    } else if (t.dataset.docnome !== undefined) { folha.itens[+t.dataset.docnome].n = t.value; reverDocumento(); }
    else if (t.dataset.docdose !== undefined) {
      const v = t.value.replace(/\./g, ',').replace(/[^\d,]/g, '').replace(/^([^,]*,[^,]*),.*$/, '$1').slice(0, 7);
      if (v !== t.value) t.value = v;
      Object.assign(folha.itens[+t.dataset.docdose], { d: v, certo: true }); reverDocumento();          // digitada pela pessoa
    } else if (t.id === 'grupo') {
      D.conta.grupo = limpo(t.value); const f = D.fazendas.find((x) => x.n === D.conta.fazenda); if (f) f.g = D.conta.grupo; guardar();
    } else if (t.id === 'texto') { const v = rascunho.trim() === '', y = t.value.trim() === ''; rascunho = t.value; if (v !== y) { const c = t.selectionStart; desenharFolha(); const x = $('#texto'); x.focus(); x.setSelectionRange(c, c); } else $('#leitura').innerHTML = pLeitura(); }
    else if (t.id === 'busca-hist') { buscaHist = t.value; $('#lista-hist').innerHTML = pHist(); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.envia !== undefined && t.files.length) { const l = [...t.files]; t.value = ''; return enviar(l); }
    if (t.id === 'arquivo' && t.files[0]) recuperar(t.files[0]);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && folha) return fecharFolha();
    const noCampo = e.target.matches('input,textarea');
    if (e.key === 'Enter' && noCampo && e.target.dataset.dose !== undefined) { const p = $('#dose-' + (+e.target.dataset.dose + 1)); if (p) p.focus(); else e.target.blur(); return; }
    if (noCampo || folha || aba !== 'calculo' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^\d$/.test(e.key)) tecla(e.key);
    else if (e.key === ',' || e.key === '.') tecla(',');
    else if (e.key === 'Backspace') { e.preventDefault(); tecla('apaga'); }
  });
  tablet.addEventListener('change', () => desenhar());

  // No iPhone o teclado cobre a página: sobe a folha para ela continuar visível.
  if (window.visualViewport) {
    const vv = window.visualViewport, ajustar = () => document.documentElement.style.setProperty('--teclado', Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px');
    vv.addEventListener('resize', ajustar); vv.addEventListener('scroll', ajustar);
  }
  // Só existe na prévia dentro do Claude; no app instalado o arquivo sai pelo próprio aparelho.
  if (window.claude && window.claude.use) window.claude.use('downloads').then((x) => { baixar = x; }).catch(() => {});

  carregar(); desenhar(true);

  /* ---------- funcionar sem internet ---------- */
  try {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      const primeira = !navigator.serviceWorker.controller;
      if (!primeira) navigator.serviceWorker.addEventListener('controllerchange', () => avisar('Versão nova pronta. Feche e abra o app'));
      navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { if (primeira) avisar('Pronto para usar sem internet'); return R.guardarLeitores(); }).catch(() => {});
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) { /* prévia em página fechada: o app funciona, só não fica guardado para uso sem internet */ }
})();
