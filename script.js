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
 regiao: [...document.querySelectorAll('[name=cid]:checked')].map(e => e.value).join(', ')});
const CAMPOS = ['cli', 'tel', 'end', 'reg', 'tipo', 'alarme', 'simples', 'externo', 'barreira', 'sistema', 'c200', 'c500', 'cameras', 'cabeados', 'semfio'];
const novo = () => {
  const f = Object.fromEntries(CAMPOS.map(k => [k, v(k)]));
  enviar({...f, acao: 'novo', cliente: f.cli, telefone: f.tel, endereco: f.end, regiao: f.reg});
};
const ganho = () => (v('cameras') * 70) + (v('cabeados') * 50) + (v('semfio') * 30);
const previa = () => $('previa').textContent = 'Instalador vai ganhar ' + brl(v('tipo') === 'Instalação' ? ganho() : 0);
const campo = (id, rotulo, valor) => `<label>${rotulo}<input id="${id}" type="number" min="0" value="${esc(valor || 0)}" oninput="if($('previa'))previa()"></label>`;
async function trocarSenha() {
  if (v('nova') !== v('nova2')) { $('msg').textContent = 'As novas senhas não conferem.'; return; }
  await enviar({acao: 'senha', atual: v('atual'), nova: v('nova')});
  if (!$('msg').textContent) $('msg').textContent = 'Senha alterada.';
}

function card(c) {
  const p = dados.eu.perfil, id = `'${c.id}'`;
  let a = '';
  if (p === 'instalador') {
    const passo = {'aceito': ['caminho', 'Estou a caminho'], 'a caminho': ['iniciar', 'Iniciar atendimento']}[c.status];
    if (c.status === 'oferecido') a = btn('Aceitar', `agir('aceitar',${id})`, 1) + btn('Recusar', `agir('recusar',${id})`);
    if (passo) a = btn(passo[1], `agir('${passo[0]}',${id})`, 1);
    if (c.status === 'em atendimento') a = `<input id="eq${c.id}" placeholder="Equipamento e nº de série">` +
      btn('Registrar equipamento', `agir('equipamento',${id},{descricao:v('eq${c.id}')})`) + btn('Informar conclusão', `agir('concluir',${id})`, 1);
  } else {
    if (c.status === 'aguardando validação') {
      const q = c.tipo === 'Instalação' ? '<p>Confira o que foi instalado:</p>' + campo('a' + c.id, 'Câmeras', c.cameras) + campo('b' + c.id, 'Sensores cabeados', c.cabeados) + campo('s' + c.id, 'Sensores sem fio', c.semfio) : '';
      a = q + btn('Confirmar conclusão', c.tipo === 'Instalação' ? `agir('confirmar',${id},{cameras:v('a${c.id}'),cabeados:v('b${c.id}'),semfio:v('s${c.id}')})` : `agir('confirmar',${id})`, 1);
    }
    if (c.status === 'concluído' && !c.nota) a += `<select id="nt${c.id}">${opts([5, 4, 3, 2, 1])}</select><input id="cm${c.id}" placeholder="Comentário do cliente">` +
      btn('Registrar avaliação', `agir('avaliar',${id},{nota:v('nt${c.id}'),comentario:v('cm${c.id}')})`);
    if (c.status === 'aguardando atribuição') a += btn('Buscar instalador', `agir('redistribuir',${id})`, 1);
    if (c.comissao && !c.pago) a += btn('Marcar como pago', `agir('pagar',${id})`);
  }
  return `<div class="card"><b>${esc(c.tipo)}</b><div>${esc(c.status)} ${esc(c.instaladorNome)}</div>
    <div>${c.endereco ? esc(c.clienteNome) + ', ' + esc(c.telefone) + ', ' + esc(c.endereco) : 'Endereço liberado após o aceite'} (${esc(c.regiao)})</div>
    ${c.tipo === 'Instalação' ? `<div>${esc(c.itens)}</div><div>Pontos: ${+c.cameras} câmeras, ${+c.cabeados} sensores cabeados, ${+c.semfio} sem fio</div>
    <p><b>${p === 'admin' ? 'Instalador ganha' : 'Você vai ganhar'} ${brl(c.ganho || 0)}</b>${c.pago ? ' (pago)' : ''}</p>` : ''}
    ${p === 'admin' && c.valor ? `<div>Mensalidade do cliente: ${brl(c.valor)}</div>` : ''}
    ${c.prazo ? `<div>Prazo: ${new Date(c.prazo).toLocaleString('pt-BR')}</div>` : ''}
    ${c.nota ? `<div>Avaliação: ${+c.nota}/5 ${esc(c.comentario)}</div>` : ''}
    ${c.equipamentos.map(e => `<div>${esc(e.id)}: ${esc(e.descricao)}</div><div class="qr" data-q="${esc(e.id)}"></div>`).join('')}${a}</div>`;
}

function indicacoes() {
  const admin = dados.eu.perfil === 'admin', lista = dados.indicacoes;
  const parte = i => i.mensalidade * i.percentual / 100;
  const form = `<div class="card">Trouxe um cliente para monitoramento ou locação de câmeras? Cadastre aqui.<select id="iserv">${opts(['Monitoramento', 'Locação de câmeras'])}</select><input id="icli" placeholder="Nome do cliente"><input id="itel" placeholder="Telefone"><input id="iend" placeholder="Endereço">${btn('Enviar indicação', "enviar({acao:'indicar',servico:v('iserv'),cliente:v('icli'),telefone:v('itel'),endereco:v('iend')})", 1)}</div>`;
  const total = lista.reduce((t, i) => t + (i.status === 'ativo' ? parte(i) : 0), 0);
  return '<h2>Clientes indicados</h2>' + (admin ? '' : form + `<p>Sua parte por mês: <b>${brl(total)}</b></p>`) + lista.map(i => {
    let a = '';
    if (admin && i.status === 'pendente') a = `<input id="m${i.id}" type="number" min="0" step="0.01" placeholder="Mensalidade (R$)">` + btn('Ativar', `agir('ativar','${i.id}',{mensalidade:v('m${i.id}')})`, 1);
    if (admin && i.status === 'ativo') a = btn('Registrar repasse do mês', `agir('repasse','${i.id}')`, 1);
    if (admin && i.status !== 'encerrado') a += btn('Encerrar', `agir('encerrar','${i.id}')`);
    return `<div class="card"><b>${esc(i.cliente)}</b> (${esc(i.status)})<div>${esc(i.servico)}</div><div>${esc(i.telefone)}, ${esc(i.endereco)}</div>${admin ? `<div>Indicado por ${esc(i.instaladorNome)}</div>` : ''}
      ${i.mensalidade ? `<div>${+i.percentual}% de ${brl(i.mensalidade)} = <b>${brl(parte(i))}</b> por mês</div>` : ''}${i.pagos ? `<div>Meses pagos: ${esc(i.pagos)}</div>` : ''}${a}</div>`;
  }).join('');
}

function render() {
  document.body.className = dados ? 'dentro' : 'login';
  if (!dados) {
    $('app').innerHTML = `<div class="palco"><div class="painel">
      <input id="email" type="email" placeholder="✉  E-mail"><input id="senha" type="password" placeholder="🔒  Senha">${btn('Entrar', 'login()', 1)}
      <h2>✎ Cadastro de instalador</h2><input id="nome" placeholder="👤  Nome"><input id="nemail" type="email" placeholder="✉  E-mail"><input id="nsenha" type="password" placeholder="🔒  Senha (8 ou mais)">
      <details><summary>Cidades que você atende</summary>${REGIOES.map(r => `<label><input type="checkbox" name="cid" value="${r}"> ${r}</label>`).join('')}</details>
      <button class="azul" onclick="cadastrar()">Cadastrar</button></div></div>`;
    return;
  }
  const {eu, chamados, parceiros} = dados;
  let h = `<h2>${esc(eu.nome)}</h2>${btn('Atualizar', "enviar({acao:'listar'})")}${btn('Sair', 'sair()')}`;
  if (eu.perfil === 'instalador') {
    const soma = pago => chamados.reduce((t, c) => t + (!!c.pago === pago ? +c.comissao || 0 : 0), 0);
    h += `<p>${eu.aprovado ? 'Cadastro aprovado' : 'Aguardando aprovação'}</p><div class="card">A receber: <b>${brl(soma(false))}</b><br>Recebido: ${brl(soma(true))}</div>` +
      btn(eu.disponivel ? 'Pausar chamados' : 'Receber chamados', "agir('disponivel')");
  }
  if (eu.perfil === 'admin') {
    h += `<h2>Novo chamado</h2><div class="card"><input id="cli" placeholder="Nome do cliente"><input id="tel" placeholder="Telefone"><input id="end" placeholder="Endereço"><select id="reg">${opts(REGIOES)}</select>
      <select id="tipo" onchange="previa()">${opts(['Instalação', 'Manutenção'])}</select>
      <p><b>O que o cliente contratou (mensalidade)</b></p>Alarme (3 sensores, R$ 189,90)<select id="alarme"><option value="nao">Não</option><option value="sim">Sim</option></select>
      ${campo('simples', 'Sensores simples extras (+R$ 10)')}${campo('externo', 'Sensores externos extras (+R$ 15)')}${campo('barreira', 'Barreiras (+R$ 29)')}
      Sistema de câmeras<select id="sistema"><option value="0">Nenhum</option><option value="4">4 câmeras (R$ 189,90)</option><option value="8">8 câmeras (R$ 289,90)</option><option value="16">16 câmeras (R$ 389,90)</option></select>
      ${campo('c200', 'Tapo C200 interna (R$ 39,90)')}${campo('c500', 'Tapo C500 externa (R$ 39,90)')}
      <p><b>Pontos a instalar</b></p>${campo('cameras', 'Câmeras (R$ 70 cada)')}${campo('cabeados', 'Sensores cabeados (R$ 50)')}${campo('semfio', 'Sensores sem fio (R$ 30)')}
      <p id="previa">Instalador vai ganhar R$ 0,00</p>${btn('Abrir chamado', 'novo()', 1)}</div>
      <h2>Parceiros</h2>` + parceiros.map(u => `<div class="card">${esc(u.nome)} (${esc(u.regiao)})<br>${btn(u.aprovado ? 'Suspender' : 'Aprovar', `agir('aprovar','${u.id}')`)}</div>`).join('') +
      `<h2>Trocar minha senha</h2><div class="card"><input id="atual" type="password" placeholder="Senha atual"><input id="nova" type="password" placeholder="Nova senha (8 ou mais)"><input id="nova2" type="password" placeholder="Repita a nova senha">${btn('Alterar senha', 'trocarSenha()')}</div>`;
  }
  $('app').innerHTML = h + indicacoes() + '<h2>Chamados</h2>' + (chamados.map(card).join('') || '<div class="card">Nenhum chamado ainda.</div>');
  if (window.QRCode) document.querySelectorAll('[data-q]').forEach(e => new QRCode(e, {text: e.dataset.q, width: 96, height: 96}));
}
render();
if (token) enviar({acao: 'listar'});
