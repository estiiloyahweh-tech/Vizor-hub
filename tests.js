/* Testes das regras do Vizor Hub. Rodam em Node (test/run-node.js) e no navegador (aba Sistema > Autoteste). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VizorTests = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return function suite(core) {
    const T = [];
    const t = (nome, fn) => T.push({ nome, fn });
    const eq = (a, b, msg) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((msg || 'esperado') + ': ' + y + ' mas veio ' + x); };
    const C_ = () => core;
    const ok = (v, msg) => { if (!v) throw new Error(msg || 'esperava verdadeiro'); };

    const cli = (id, nome, extra) => Object.assign({ id, nome, criado: 1, temp: 4, trafego: true, social: true, qtdSocial: 4, resp: { gestao: 'Kaique', social: 'Camilly', trafego: 'Kaique' } }, extra || {});
    function estado() {
      return {
        clientes: [cli('a', 'Alfa'), cli('b', 'Beta', { social: false, resp: { gestao: 'Kaique', trafego: 'Kaique' } }), cli('c', 'Gama', { trafego: false, resp: { gestao: 'Kaique', social: 'Ana Clara' } })],
        acoes: {}, crm: [], config: { inicio: { data: '2026-11-14' }, equipe: { nomes: ['Kaique', 'Camilly', 'Ana Clara'] } }
      };
    }
    const HOJE = '2026-12-16'; /* quarta */
    const antes = () => core.setHoje(HOJE);

    /* datas e textos */
    t('datas: diff, somaDias e somaMes', () => {
      antes(); eq(core.diff('2026-12-18'), 2); eq(core.diff('2026-12-10'), -6);
      eq(core.somaDias('2026-12-30', 3), '2027-01-02'); eq(core.somaMes('2026-12', 1), '2027-01'); eq(core.somaMes('2026-01', -1), '2025-12');
      eq(core.nomeMes('2026-12'), 'dezembro de 2026'); eq(core.fmt('2026-12-05'), '05/12');
    });
    t('texto: remove traços de qualquer tipo', () => {
      eq(core.semTracos('Olá — tudo bem? Sim – claro'), 'Olá, tudo bem? Sim, claro');
      eq(core.semTracos('a - b'), 'a, b');
      eq(core.semTracos('- item um\n- item dois'), '\u2022 item um\n\u2022 item dois');
      eq(core.semTracos('Fone 98411-0905 e guarda-chuva'), 'Fone 98411-0905 e guarda-chuva', 'hífen dentro de palavra e número não muda');
      ok(!/[\u2012-\u2015]/.test(core.semTracos('x—y–z―w')), 'sobrou traço longo');
    });
    t('texto: telefone e link do WhatsApp', () => {
      eq(core.normalizaFone('(38) 98411-0905'), '5538984110905'); eq(core.normalizaFone('+55 38 98411-0905'), '5538984110905');
      eq(core.normalizaFone('123'), ''); eq(core.normalizaFone(''), '');
      const l = core.waLink('38984110905', 'Olá, tudo bem? & mais'); ok(l.startsWith('https://wa.me/5538984110905?text='), 'prefixo'); ok(l.includes('%26'), 'e comercial codificado');
    });
    t('texto: CSV usa ponto e vírgula, aspas e BOM', () => {
      const c = core.csv([['a', 'b;c'], ['d"e', 1]]); ok(c.startsWith('\ufeff')); ok(c.includes('"b;c"')); ok(c.includes('"d""e"'));
    });

    /* acessos */
    t('prospecção: fila de hoje, ritmo e origens', () => {
      antes(); const S = estado(), hojeD = core.hoje();
      const ontem = core.somaDias(hojeD, -1), velho = core.somaDias(hojeD, -9), base = core.parse(hojeD).getTime();
      const lista = [
        { id: 'a', nome: 'Sem toque', etapa: 'lead', criado: base - 2 * 86400000 + 3600000, origem: 'Porta a porta' },
        { id: 'b', nome: 'Retorno vencido', etapa: 'contato', ultimoToque: velho, proxData: ontem, criado: base - 20 * 86400000, origem: 'Indicação' },
        { id: 'c', nome: 'Em dia', etapa: 'proposta', ultimoToque: hojeD, proxData: core.somaDias(hojeD, 3), criado: base - 30 * 86400000, origem: 'porta a porta' },
        { id: 'd', nome: 'Já cliente', etapa: 'cliente', criado: base - 40 * 86400000, origem: 'Indicação' },
        { id: 'e', nome: 'Importado', etapa: 'cliente', criado: base - 1000, importadoDe: 'CRM Vizor' }
      ];
      const r = core.crmProspeccao(S, lista);
      eq(r.fila.map(x => x.id), ['b', 'a'], 'vencido primeiro, depois nunca abordado; o que está em dia fica de fora');
      eq(r.fila[0].n, 'crit'); eq(r.abertos, 3); eq(r.semProximo, 1);
      const o = core.crmOrigens(lista);
      eq(o.length, 2, 'porta a porta e Porta a porta contam juntos'); eq(o.find(x => x.origem === 'Porta a porta').total, 2); eq(o.find(x => x.origem === 'Indicação').clientes, 1);
    });
    t('acessos: dono é diretor com tudo', () => {
      const p = core.permissoes(null, true); eq(p.papel, 'diretor'); ok(p.crm && p.acessos && p.exportar); eq(p.clientes, 'todos');
    });
    t('acessos: sem convite não vê nada', () => {
      const p = core.permissoes(null, false); eq(p.ativo, false); eq(p.secoes, []); eq(p.motivo, 'sem_convite');
      const cs = estado().clientes; eq(core.clientesVisiveis(cs, p), []);
    });
    t('acessos: Head vê tudo menos funil, equipe e sistema', () => {
      const p = core.permissoes({ papel: 'head', pessoa: 'Ana Clara' }, false);
      ok(core.podeSecao(p, 'clientes')); ok(core.podeSecao(p, 'alertas')); ok(!core.podeSecao(p, 'funil'), 'Head não vê CRM'); ok(!core.podeSecao(p, 'equipe')); ok(!core.podeSecao(p, 'sistema')); ok(!p.crm);
      eq(core.clientesVisiveis(estado().clientes, p).length, 3);
    });
    t('acessos: Designer só vê os clientes dele', () => {
      antes(); const S = estado();
      const p = core.permissoes({ papel: 'designer', pessoa: 'Camilly', clientes: [] }, false);
      eq(core.clientesVisiveis(S.clientes, p).map(c => c.id), ['a'], 'só Alfa tem Camilly no social');
      const p2 = core.permissoes({ papel: 'designer', pessoa: 'Camilly', clientes: ['b'] }, false);
      eq(core.clientesVisiveis(S.clientes, p2).map(c => c.id).sort(), ['a', 'b']);
      ok(!core.podeSecao(p, 'funil') && !core.podeSecao(p, 'alertas'));
    });
    t('módulos: cada papel vê só os aplicativos dele', () => {
      const ids = p => core.modulosVisiveis(p).map(m => m.id);
      eq(ids(core.permissoes(null, true)), ['operacao', 'crm', 'financeiro', 'admin']);
      eq(ids(core.permissoes({ papel: 'head', pessoa: 'x' }, false)), ['operacao']);
      eq(ids(core.permissoes({ papel: 'designer', pessoa: 'x' }, false)), ['operacao']);
      eq(ids(core.permissoes({ papel: 'parceiro', pessoa: 'x', clientes: [] }, false)), ['operacao']);
      eq(ids(core.permissoes(null, false)), []);
      const d = core.permissoes(null, true), crm = core.moduloPorId('crm');
      eq(core.itensVisiveis(d, crm), ['funil', 'prospeccao', 'indicadores', 'ia']);
      eq(core.modulosDaRota('ia'), ['operacao', 'crm']); eq(core.modulosDaRota('funil'), ['crm']); eq(core.modulosDaRota('equipe'), ['admin']);
      ok(core.SECOES_TODAS.every(k => core.MODULOS.some(m => m.itens.includes(k))), 'toda seção pertence a algum módulo');
    });
    t('acessos: Parceiro só vê o que foi liberado e expira', () => {
      antes(); const S = estado();
      const p = core.permissoes({ papel: 'parceiro', pessoa: 'Freela', clientes: ['c'], expira: '2026-12-31' }, false);
      eq(core.clientesVisiveis(S.clientes, p).map(c => c.id), ['c']);
      const exp = core.permissoes({ papel: 'parceiro', pessoa: 'Freela', clientes: ['c'], expira: '2026-12-15' }, false);
      eq(exp.ativo, false); eq(exp.motivo, 'expirado'); eq(core.clientesVisiveis(S.clientes, exp), []);
      const off = core.permissoes({ papel: 'head', pessoa: 'x', ativo: false }, false); eq(off.ativo, false);
    });
    t('acessos: ninguém além do dono vira Diretor', () => {
      const p = core.permissoes({ papel: 'diretor', pessoa: 'Fulano' }, false); eq(p.papel, 'head'); ok(!p.crm);
      eq(core.permissoes({ papel: 'hacker' }, false).ativo, false);
    });
    t('acessos: quem pode marcar o quê', () => {
      const S = estado(), a = S.clientes[0], b = S.clientes[1];
      const des = core.permissoes({ papel: 'designer', pessoa: 'Camilly' }, false);
      ok(core.podeMarcar(des, a, { k: 'ct:0', resp: 'Camilly' }), 'designer marca conteúdo');
      ok(!core.podeMarcar(des, a, { k: 'rm', resp: 'Kaique' }), 'designer não marca relatório do Kaique');
      ok(!core.podeMarcar(des, b, { k: 'ct:0', resp: 'Camilly' }), 'cliente fora da carteira');
      const par = core.permissoes({ papel: 'parceiro', pessoa: 'Freela', clientes: ['a'] }, false);
      ok(!core.podeMarcar(par, a, { k: 'ct:0', resp: 'Camilly' }), 'parceiro só o que é dele');
      ok(core.podeMarcar(par, a, { k: 'x:0', resp: 'Freela' }));
      ok(core.podeMarcar(core.permissoes(null, true), b, { k: 'rm', resp: 'Kaique' }));
    });

    /* operação */
    t('mês: tráfego gera otimizações seg/qua/sex e relatórios nas sextas', () => {
      antes(); const S = estado(), its = core.itens(S, S.clientes[1], '2026-12');
      eq(its.filter(i => i.k.startsWith('o:')).length, 13, '13 dias seg/qua/sex em dez/2026');
      eq(its.filter(i => i.k.startsWith('rs:')).length, 4); ok(its.some(i => i.k === 'rm' && i.prazo === '2026-12-31'));
    });
    t('mês: cliente só de social não tem itens de tráfego', () => {
      antes(); const S = estado(), its = core.itens(S, S.clientes[2], '2026-12');
      ok(!its.some(i => i.k.startsWith('o:') || i.k === 'rm')); ok(its.some(i => i.k === 'ru'));
    });
    t('mês: quantidade de conteúdos segue o cliente e pode ser trocada no mês', () => {
      antes(); const S = estado();
      eq(core.mesDoc(S, 'a', '2026-12').conteudos.length, 4); S.acoes['a_2026-12'] = { qtd: 8 };
      eq(core.mesDoc(S, 'a', '2026-12').conteudos.length, 8);
      eq(core.mesDoc(S, 'zzz', '2026-12').conteudos.length, 12, 'padrão 12');
    });
    t('mês: marcar Aprovado marca Realizado; desmarcar Realizado limpa o resto', () => {
      const x = { r: false, a: false, g: false };
      core.aplicaEtapa(x, 'a', true); eq([x.r, x.a, x.g], [true, true, false]);
      core.aplicaEtapa(x, 'g', true); eq([x.r, x.a, x.g], [true, true, true]);
      core.aplicaEtapa(x, 'a', false); eq([x.r, x.a, x.g], [true, false, false]);
      core.aplicaEtapa(x, 'r', false); eq([x.r, x.a, x.g], [false, false, false]);
    });
    t('mês: aplicaFeito grava no campo certo', () => {
      antes(); const S = estado(), d = core.mesDoc(S, 'b', '2026-12');
      core.aplicaFeito(d, 'o:2026-12-14', true); ok(d.otim['2026-12-14']); core.aplicaFeito(d, 'rm', true); ok(d.relMes); core.aplicaFeito(d, 'ru', true); ok(d.reuniao.feito);
    });
    t('nível: atrasado vira crítico, hoje vira atenção, feito some', () => {
      antes(); const S = estado(), b = S.clientes[1];
      const v = core.nivel(S, b, '2026-12'); ok(v.late.length > 0); eq(v.n, 'crit');
      const d = core.mesDoc(S, 'b', '2026-12'); Object.keys(d.otim).length;
      core.itens(S, b, '2026-12').filter(i => i.prazo < HOJE).forEach(i => core.aplicaFeito(d, i.k, true)); delete d.n; S.acoes['b_2026-12'] = d;
      const v2 = core.nivel(S, b, '2026-12'); eq(v2.late.length, 0); eq(v2.hoje.length, 1, 'otimização de quarta é hoje'); eq(v2.n, 'warn');
    });
    t('nível: antes do início do sistema não cobra', () => {
      antes(); const S = estado(); S.config.inicio.data = '2026-12-16'; core.setHoje('2026-12-16');
      eq(core.nivel(S, S.clientes[1], '2026-12').late.length, 0);
    });
    t('início em 2027: dezembro não gera alerta nem tarefa, janeiro entra antes da virada', () => {
      antes(); const S = estado(); S.config.inicio.data = '2027-01-01';
      core.setHoje('2026-12-28');
      eq(core.mesesAlerta(S).join(','), '2027-01', 'só janeiro em diante');
      const vis = S.clientes, reais = core.alertasLista(S, vis).filter(a => a.tipo === 'atraso' || a.tipo === 'hoje' || a.tipo === 'ritmo' || a.tipo === 'faltou' || a.tipo === 'conteudo_atraso');
      eq(reais.length, 0, 'nenhuma cobrança de dezembro');
      ['Kaique', 'Camilly', 'Ana Clara'].forEach(p => { const t = core.tarefas(S, p, vis, 3); eq(t.atrasadas.length, 0); eq(t.hoje.length, 0); });
      eq(core.mesPermitido(S, '2026-12'), '2027-01'); eq(core.mesPermitido(S, '2027-03'), '2027-03'); eq(core.mesMinimo(S), '2027-01');
      S.config.inicio.data = '2026-11-14'; eq(core.mesPermitido(S, '2026-12'), '2026-12', 'com início antigo nada muda');
      core.setHoje(HOJE);
    });
    t('início em 2027: depois da virada, janeiro cobra normalmente', () => {
      antes(); const S = estado(); S.config.inicio.data = '2027-01-01'; core.setHoje('2027-01-13');
      eq(core.mesesAlerta(S).join(','), '2027-01,2027-02');
      const v = core.nivel(S, S.clientes[1], '2027-01'); ok(v.late.length + v.hoje.length > 0, 'prazos de janeiro passam a ser cobrados');
      core.setHoje(HOJE);
    });
    t('Outros: cliente oculto com 15 visitas gera 15 ações no mês', () => {
      antes(); const S = estado(), c = S.clientes[0];
      Object.assign(c, { outros: true, outrosTxt: 'Cliente oculto', outrosAcao: 'Visita', outrosQtd: 15 }); c.resp = Object.assign({}, c.resp, { gestao: 'Kaique', outros: 'Camilly' });
      eq(core.qtdOutros(c), 15); ok(core.cfg(c).outros);
      const its = core.itens(S, c, '2026-12').filter(i => i.ar === 'outros');
      eq(its.length, 15); eq(its[0].titulo, 'Visita 1'); eq(its[14].titulo, 'Visita 15'); eq(its[0].area, 'Cliente oculto'); eq(its[0].resp, 'Camilly', 'responsável do serviço');
      eq(core.mesDoc(S, c.id, '2026-12').outrosAcoes.length, 15);
      c.resp.outros = ''; eq(core.itens(S, c, '2026-12').find(i => i.k === 'ou:0').resp, 'Kaique', 'sem responsável próprio, cai na gestão');
    });
    t('Outros: sem a opção marcada ou sem quantidade não gera ações', () => {
      antes(); const S = estado(), c = S.clientes[0];
      eq(core.itens(S, c, '2026-12').filter(i => i.ar === 'outros').length, 0);
      Object.assign(c, { outros: true, outrosTxt: 'Cliente oculto', outrosQtd: null }); eq(core.itens(S, c, '2026-12').filter(i => i.ar === 'outros').length, 0);
      Object.assign(c, { outros: false, outrosQtd: 15 }); eq(core.itens(S, c, '2026-12').filter(i => i.ar === 'outros').length, 0);
      Object.assign(c, { outros: true, outrosQtd: 99 }); eq(core.itens(S, c, '2026-12').filter(i => i.ar === 'outros').length, 0, 'acima de 60 é recusado');
    });
    t('Outros: marcar, prazo atrasado e nome da ação aparecem nos alertas e no Meu dia', () => {
      antes(); const S = estado(), c = S.clientes[0];
      Object.assign(c, { outros: true, outrosTxt: 'Cliente oculto', outrosAcao: 'Visita', outrosQtd: 15 }); c.resp = Object.assign({}, c.resp, { outros: 'Camilly' });
      const d = core.mesDoc(S, c.id, '2026-12'); d.outrosAcoes[0].prazo = '2026-12-10'; d.outrosAcoes[1].prazo = '2026-12-10'; d.outrosAcoes[2].prazo = HOJE; d.outrosAcoes[3].prazo = '2026-12-20'; delete d.n;
      S.acoes[c.id + '_2026-12'] = d;
      const v = core.nivel(S, c, '2026-12'); ok(v.late.filter(i => i.ar === 'outros').length === 2, 'duas visitas atrasadas'); ok(v.hoje.some(i => i.k === 'ou:2'), 'uma para hoje');
      const t1 = core.tarefas(S, 'Camilly', [c], 3); ok(t1.atrasadas.some(x => x.titulo === 'Visita 1')); ok(t1.hoje.some(x => x.titulo === 'Visita 3')); ok(!t1.proximas.some(x => x.titulo === 'Visita 4'));
      const d2 = core.mesDoc(S, c.id, '2026-12'); core.aplicaFeito(d2, 'ou:0', true); core.aplicaFeito(d2, 'ou:1', true); S.acoes[c.id + '_2026-12'] = d2;
      eq(core.nivel(S, c, '2026-12').late.filter(i => i.ar === 'outros').length, 0, 'marcadas somem do atraso');
      eq(core.resumoCliente(S, c, '2026-12').ou[0], 2); eq(core.resumoCliente(S, c, '2026-12').ou[1], 15);
      ok(core.contextoCliente(S, c, '2026-12').includes('Cliente oculto: 2 de 15 ações feitas'));
    });
    t('Outros: mês passado com visitas faltando vira alerta, mês antes do início não', () => {
      antes(); const S = estado(), c = S.clientes[0];
      Object.assign(c, { outros: true, outrosTxt: 'Cliente oculto', outrosAcao: 'Visita', outrosQtd: 15 });
      core.setHoje('2027-02-03'); S.config.inicio.data = '2027-01-01';
      const v = core.nivel(S, c, '2027-01'); ok(v.motivos.some(m => m.tipo === 'outros_faltou' && m.t === 'Faltaram 15 de 15 ações de Cliente oculto no mês'), v.motivos.map(m => m.t).join('|'));
      eq(core.nivel(S, c, '2026-12').motivos.filter(m => m.tipo === 'outros_faltou').length, 0, 'dezembro não cobra');
      const d = core.mesDoc(S, c.id, '2027-01'); d.outrosAcoes.forEach(x => { x.feito = true; }); delete d.n; S.acoes[c.id + '_2027-01'] = d;
      eq(core.nivel(S, c, '2027-01').motivos.filter(m => m.tipo === 'outros_faltou').length, 0, 'todas feitas, sem alerta');
      core.setHoje(HOJE);
    });
    t('Projeto: ações sem ser mensais viram itens com o nome do projeto', () => {
      antes(); const S = estado(), c = S.clientes[1];
      c.projetos = [{ id: 'p1', nome: 'Site institucional', resp: 'Camilly', acoes: [{ id: 'a1', t: 'Definir o layout', prazo: '2026-12-10', resp: '', feito: false }, { id: 'a2', t: 'Publicar', prazo: HOJE, resp: 'Ana Clara', feito: false }, { id: 'a3', t: 'Briefing', prazo: '2026-12-01', resp: '', feito: true }] }];
      const l = core.itensProjetos(S, c); eq(l.length, 3); eq(l[0].k, 'pj:p1:a1'); eq(l[0].titulo, 'Site institucional: Definir o layout');
      eq(l[0].resp, 'Camilly', 'sem responsável na ação usa o do projeto'); eq(l[1].resp, 'Ana Clara', 'responsável da ação vence'); eq(core.projetoResumo(c).join('/'), '1/3');
      c.projetos[0].resp = ''; eq(core.itensProjetos(S, c)[0].resp, 'Kaique', 'sem nenhum, cai na gestão');
      eq(core.itens(S, c, '2026-12').filter(i => i.k.startsWith('pj:')).length, 0, 'não entra nos itens mensais');
    });
    t('Projeto: atrasadas e de hoje entram nos alertas uma vez só e no Meu dia', () => {
      antes(); const S = estado(), c = S.clientes[1];
      c.projetos = [{ id: 'p1', nome: 'CRM', resp: 'Camilly', acoes: [{ id: 'a1', t: 'Modelar funil', prazo: '2026-12-10', resp: '', feito: false }, { id: 'a2', t: 'Testar', prazo: HOJE, resp: '', feito: false }, { id: 'a3', t: 'Feita', prazo: '2026-12-05', resp: '', feito: true }, { id: 'a4', t: 'Sem data', prazo: '', resp: '', feito: false }] }];
      const al = core.alertasLista(S, [c]).filter(a => a.resp === 'Camilly');
      const atr = al.filter(a => a.tipo === 'atraso'), hj = al.filter(a => a.tipo === 'hoje');
      eq(atr.length, 1); eq(atr[0].qtd, 1, 'uma atrasada, sem repetir por mês'); eq(hj.length, 1); eq(hj[0].qtd, 1); ok(atr[0].texto.includes('CRM: Modelar funil'), atr[0].texto);
      const t1 = core.tarefas(S, 'Camilly', [c], 3); ok(t1.atrasadas.some(x => x.k === 'pj:p1:a1')); ok(t1.hoje.some(x => x.k === 'pj:p1:a2')); ok(!t1.atrasadas.concat(t1.hoje).some(x => x.k === 'pj:p1:a3' || x.k === 'pj:p1:a4'), 'feita e sem data não cobram');
      eq(core.nivel(S, c, '2026-12').late.filter(i => i.ar === 'projeto').length, 1); eq(core.nivel(S, c, '2026-12', true).late.filter(i => i.ar === 'projeto').length, 0);
    });
    t('Projeto: cliente só de projeto não ganha reunião e sazonal mensais', () => {
      antes(); const S = estado(), c = S.clientes[1]; c.trafego = false; c.social = false;
      ok(core.itens(S, c, '2026-12').some(i => i.k === 'ru'), 'sem projeto continua igual');
      c.projetos = [{ id: 'p1', nome: 'Site', acoes: [{ id: 'a1', t: 'x', prazo: '', resp: '', feito: false }] }];
      eq(core.itens(S, c, '2026-12').length, 0); ok(core.contextoCliente(S, c, '2026-12').includes('Projeto Site: 0 de 1 ações feitas')); ok(!core.contextoCliente(S, c, '2026-12').includes('Reunião de resultados'));
      c.trafego = true; ok(core.itens(S, c, '2026-12').some(i => i.k === 'ru'), 'com serviço mensal volta a ter');
    });
    t('nível: ritmo de conteúdos abaixo do esperado', () => {
      core.setHoje('2026-12-28'); const S = estado(); S.config.inicio.data = '2026-12-01';
      const v = core.nivel(S, S.clientes[2], '2026-12'); ok(v.motivos.some(m => m.tipo === 'ritmo' && m.n === 'warn'), '4 conteúdos, 3 esperados: atenção');
      S.clientes[2].qtdSocial = 12;
      const w = core.nivel(S, S.clientes[2], '2026-12'); ok(w.motivos.some(m => m.tipo === 'ritmo' && m.n === 'crit'), '12 conteúdos, 10 esperados: crítico');
      core.setHoje(HOJE);
    });
    t('saúde: temperatura baixa e cliente sumido entram nos alertas', () => {
      antes(); const S = estado(); S.config.inicio.data = '2026-12-16';
      const c = S.clientes[2]; c.temp = 2; c.ultimoContato = '2026-12-01';
      const s = core.saude(S, c, '2026-12'); ok(s.motivos.some(m => m.tipo === 'temp')); ok(s.motivos.some(m => m.tipo === 'esfriando' && m.n === 'crit')); eq(s.dias, 15); eq(s.n, 'crit');
      c.temp = 4; c.ultimoContato = '2026-12-08'; const s2 = core.saude(S, c, '2026-12'); ok(s2.motivos.some(m => m.tipo === 'esfriando' && m.n === 'warn'));
      delete c.ultimoContato; ok(!core.saude(S, c, '2026-12').motivos.some(m => m.tipo === 'esfriando'), 'sem registro não alerta');
    });
    t('alertas: só dos clientes visíveis, críticos primeiro, id estável por dia', () => {
      antes(); const S = estado(); const todos = core.alertasLista(S, S.clientes);
      ok(todos.length > 0); eq(todos[0].n, 'crit');
      const des = core.permissoes({ papel: 'designer', pessoa: 'Camilly' }, false);
      const so = core.alertasLista(S, core.clientesVisiveis(S.clientes, des)); ok(so.every(a => a.clienteId === 'a'));
      const outra = core.alertasLista(S, S.clientes); eq(outra.map(a => a.id), todos.map(a => a.id), 'determinístico');
      eq(new Set(todos.map(a => a.id)).size, todos.length, 'ids únicos');
    });
    t('mês: cliente novo não é cobrado por prazos de antes do cadastro', () => {
      antes(); const S = estado(), novo = cli('n', 'Novo', { criado: new Date(2026, 11, 15, 10).getTime() });
      eq(C_().inicioCli(S, novo), '2026-12-15'); eq(C_().inicioCli(S, S.clientes[0]), '2026-11-14', 'cliente antigo usa o início do sistema');
      const v = core.nivel(S, novo, '2026-12'); ok(v.late.every(i => i.prazo >= '2026-12-15'), 'só prazos depois do cadastro'); eq(v.late.filter(i => i.prazo < '2026-12-15').length, 0);
      const tf = core.tarefas(S, 'Kaique', [novo]); ok(tf.atrasadas.every(x => x.prazo >= '2026-12-15'));
      const hojeCad = cli('h', 'Hoje', { criado: new Date(2026, 11, 16, 9).getTime() }); eq(core.nivel(S, hojeCad, '2026-12').late.length, 0, 'criado hoje: nada atrasado');
    });
    t('alertas: atrasos do mesmo cliente e responsável viram um aviso só', () => {
      antes(); const S = estado(), al = core.alertasLista(S, [S.clientes[1]]).filter(a => a.tipo === 'atraso');
      eq(al.length, 1, 'um aviso por cliente e responsável'); ok(al[0].qtd > 1 && al[0].texto.includes('ações atrasadas, a mais antiga'), al[0].texto);
    });
    t('tarefas: separa atrasadas, hoje e próximas e respeita a pessoa', () => {
      antes(); const S = estado(); S.acoes['a_2026-12'] = { conteudos: [{ t: 'Post 1', prazo: '2026-12-14', resp: 'Camilly' }, { t: 'Post 2', prazo: '2026-12-16' }, { t: 'Post 3', prazo: '2026-12-18' }, { t: 'Post 4', prazo: '2026-12-25' }] };
      const t1 = core.tarefas(S, 'Camilly', [S.clientes[0]]);
      eq(t1.atrasadas.map(x => x.k), ['ct:0']); eq(t1.hoje.map(x => x.k), ['ct:1']); eq(t1.proximas.map(x => x.k), ['ct:2']);
      eq(core.tarefas(S, 'Ana Clara', [S.clientes[0]]).atrasadas.length, 0);
      ok(core.tarefas(S, 'Kaique', [S.clientes[0]]).atrasadas.length > 0, 'Kaique tem tráfego atrasado');
    });
    t('carga: ordena a equipe por atrasos', () => {
      antes(); const S = estado(), c = core.cargaEquipe(S, S.clientes, ['Camilly', 'Kaique']);
      eq(c[0].pessoa, 'Kaique'); ok(c[0].atrasadas >= c[1].atrasadas);
    });

    /* funil */
    t('funil: resumo conta abertos, valor em aberto e valor só em negociação', () => {
      const r = core.crmResumo([{ etapa: 'lead', valor: 1000 }, { etapa: 'proposta', valor: 2000 }, { etapa: 'negociacao', valor: 1500 }, { etapa: 'negociacao', valor: 700 }, { etapa: 'negociacao' }, { etapa: 'cliente', valor: 500 }, { etapa: 'perdido' }]);
      eq(r.abertos, 5); eq(r.valorAberto, 5200); eq(r.valorNegociacao, 2200); eq(r.porEtapa.negociacao, 3); eq(r.clientes, 1); eq(r.perdidos, 1);
      eq(core.crmResumo([{ etapa: 'proposta', valor: 900 }]).valorNegociacao, 0);
      eq(core.crmResumo([{ etapa: 'negociacao', valor: 900, propria: true }]).valorNegociacao, 0, 'conta própria fica fora');
    });
    t('funil: retorno combinado e lead parado geram follow-up', () => {
      antes(); const S = estado();
      const f = core.crmFollowups(S, [
        { id: '1', nome: 'X', etapa: 'proposta', proxData: '2026-12-14' }, { id: '2', nome: 'Y', etapa: 'lead', ultimoToque: '2026-12-10' },
        { id: '3', nome: 'Z', etapa: 'lead', ultimoToque: '2026-12-15' }, { id: '4', nome: 'W', etapa: 'cliente', ultimoToque: '2026-01-01' }, { id: '5', nome: 'V', etapa: 'negociacao', proxData: '2026-12-16' }]);
      eq(f.map(x => x.contatoId).sort(), ['1', '2', '5']); eq(f.find(x => x.contatoId === '1').n, 'crit'); eq(f.find(x => x.contatoId === '2').n, 'crit', '6 dias é o dobro da regra de 3'); eq(f.find(x => x.contatoId === '5').n, 'warn');
    });
    t('funil: converter contato em cliente lê os serviços', () => {
      const c = core.converterEmCliente({ id: 'k', nome: 'Novo', servicos: 'Tráfego pago, Social media, Site' });
      ok(c.trafego && c.social && c.outros); eq(c.outrosTxt, 'Site'); eq(c.origemCrm, 'k');
      const d = core.converterEmCliente({ id: 'k2', nome: 'N2', servicos: 'Cliente oculto' }); ok(!d.trafego && !d.social && d.outros); eq(d.outrosTxt, 'Cliente oculto');
    });

    /* mensagens */
    t('mensagens: resumo do dia sem traços e com os atrasos', () => {
      antes(); const S = estado(), al = core.alertasLista(S, S.clientes), tf = core.tarefas(S, 'Kaique', S.clientes);
      const m = core.msgDigest('Kaique', al, tf, 8); ok(m.startsWith('Bom dia, Kaique!')); ok(m.includes('Atrasado (')); ok(!/[\u2012-\u2015]/.test(m)); ok(!/ - /.test(m));
      const vazio = core.msgDigest('Ana Clara', [], { atrasadas: [], hoje: [] }, 14); ok(vazio.startsWith('Boa tarde')); ok(vazio.includes('Nada atrasado'));
      ok(core.assuntoEmail('Kaique', 2).includes('2 atrasados'));
    });
    t('mensagens: contexto para a IA traz só dados do cliente pedido', () => {
      antes(); const S = estado(), ctx = core.contextoCliente(S, S.clientes[0], '2026-12');
      ok(ctx.includes('Cliente: Alfa')); ok(ctx.includes('Temperatura: Saudável')); ok(!ctx.includes('Beta'));
    });

    /* CRM: atividades e indicadores */
    t('atividades: registrar não altera o lead e guarda data, valor e nota', () => {
      antes(); const x = { id: 'l1', nome: 'Padaria', ativ: [] };
      const a = core.ativAdd(x, 'reuniao', { n: '  Mostrou interesse  ' }); eq(x.ativ.length, 0, 'lead original intacto'); eq(a.length, 1);
      eq(a[0].d, core.hoje()); eq(a[0].t, 'reuniao'); eq(a[0].v, 0); eq(a[0].n.trim(), 'Mostrou interesse');
      const b = core.ativAdd({ ativ: a }, 'venda', { v: 1500, d: '2026-12-20' }); eq(b.length, 2); eq(b[1].v, 1500); eq(b[1].d, '2026-12-20');
      eq(core.ativAdd({}, 'conversa').length, 1, 'lead sem histórico começa a lista');
    });
    t('atividades: registros inválidos são ignorados', () => {
      antes(); const x = { ativ: [{ d: '2026-12-20', t: 'conversa' }, { d: 'ontem', t: 'conversa' }, { d: '2026-12-21', t: 'invento' }, null, { t: 'venda' }] };
      eq(core.ativLista(x).length, 1); eq(core.ativLista({}).length, 0); eq(core.ativLista(null).length, 0);
    });
    t('atividades: cada mudança de etapa vira o registro certo', () => {
      antes();
      eq(core.ativDaEtapa('lead', 'contato'), 'conversa'); eq(core.ativDaEtapa('contato', 'proposta'), 'proposta'); eq(core.ativDaEtapa('proposta', 'negociacao'), 'conversa');
      eq(core.ativDaEtapa('negociacao', 'cliente'), 'venda'); eq(core.ativDaEtapa('contato', 'perdido'), 'perdido');
      eq(core.ativDaEtapa('contato', 'contato'), null, 'sem mudança não registra'); eq(core.ativDaEtapa('cliente', 'saiu'), null, 'cliente que sai não é venda perdida');
    });
    t('indicadores: semana vai de segunda a domingo e o mês é o calendário', () => {
      antes(); const s = core.periodoCrm('semana'), m = core.periodoCrm('mes');
      eq(s.de, '2026-12-14'); eq(s.ate, '2026-12-20'); eq(s.deAnt, '2026-12-07'); eq(s.ateAnt, '2026-12-13');
      eq(m.de, '2026-12-01'); eq(m.ate, '2026-12-31'); eq(m.deAnt, '2026-11-01'); eq(m.ateAnt, '2026-11-30'); eq(m.rotulo, 'dezembro de 2026');
      eq(core.periodoCrm('semana', '2026-12-20').de, '2026-12-14', 'domingo ainda é a mesma semana'); eq(core.periodoCrm('semana', '2026-12-21').de, '2026-12-21', 'segunda abre a semana seguinte');
      eq(core.periodoCrm('mes', '2026-02-10').ate, '2026-02-28');
    });
    t('indicadores: conta por tipo, soma o valor das vendas e respeita os limites do período', () => {
      antes();
      const L = [{ id: 'a', ativ: [{ d: '2026-12-14', t: 'contato' }, { d: '2026-12-15', t: 'conversa' }, { d: '2026-12-16', t: 'reuniao' }, { d: '2026-12-20', t: 'venda', v: 2000 }, { d: '2026-12-13', t: 'conversa' }, { d: '2026-12-21', t: 'conversa' }] },
        { id: 'b', ativ: [{ d: '2026-12-15', t: 'contato' }, { d: '2026-12-15', t: 'proposta' }, { d: '2026-12-17', t: 'venda', v: 1000 }, { d: '2026-12-17', t: 'perdido' }] }, { id: 'c' }];
      const r = core.ativIndicadores(L, '2026-12-14', '2026-12-20');
      eq(r.contato, 2); eq(r.conversa, 1, 'dias 13 e 21 ficam de fora'); eq(r.reuniao, 1); eq(r.proposta, 1); eq(r.venda, 2); eq(r.perdido, 1); eq(r.vendaValor, 3000); eq(r.total, 8);
      eq(r.dias['2026-12-15'], 3); eq(Object.keys(r.dias).length, 5);
      eq(core.ativIndicadores([], '2026-12-14', '2026-12-20').total, 0); eq(core.ativIndicadores(null, '2026-12-14', '2026-12-20').venda, 0);
    });
    t('indicadores: lista dos últimos registros traz o lugar de cada um para poder apagar', () => {
      antes(); const L = [{ id: 'a', nome: 'A', ativ: [{ d: '2026-12-21', t: 'contato' }, { d: '2026-12-23', t: 'reuniao', n: 'ok' }] }, { id: 'b', nome: 'B', ativ: [{ d: '2026-12-24', t: 'conversa' }] }];
      const r = core.ativRecentes(L, '2026-12-21', '2026-12-27', 10);
      eq(r.map(x => x.nome + x.t), ['Bconversa', 'Areuniao', 'Acontato'], 'mais novo primeiro'); eq(r[1].i, 1); eq(core.ativRecentes(L, '2026-12-21', '2026-12-27', 2).length, 2);
    });

    /* financeiro: previsão do mês */
    t('financeiro: soma só clientes ativos e ordena do maior para o menor', () => {
      antes();
      const L = [
        { id: 'a', nome: 'Alfa', etapa: 'cliente', valor: 2000, servicos: 'Tráfego pago, Social media' },
        { id: 'b', nome: 'Beta', etapa: 'cliente', valor: 3500, servicos: 'Tráfego pago' },
        { id: 'c', nome: 'Gama', etapa: 'cliente', valor: 1000, servicos: 'Tráfego pago, Social media' },
        { id: 'd', nome: 'Delta', etapa: 'proposta', valor: 9000, servicos: 'Tráfego pago' },
        { id: 'e', nome: 'Épsilon', etapa: 'saiu', valor: 5000 },
        { id: 'f', nome: 'Zeta', etapa: 'perdido', valor: 700 }
      ];
      const f = core.fatPrevisao(L, [], '2026-12-16');
      eq(f.total, 6500, 'só Alfa, Beta e Gama'); eq(f.ativos, 3); eq(f.comValor, 3);
      eq(f.linhas.map(x => x.nome), ['Beta', 'Alfa', 'Gama']);
      eq(Math.round(f.ticket), 2167); eq(Math.round(f.linhas[0].pct), 54);
      eq(Math.round(f.top1), 54); eq(Math.round(f.top3), 100);
      eq(f.mes, 'dezembro de 2026'); eq(f.de, '2026-12-01'); eq(f.ate, '2026-12-31');
      eq(f.pipeline.abertos, 1); eq(f.pipeline.valor, 9000); eq(f.pipeline.negociacao, 0); eq(f.pipeline.nNegociacao, 0);
    });
    t('financeiro: agrupa por pacote de serviços e trata pacote vazio', () => {
      antes();
      const L = [
        { id: 'a', nome: 'A', etapa: 'cliente', valor: 2000, servicos: 'Tráfego pago, Social media' },
        { id: 'b', nome: 'B', etapa: 'cliente', valor: 1000, servicos: 'Tráfego pago,  Social media ' },
        { id: 'c', nome: 'C', etapa: 'cliente', valor: 500, servicos: 'Cliente oculto' },
        { id: 'd', nome: 'D', etapa: 'cliente', valor: 500, servicos: '' }
      ];
      const f = core.fatPrevisao(L, [], '2026-12-16');
      eq(f.pacotes.map(x => x.nome), ['Tráfego pago + Gestão de redes sociais', 'Cliente oculto', 'Serviços a definir']);
      eq(f.pacotes[0].n, 2); eq(f.pacotes[0].valor, 3000); eq(Math.round(f.pacotes[0].pct), 75);
      eq(f.pacotes.reduce((s, x) => s + x.valor, 0), f.total, 'pacotes somam o total');
    });
    t('financeiro: avisa valores faltando, muito baixos e clientes da Operação fora da previsão', () => {
      antes();
      const L = [
        { id: 'a', nome: 'Alfa', etapa: 'cliente', valor: 1500 },
        { id: 'b', nome: 'Beta', etapa: 'cliente', valor: 1 },
        { id: 'c', nome: 'Gama', etapa: 'cliente', valor: 0 },
        { id: 'd', nome: 'Delta', etapa: 'cliente' },
        { id: 'e', nome: 'Épsilon', etapa: 'cliente', valor: 'abc' },
        { id: 'g', nome: 'Saiu Ltda', etapa: 'saiu', valor: 0 }
      ];
      const OP = [{ id: 'a', nome: 'Alfa' }, { id: 'zz', nome: ' beta ' }, { id: 'g', nome: 'Saiu Ltda' }, { id: 'h', nome: 'Sem ficha' }];
      const f = core.fatPrevisao(L, OP, '2026-12-16');
      eq(f.total, 1501, 'valor 1 entra na soma, mas é sinalizado'); eq(f.ativos, 5); eq(f.comValor, 2);
      eq(f.semValor.map(x => x.nome), ['Gama', 'Delta', 'Épsilon']);
      eq(f.conferir.map(x => x.nome), ['Beta']);
      eq(f.foraDaPrevisao.map(x => x.nome), ['Saiu Ltda', 'Sem ficha'], 'nome igual (sem caixa e espaços) conta como ativo');
      eq(core.VALOR_BAIXO, 100);
    });
    t('financeiro: vendas fechadas no mês e casos vazios', () => {
      antes();
      const L = [
        { id: 'a', nome: 'A', etapa: 'cliente', valor: 1000, ativ: [{ d: '2026-12-03', t: 'venda', v: 1000 }, { d: '2026-12-02', t: 'conversa' }] },
        { id: 'b', nome: 'B', etapa: 'cliente', valor: 800, ativ: [{ d: '2026-11-30', t: 'venda', v: 800 }] },
        { id: 'c', nome: 'C', etapa: 'cliente', valor: 700, ativ: [{ d: '2026-12-15', t: 'venda', v: 700 }] }
      ];
      const f = core.fatPrevisao(L, [], '2026-12-16');
      eq(f.vendasMes.n, 2); eq(f.vendasMes.valor, 1700, 'novembro fica de fora');
      const v = core.fatPrevisao([], [], '2026-12-16');
      eq(v.total, 0); eq(v.ticket, 0); eq(v.linhas, []); eq(v.pacotes, []); eq(v.top1, 0); eq(v.top3, 0);
      const n = core.fatPrevisao(null, undefined, '2026-12-16'); eq(n.total, 0);
    });

    t('conta própria: continua cliente, mas fica fora de faturamento, contagens, origens e indicadores', () => {
      antes();
      const L = [
        { id: 'a', nome: 'Alfa', etapa: 'cliente', valor: 3000, servicos: 'Tráfego pago', origem: 'Indicação', ativ: [{ d: '2026-12-10', t: 'venda', v: 3000 }] },
        { id: 'k', nome: 'Kaique Madeira', etapa: 'cliente', valor: 1, propria: true, origem: 'Indicação', ativ: [{ d: '2026-12-11', t: 'venda', v: 1 }, { d: '2026-12-12', t: 'reuniao' }] },
        { id: 'v', nome: 'Vizor Consultoria', etapa: 'cliente', valor: 0, propria: true },
        { id: 'o', nome: 'Aberto', etapa: 'proposta', valor: 1000, propria: true }
      ];
      const OP = [{ id: 'a', nome: 'Alfa' }, { id: 'k', nome: 'Kaique Madeira' }, { id: 'v', nome: 'Vizor Consultoria' }];
      ok(core.contaPropria(L[1]) && !core.contaPropria(L[0]) && !core.contaPropria(null));
      const f = core.fatPrevisao(L, OP, '2026-12-16');
      eq(f.total, 3000); eq(f.ativos, 1); eq(f.ticket, 3000); eq(f.linhas.length, 1);
      eq(f.semValor, [], 'conta própria sem valor não pede valor'); eq(f.conferir, [], 'nem valor baixo');
      eq(f.foraDaPrevisao, [], 'continuam na Operação sem aparecer como fora da previsão');
      eq(f.proprias.map(x => x.nome), ['Kaique Madeira', 'Vizor Consultoria']);
      eq(f.vendasMes.n, 1); eq(f.vendasMes.valor, 3000); eq(f.pipeline.abertos, 0);
      const r = core.crmResumo(L); eq(r.clientes, 1); eq(r.abertos, 0); eq(r.valorAberto, 0);
      eq(core.crmOrigens(L), [{ origem: 'Indicação', total: 1, clientes: 1 }]);
      const ind = core.ativIndicadores(L, '2026-12-01', '2026-12-31'); eq(ind.venda, 1); eq(ind.reuniao, 0); eq(ind.total, 1);
      eq(core.ativRecentes(L, '2026-12-01', '2026-12-31', 10).map(x => x.nome), ['Alfa']);
    });

    /* backup */
    t('backup: exporta e valida de volta', () => {
      antes(); const S = estado(); S.acoes['a_2026-12'] = { relMes: true };
      const b = core.exportarTudo(S); eq(core.validarBackup(JSON.parse(JSON.stringify(b))), []); eq(b.acoes[0].id, 'a_2026-12');
      b.acoes.push({ id: 'fantasma_2026-12' }); ok(core.validarBackup(b).length === 1, 'detecta registro órfão');
      ok(core.validarBackup({}).length > 0); ok(core.validarBackup(null).length > 0);
    });
    t('backup: CSV de clientes tem uma linha por cliente', () => {
      antes(); const S = estado(); eq(core.csvClientes(S, '2026-12').split('\r\n').length, 4);
    });

    t('setinha do funil: próxima etapa de cada cartão', () => {
      eq(core.proxEtapa('lead'), 'contato'); eq(core.proxEtapa('contato'), 'proposta'); eq(core.proxEtapa('proposta'), 'negociacao'); eq(core.proxEtapa('negociacao'), 'cliente');
      eq(core.proxEtapa('cliente'), null); eq(core.proxEtapa('perdido'), null); eq(core.proxEtapa('saiu'), null);
    });
    t('setinha do funil: avançar registra a atividade, zera o retorno e atualiza o último contato', () => {
      antes();
      const x = { etapa: 'lead', proxData: '2026-12-20', ultimoToque: '2026-11-01', ativ: [{ d: '2026-12-10', t: 'contato', v: 0, n: '' }] };
      const c = core.leadAvanca(x, 'contato', HOJE);
      eq(c.etapa, 'contato'); eq(c.proxData, ''); eq(c.ultimoToque, HOJE);
      eq(c.ativ.length, 2); eq(c.ativ[1].t, 'conversa'); eq(c.ativ[1].d, HOJE);
      eq(x.ativ.length, 1, 'não altera o lead original');
      eq(core.leadAvanca({ etapa: 'contato', ativ: [] }, 'proposta', HOJE).ativ[0].t, 'proposta');
      eq(core.leadAvanca({ etapa: 'proposta', ativ: [] }, 'negociacao', HOJE).ativ[0].t, 'conversa');
    });

    t('esperando você: marca vale em qualquer etapa menos perdido e saiu', () => {
      eq(core.esperaAtiva({ espera: true, etapa: 'lead' }), true); eq(core.esperaAtiva({ espera: true, etapa: 'cliente' }), true);
      eq(core.esperaAtiva({ espera: true, etapa: 'perdido' }), false); eq(core.esperaAtiva({ espera: true, etapa: 'saiu' }), false);
      eq(core.esperaAtiva({ espera: false, etapa: 'lead' }), false); eq(core.esperaAtiva({ etapa: 'lead' }), false);
    });
    t('esperando você: entra no esperando você, primeiro e com o que ele espera', () => {
      antes();
      const S0 = {}, lista = [
        { id: 'a', nome: 'Alfa', etapa: 'proposta', proxData: '2026-12-10', ultimoToque: '2026-12-01' },
        { id: 'b', nome: 'Beta', etapa: 'cliente', espera: true, esperaO: 'Enviar o relatório', esperaDesde: '2026-12-13' },
        { id: 'c', nome: 'Gama', etapa: 'lead', espera: true, esperaDesde: HOJE, ultimoToque: '2026-12-01' },
        { id: 'd', nome: 'Delta', etapa: 'perdido', espera: true }];
      const f = core.crmFollowups(S0, lista);
      eq(f.map(x => x.cliente), ['Beta', 'Gama', 'Alfa']);
      eq(f[0].tipo, 'espera'); eq(f[0].dias, 3); eq(f[0].n, 'crit'); eq(f[0].o, 'Enviar o relatório'); eq(f[0].texto, 'Esperando você: Enviar o relatório (há 3 dias)');
      eq(f[1].dias, 0); eq(f[1].n, 'warn'); eq(f[1].texto, 'Esperando você');
      eq(f.filter(x => x.contatoId === 'c').length, 1, 'um aviso só por lead');
      const p = core.crmProspeccao(S0, lista);
      eq(p.fila.map(x => x.id).slice(0, 2), ['b', 'c']);
    });

    t('serviços: lista oficial tem os 12 serviços da Vizor', () => {
      eq(core.SERVICOS.length, 12); eq(core.SERVICOS[2], 'Tráfego pago'); eq(core.SERVICOS[3], 'Gestão de redes sociais'); eq(core.SERVICOS[11], 'Projetos sob medida');
    });
    t('serviços: texto antigo é reconhecido e fica na ordem da lista', () => {
      const d = core.servicosDe('Social media, Tráfego pago');
      eq(d.itens, ['Tráfego pago', 'Gestão de redes sociais']); eq(d.extras, []);
      eq(core.servicosDe('Tráfego + social').itens, ['Tráfego pago', 'Gestão de redes sociais']);
      eq(core.servicosDe('Site; vídeo').itens, ['Produção de vídeos', 'Desenvolvimento de sites']);
      eq(core.servicosDe('CRM').itens, ['Desenvolvimento de CRM']); eq(core.servicosDe('Treinamento de vendas').itens, ['Treinamentos']);
      eq(core.servicosDe('Gestão de marca, Estratégia de marketing').itens, ['Estratégia de marketing', 'Gestão de marca']);
      eq(core.servicosDe('').itens, []); eq(core.servicosDe(null).extras, []);
    });
    t('serviços: o que não encaixa na lista não se perde', () => {
      const d = core.servicosDe('Cliente oculto, Padaria, padaria, Algo novo');
      eq(d.itens, ['Cliente oculto']); eq(d.extras, ['Padaria', 'Algo novo']);
      eq(core.servicosTexto(d.itens, d.extras), 'Cliente oculto, Padaria, Algo novo');
      eq(core.servicosDe(core.servicosTexto(d.itens, d.extras)).extras, ['Padaria', 'Algo novo'], 'ida e volta');
    });
    t('financeiro: análise por serviço separa tráfego mesmo quando vem junto com social media', () => {
      antes();
      const L = [
        { id: 'a', nome: 'A', etapa: 'cliente', valor: 2000, servicos: 'Tráfego pago, Social media' },
        { id: 'b', nome: 'B', etapa: 'cliente', valor: 1000, servicos: 'Tráfego pago' },
        { id: 'c', nome: 'C', etapa: 'cliente', valor: 500, servicos: 'Gestão de redes sociais, Cliente oculto' },
        { id: 'd', nome: 'D', etapa: 'cliente', servicos: '' },
        { id: 'e', nome: 'E', etapa: 'cliente', valor: 700, servicos: 'Padaria' },
        { id: 'f', nome: 'F', etapa: 'cliente', valor: 100, servicos: 'Tráfego pago', propria: true },
        { id: 'g', nome: 'G', etapa: 'proposta', valor: 900, servicos: 'Tráfego pago' }
      ];
      const f = core.fatPrevisao(L, [], '2026-12-16');
      const n = nome => (f.porServico.find(k => k.nome === nome) || {}).n;
      eq(f.ativos, 5); eq(n('Tráfego pago'), 2); eq(n('Gestão de redes sociais'), 2); eq(n('Cliente oculto'), 1); eq(n('Treinamentos'), undefined, 'sem cliente não aparece');
      eq(f.porServico.map(k => k.nome).slice(0, 2), ['Gestão de redes sociais', 'Tráfego pago'], 'mais clientes primeiro, empate por nome');
      eq(f.porServico[0].clientes, ['A', 'C']); eq(Math.round(f.porServico[0].pct), 40);
      eq(f.semServico.map(x => x.nome), ['D', 'E']); eq(f.servExtras, [{ id: 'e', nome: 'E', texto: 'Padaria' }]);
    });
    t('converter lead em cliente reconhece Gestão de redes sociais como social', () => {
      const c = core.converterEmCliente({ id: 'x', nome: 'X', servicos: 'Tráfego pago, Gestão de redes sociais, Cliente oculto' });
      eq(c.trafego, true); eq(c.social, true); eq(c.outros, true); eq(c.outrosTxt, 'Cliente oculto');
      const d = core.converterEmCliente({ id: 'y', nome: 'Y', servicos: 'Cliente oculto' });
      eq(d.trafego, false); eq(d.social, false);
    });
    t('filtro por responsável: área, projeto, item do mês e quem não aparece', () => {
      const c1 = { id: 'a', nome: 'A', resp: { gestao: 'Kaique', social: 'Camilly', trafego: '' } };
      const c2 = { id: 'b', nome: 'B', resp: { gestao: 'Kaique' }, projetos: [{ id: 'p1', nome: 'Site', resp: 'Edvaldo', acoes: [{ id: 'x', resp: 'Ana Clara' }] }] };
      const c3 = { id: 'c', nome: 'C' };
      const S = { acoes: { 'c_2026-12': { conteudos: [{ t: '', resp: 'Duda' }], extras: [{ t: 'x', resp: 'Bruna' }], outrosAcoes: [{ resp: 'Lia' }], ed: { ru: { resp: 'Ju' } } } } };
      eq(core.clienteTemResp(S, c1, '2026-12', 'Camilly'), true); eq(core.clienteTemResp(S, c1, '2026-12', 'Kaique'), true);
      eq(core.clienteTemResp(S, c1, '2026-12', 'Edvaldo'), false, 'quem não aparece fica de fora');
      eq(core.clienteTemResp(S, c2, '2026-12', 'Edvaldo'), true, 'responsável do projeto'); eq(core.clienteTemResp(S, c2, '2026-12', 'Ana Clara'), true, 'responsável de ação do projeto');
      ['Duda', 'Bruna', 'Lia', 'Ju'].forEach(n => eq(core.clienteTemResp(S, c3, '2026-12', n), true, n));
      eq(core.clienteTemResp(S, c3, '2027-01', 'Duda'), false, 'itens do mês só valem no mês mostrado');
      eq(core.clienteTemResp(S, c3, '2026-12', ''), false); eq(core.clienteTemResp(S, null, '2026-12', 'Kaique'), false);
      eq(core.clienteTemResp({}, c1, '2026-12', 'Camilly'), true, 'sem dados do mês continua valendo a área');
    });
    t('nomes do filtro: equipe e quem já aparece nos clientes, sem repetir e em ordem', () => {
      eq(core.nomesResponsaveis([{ resp: { gestao: 'Kaique', social: 'Zé' } }, { resp: { trafego: 'Ana' } }, {}], ['Kaique', 'Camilly']), ['Ana', 'Camilly', 'Kaique', 'Zé']);
      eq(core.nomesResponsaveis(null, null), []);
    });

    return {
      itens: T,
      rodar() {
        const res = [];
        T.forEach(x => { try { core.setHoje(HOJE); x.fn(); res.push({ nome: x.nome, ok: true }); } catch (e) { res.push({ nome: x.nome, ok: false, erro: e.message }); } });
        core.setHoje(null);
        return res;
      }
    };
  };
});
