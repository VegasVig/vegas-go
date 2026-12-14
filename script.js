// A URL do Apps Script fica no config.js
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
const CAMPOS = ['cli', 'tel', 'end', 'reg', 'tipo', 'alarme', 'simples', 'externo', 'barreira', 'sistema', 'c200', 'c500', 'sensor', 'menos', 'agenda', 'para'];
const novo = () => {
  const f = Object.fromEntries(CAMPOS.map(k => [k, v(k)]));
  if (!f.para) { $('msg').textContent = 'Escolha o instalador.'; return; }
  enviar({...f, instalador: f.para, acao: 'novo', cliente: f.cli, telefone: f.tel, endereco: f.end, regiao: f.reg});
};
const pontos = () => {
  const inst = v('tipo') === 'Instalação', n = id => inst ? Math.max(0, +v(id) || 0) : 0;
  const kit = n('sistema'), cameras = (kit ? Math.max(0, kit - n('menos')) : 0) + n('c200') + n('c500');
  const sensores = inst && v('alarme') === 'sim' ? 3 + n('simples') + n('externo') + n('barreira') : 0;
  return {cameras, sensores};
};
const previa = () => {
  const {cameras, sensores} = pontos();
  $('previa').textContent = `${cameras} câmeras e ${sensores} sensores. Instalador ganha ${brl(cameras * 70 + sensores * (v('sensor') === 'semfio' ? 30 : 50))}`;
};
let leitor = null;
function parar() { if (leitor) { leitor.stop().catch(() => {}); leitor = null; } }
function lerQR(id) {
  parar();
  const l = leitor = new Html5Qrcode('leitor' + id);
  let lido = false;
  l.start({facingMode: 'environment'}, {fps: 10, qrbox: 220}, codigo => {
    if (lido) return;
    lido = true; parar(); agir('receber', id, {codigo});
  }).catch(() => $('msg').textContent = 'Não foi possível abrir a câmera. Digite o código da etiqueta.');
}
function etiquetas(id) {
  const c = dados.chamados.find(x => x.id === id), area = $('etiquetas') || document.body.appendChild(document.createElement('div'));
  area.id = 'etiquetas'; area.innerHTML = '';
  c.equipamentos.forEach(e => {
    const d = area.appendChild(document.createElement('div'));
    d.innerHTML = `<div></div>${esc(e.id)}<br>${esc(e.descricao)}<br>${esc(c.clienteNome)}`;
    new QRCode(d.firstChild, {text: e.id, width: 110, height: 110});
  });
  setTimeout(() => window.print(), 300);
}
function listaEq(c) {
  if (!c.equipamentos.length) return '';
  const admin = dados.eu.perfil === 'admin', ok = c.equipamentos.filter(e => e.recebido).length;
  return `<details><summary>Equipamentos conferidos: ${ok}/${c.equipamentos.length}</summary>` + c.equipamentos.map(e =>
    `<div>${e.recebido ? '✅' : '⬜'} ${esc(e.descricao)} ${admin ? esc(e.id) : ''}</div>`).join('') +
    (admin ? btn('Imprimir etiquetas QR', `etiquetas('${c.id}')`) : '') + '</details>';
}
const campo = (id, rotulo, valor) => `<label>${rotulo}<input id="${id}" type="number" min="0" value="${esc(valor || 0)}" oninput="if($('previa'))previa()"></label>`;
async function trocarSenha() {
  if (v('nova') !== v('nova2')) { $('msg').textContent = 'As novas senhas não conferem.'; return; }
  await enviar({acao: 'senha', atual: v('atual'), nova: v('nova')});
  if (!$('msg').textContent) $('msg').textContent = 'Senha alterada.';
}

const escolha = id => `<select id="${id}"><option value="">Escolha o instalador</option>` + dados.parceiros.filter(u => u.aprovado).map(u =>
  `<option value="${esc(u.id)}">${esc(u.nome)} (${esc(u.regiao)})${u.disponivel ? '' : ' - pausado'}</option>`).join('') + '</select>';

function card(c) {
  const p = dados.eu.perfil, id = `'${c.id}'`;
  let a = '';
  if (p === 'instalador') {
    const passo = {'aceito': ['caminho', 'Estou a caminho'], 'a caminho': ['iniciar', 'Iniciar atendimento']}[c.status];
    if (c.status === 'oferecido') a = btn('Aceitar', `agir('aceitar',${id})`, 1) + btn('Recusar', `agir('recusar',${id})`);
    if (passo) a = btn(passo[1], `agir('${passo[0]}',${id})`, 1);
    if (['aceito', 'a caminho'].includes(c.status) && c.equipamentos.some(e => !e.recebido))
      a += `<div id="leitor${c.id}"></div>${btn('Ler QR Code do equipamento', `lerQR(${id})`, 1)}<input id="cod${c.id}" placeholder="Ou digite o código da etiqueta">` +
        btn('Confirmar código', `agir('receber',${id},{codigo:v('cod${c.id}')})`);
    if (c.status === 'em atendimento') a = btn('Informar conclusão', `agir('concluir',${id})`, 1);
  } else {
    if (c.status === 'aguardando validação') {
      const q = c.tipo === 'Instalação' ? '<p>Confira o que foi instalado:</p>' + campo('a' + c.id, 'Câmeras', c.cameras) + campo('b' + c.id, 'Sensores cabeados', c.cabeados) + campo('s' + c.id, 'Sensores sem fio', c.semfio) : '';
      a = q + btn('Confirmar conclusão', c.tipo === 'Instalação' ? `agir('confirmar',${id},{cameras:v('a${c.id}'),cabeados:v('b${c.id}'),semfio:v('s${c.id}')})` : `agir('confirmar',${id})`, 1);
    }
    if (c.status === 'concluído' && !c.nota) a += `<select id="nt${c.id}">${opts([5, 4, 3, 2, 1])}</select><input id="cm${c.id}" placeholder="Comentário do cliente">` +
      btn('Registrar avaliação', `agir('avaliar',${id},{nota:v('nt${c.id}'),comentario:v('cm${c.id}')})`);
    if (c.status === 'aguardando atribuição') a += escolha('p' + c.id) + btn('Enviar para o instalador', `agir('redistribuir',${id},{instalador:v('p${c.id}')})`, 1);
    if (c.status !== 'concluído') a += `<input id="ag${c.id}" type="datetime-local" value="${esc(c.agenda)}">` + btn('Alterar data', `agir('agendar',${id},{agenda:v('ag${c.id}')})`) +
      `<input id="eq${c.id}" placeholder="Equipamento adicional (ex.: DVR)">` + btn('Adicionar equipamento', `agir('equipamento',${id},{descricao:v('eq${c.id}')})`);
    if (c.comissao && !c.pago) a += btn('Marcar como pago', `agir('pagar',${id})`);
  }
  return `<div class="card"><b>${esc(c.tipo)}</b><div>${esc(c.status)} ${esc(c.instaladorNome)}</div>
    <div>${c.endereco ? esc(c.clienteNome) + ', ' + esc(c.telefone) + ', ' + esc(c.endereco) : 'Endereço liberado após o aceite'} (${esc(c.regiao)})</div>
    ${c.agenda ? `<div><b>Agendado: ${new Date(c.agenda).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}</b></div>` : ''}
    ${c.tipo === 'Instalação' ? `<div>${esc(c.itens)}</div><div>Pontos: ${+c.cameras} câmeras, ${+c.cabeados} sensores cabeados, ${+c.semfio} sem fio</div>
    <p><b>${p === 'admin' ? 'Instalador ganha' : 'Você vai ganhar'} ${brl(c.ganho || 0)}</b>${c.pago ? ' (pago)' : ''}</p>` : ''}
    ${p === 'admin' && c.valor ? `<div>Mensalidade do cliente: ${brl(c.valor)}</div>` : ''}
    ${c.prazo ? `<div>Prazo: ${new Date(c.prazo).toLocaleString('pt-BR')}</div>` : ''}
    ${c.nota ? `<div>Avaliação: ${+c.nota}/5 ${esc(c.comentario)}</div>` : ''}
    ${listaEq(c)}${a}</div>`;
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
  parar();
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
      <p><b>O que o cliente contratou (mensalidade)</b></p>Alarme (3 sensores, R$ 189,90)<select id="alarme" onchange="previa()"><option value="nao">Não</option><option value="sim">Sim</option></select>
      ${campo('simples', 'Sensores simples extras (+R$ 10)')}${campo('externo', 'Sensores externos extras (+R$ 15)')}${campo('barreira', 'Barreiras (+R$ 29)')}
      Sistema de câmeras<select id="sistema" onchange="previa()"><option value="0">Nenhum</option><option value="4">4 câmeras (R$ 189,90)</option><option value="8">8 câmeras (R$ 289,90)</option><option value="16">16 câmeras (R$ 389,90)</option></select>
      ${campo('c200', 'Tapo C200 interna (R$ 39,90)')}${campo('c500', 'Tapo C500 externa (R$ 39,90)')}
      Câmeras a menos no kit (-R$ 20 cada)<input id="menos" type="number" min="0" value="0" oninput="previa()">
      Sensores do alarme<select id="sensor" onchange="previa()"><option value="cabeado">Cabeados (R$ 50 cada)</option><option value="semfio">Sem fio (R$ 30 cada)</option></select>
      Data e hora da instalação<input id="agenda" type="datetime-local">
      <p id="previa">Escolha o material</p><p><b>Enviar para</b></p>${escolha('para')}${btn('Abrir chamado', 'novo()', 1)}</div>
      <h2>Parceiros</h2>` + parceiros.map(u => `<div class="card">${esc(u.nome)} (${esc(u.regiao)})<br>${btn(u.aprovado ? 'Suspender' : 'Aprovar', `agir('aprovar','${u.id}')`)}</div>`).join('') +
      `<h2>Trocar minha senha</h2><div class="card"><input id="atual" type="password" placeholder="Senha atual"><input id="nova" type="password" placeholder="Nova senha (8 ou mais)"><input id="nova2" type="password" placeholder="Repita a nova senha">${btn('Alterar senha', 'trocarSenha()')}</div>`;
  }
  $('app').innerHTML = h + indicacoes() + '<h2>Chamados</h2>' + (chamados.map(card).join('') || '<div class="card">Nenhum chamado ainda.</div>');
  if (window.QRCode) document.querySelectorAll('[data-q]').forEach(e => new QRCode(e, {text: e.dataset.q, width: 96, height: 96}));
}
render();
if (token) enviar({acao: 'listar'});
