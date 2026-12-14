const API = 'https://script.google.com/macros/s/AKfycbwrFLkMuAnheBlbxor-0XMFmq5t1PYI48M9hyF3EuRFXiRsH7W030fS_jfGCvmkJD46/exec';
const REGIOES = ['Barra do Piraí','Barra Mansa','Itatiaia','Pinheiral','Piraí','Porto Real','Quatis','Resende','Rio Claro','Rio das Flores','Valença','Volta Redonda'];
let token = sessionStorage.getItem('token'), dados = null, ocupado = false;

const $ = id => document.getElementById(id);
const v = id => $(id).value.trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const opts = a => a.map(x => `<option>${x}</option>`).join('');
const brl = n => Number(n).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
const btn = (texto, acao, p) => `<button class="${p ? 'p' : ''}" onclick="${acao}">${texto}</button>`;
const agir = (acao, id, extra) => enviar({acao, id, ...extra});

async function enviar(corpo) {
  if (ocupado) return;
  ocupado = true; $('msg').textContent = 'Carregando…';
  try {
    // text/plain evita o bloqueio de CORS no Apps Script
    const r = await fetch(API, {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: JSON.stringify({...corpo, token})});
    const j = await r.json();
    if (!j.ok) throw Error(j.erro);
    $('msg').textContent = '';
    if (j.dados.token) { token = j.dados.token; sessionStorage.setItem('token', token); ocupado = false; return enviar({acao: 'listar'}); }
    if (j.dados === true) $('msg').textContent = 'Cadastro feito. Agora entre.';
    else { dados = j.dados; render(); }
  } catch (e) {
    $('msg').textContent = e instanceof TypeError ? 'Sem conexão com o servidor.' : e.message;
    if (e.message === 'Sessão expirada') sair();
  } finally { ocupado = false; }
}
function sair() { sessionStorage.removeItem('token'); token = dados = null; render(); }
const login = () => enviar({acao: 'login', email: v('email'), senha: v('senha')});
const cadastrar = () => enviar({acao: 'cadastrar', nome: v('nome'), email: v('nemail'), senha: v('nsenha'), 
  especialidades: v('esps'), regiao: [...document.querySelectorAll('[name=cid]:checked')].map(e => e.value).join(', ')});
const novo = () => enviar({acao: 'novo', cliente: v('cli'), telefone: v('tel'), tipo: v('tipo'), especialidade: v('esp'), kit: v('kit'), modalidade: v('mod'),
  endereco: v('end'), regiao: v('reg')});

function card(c) {
  const p = dados.eu.perfil, id = `'${c.id}'`;
  const kit = dados.kits.find(k => k.id === c.kit) || {};
  let a = '';
  if (p === 'instalador') {
    const passo = {'aceito': ['caminho', 'Estou a caminho'], 'a caminho': ['iniciar', 'Iniciar atendimento']}[c.status];
    if (c.status === 'oferecido') a = btn('Aceitar', `agir('aceitar',${id})`, 1) + btn('Recusar', `agir('recusar',${id})`);
    if (passo) a = btn(passo[1], `agir('${passo[0]}',${id})`, 1);
    if (c.status === 'em atendimento') a = `<input id="eq${c.id}" placeholder="Equipamento e nº de série">` +
      btn('Registrar equipamento', `agir('equipamento',${id},{descricao:v('eq${c.id}')})`) + btn('Informar conclusão', `agir('concluir',${id})`, 1);
  }
  if (p === 'admin' && c.status === 'aguardando validação') a = btn('Confirmar conclusão', `agir('confirmar',${id})`, 1);
  if (p === 'admin' && c.status === 'concluído' && !c.nota) a = `<select id="nt${c.id}">${opts([5, 4, 3, 2, 1])}</select><input id="cm${c.id}" placeholder="Comentário do cliente">` +
    btn('Registrar avaliação do cliente', `agir('avaliar',${id},{nota:v('nt${c.id}'),comentario:v('cm${c.id}')})`, 1);
  if (p === 'admin') {
    if (c.status === 'aguardando atribuição') a += btn('Buscar instalador', `agir('redistribuir',${id})`, 1);
    if (c.status === 'concluído' && c.tipo === 'Instalação') {
      if (!c.comissao) a += `<input id="bs${c.id}" type="number" placeholder="Base de cálculo (R$)">` + btn('Salvar base', `agir('base',${id},{base:v('bs${c.id}')})`);
      else if (!c.pago) a += btn('Marcar como pago', `agir('pagar',${id})`);
    }
  }
  return `<div class="card"><b>${esc(c.tipo)}: ${esc(c.especialidade)}</b><div>${esc(c.status)} ${esc(c.instaladorNome)}</div>
    <div>${c.endereco ? esc(c.clienteNome) + ', ' + esc(c.telefone) + ', ' + esc(c.endereco) : 'Endereço liberado após o aceite'} (${esc(c.regiao)})</div>
    <div>${esc(kit.nome)}, ${c.modalidade === 'venda' ? 'venda' : 'locação'}</div>
    ${c.prazo ? `<div>Prazo: ${new Date(c.prazo).toLocaleString('pt-BR')}</div>` : ''}
    ${c.comissao ? `<div>Comissão: ${brl(c.comissao)} (${c.pago ? 'paga' : 'prevista'})</div>` : ''}
    ${c.nota ? `<div>Avaliação: ${c.nota}/5 ${esc(c.comentario)}</div>` : ''}
    ${c.equipamentos.map(e => `<div>${esc(e.id)}: ${esc(e.descricao)}</div><div class="qr" data-q="${esc(e.id)}"></div>`).join('')}${a}</div>`;
}

function render() {
  document.body.className = dados ? 'dentro' : 'login';
  if (!dados) {
    $('app').innerHTML = `<div class="palco"><div class="painel">
      <input id="email" type="email" placeholder="✉  E-mail"><input id="senha" type="password" placeholder="🔒  Senha">${btn('Entrar', 'login()', 1)}
      <h2>✎ Cadastro de instalador</h2><input id="nome" placeholder="👤  Nome"><input id="nemail" type="email" placeholder="✉  E-mail"><input id="nsenha" type="password" placeholder="🔒  Senha (8 ou mais)">
      <select id="esps">${opts(['Câmeras', 'Alarmes', 'Câmeras, Alarmes, Manutenção'])}</select>
      <details><summary>Cidades que você atende</summary>${REGIOES.map(r => `<label><input type="checkbox" name="cid" value="${r}"> ${r}</label>`).join('')}</details>
      <button class="azul" onclick="cadastrar()">Cadastrar</button></div></div>`;
    return;
  }
  const {eu, kits, chamados, parceiros} = dados;
  let h = `<h2>${esc(eu.nome)}</h2>${btn('Atualizar', "enviar({acao:'listar'})")}${btn('Sair', 'sair()')}`;
  if (eu.perfil === 'admin') h += `<h2>Novo chamado</h2><div class="card"><input id="cli" placeholder="Nome do cliente"><input id="tel" placeholder="Telefone do cliente"><input id="end" placeholder="Endereço"><select id="reg">${opts(REGIOES)}</select>
    <select id="tipo">${opts(['Instalação', 'Manutenção'])}</select><select id="esp">${opts(['Câmeras', 'Alarmes'])}</select>
    <select id="kit">${kits.map(k => `<option value="${esc(k.id)}">${esc(k.nome)}</option>`).join('')}</select>
    <select id="mod"><option value="locacao">Locação</option><option value="venda">Venda</option></select>${btn('Abrir chamado', 'novo()', 1)}</div>`;
  if (eu.perfil === 'instalador') h += `<p>${eu.aprovado ? 'Cadastro aprovado' : 'Aguardando aprovação'}</p>` + btn(eu.disponivel ? 'Pausar chamados' : 'Receber chamados', "agir('disponivel')");
  if (eu.perfil === 'admin') h += '<h2>Parceiros</h2>' + parceiros.map(u => `<div class="card">${esc(u.nome)}: ${esc(u.especialidades)} (${esc(u.regiao)})<br>${btn(u.aprovado ? 'Suspender' : 'Aprovar', `agir('aprovar','${u.id}')`)}</div>`).join('') +
    '<h2>Preços dos kits</h2>' + kits.map(k => `<div class="card">${esc(k.nome)}<input id="v${k.id}" type="number" value="${esc(k.venda)}" placeholder="Venda (R$)"><input id="l${k.id}" type="number" value="${esc(k.locacao)}" placeholder="Mensalidade (R$)">${btn('Salvar preços', `agir('kit','${k.id}',{venda:v('v${k.id}'),locacao:v('l${k.id}')})`)}</div>`).join('');
  $('app').innerHTML = h + '<h2>Chamados</h2>' + (chamados.map(card).join('') || '<div class="card">Nenhum chamado ainda.</div>');
  if (window.QRCode) document.querySelectorAll('[data-q]').forEach(e => new QRCode(e, {text: e.dataset.q, width: 96, height: 96}));
}
render();
if (token) enviar({acao: 'listar'});
