// Vegas GO - backend (Apps Script + Planilhas)
const SLA_HORAS = 48, PCT = {locacao: 20, venda: 6};
const REGIOES = ['Barra do Piraí','Barra Mansa','Itatiaia','Pinheiral','Piraí','Porto Real','Quatis','Resende','Rio Claro','Rio das Flores','Valença','Volta Redonda'];
const TAB = {
  usuarios: 'id,nome,email,hash,salt,perfil,especialidades,regiao,aprovado,disponivel',
  chamados: 'id,cliente,instalador,tipo,especialidade,kit,modalidade,endereco,regiao,status,recusas,criado,base,comissao,pago,nota,comentario,telefone',
  equipamentos: 'id,chamado,descricao,instalador,data',
  kits: 'id,nome,venda,locacao',
  historico: 'chamado,status,usuario,data'
};
const sh = n => SpreadsheetApp.getActive().getSheetByName(n);
const safe = v => typeof v === 'string' && v !== '' ? "'" + v : v; // texto puro, sem fórmulas
const txt = (v, max) => { v = String(v || '').trim().slice(0, max || 200); if (!v) throw Error('Preencha todos os campos'); return v; };
const exige = (c, m) => { if (!c) throw Error(m || 'Ação não permitida'); };
const uid = () => Utilities.getUuid().slice(0, 8);
const hash = (s, salt) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + s, Utilities.Charset.UTF_8));

function rows(n) {
  const [h, ...d] = sh(n).getDataRange().getValues();
  return d.map((r, i) => h.reduce((o, k, j) => (o[k] = r[j], o), {_r: i + 2}));
}
const linha = (n, o) => TAB[n].split(',').map(k => safe(o[k] ?? ''));
const add = (n, o) => sh(n).appendRow(linha(n, o));
const upd = (n, o) => sh(n).getRange(o._r, 1, 1, TAB[n].split(',').length).setValues([linha(n, o)]);

/** Execute uma vez. A senha do admin aparece no registro de execução. */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(TAB).forEach(n => {
    const s = ss.getSheetByName(n) || ss.insertSheet(n);
    const h = TAB[n].split(',');
    s.getRange(1, 1, 1, h.length).setValues([h]);
  });
  if (!rows('kits').length) ['Kit Essencial', 'Kit Comercial', 'Kit Condomínio'].forEach(nome => add('kits', {id: uid(), nome}));
  if (!rows('usuarios').some(u => u.perfil === 'admin')) {
    const senha = uid() + uid(), salt = uid();
    add('usuarios', {id: uid(), nome: 'Administrador', email: 'admin@vegas.local', salt, hash: hash(senha, salt), perfil: 'admin', aprovado: true});
    Logger.log('Login: admin@vegas.local | Senha: ' + senha);
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let out;
  try {
    lock.waitLock(20000);
    const p = JSON.parse(e.postData.contents);
    out = {ok: true, dados: rotear(p)};
  } catch (err) {
    out = {ok: false, erro: err.message};
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function rotear(p) {
  const cache = CacheService.getScriptCache();
  if (p.acao === 'cadastrar') {
    const email = txt(p.email).toLowerCase(), senha = txt(p.senha), salt = uid();
    exige(senha.length >= 8, 'A senha precisa de 8 caracteres ou mais');
    const regioes = String(p.regiao).split(', ');
    exige(regioes.every(r => REGIOES.includes(r)), 'Escolha ao menos uma cidade');
    exige(!rows('usuarios').some(u => u.email === email), 'E-mail já cadastrado');
    add('usuarios', {id: uid(), nome: txt(p.nome), email, salt, hash: hash(senha, salt), perfil: 'instalador',
      especialidades: txt(p.especialidades), regiao: regioes.join(', '), aprovado: false, disponivel: true});
    return true;
  }
  if (p.acao === 'login') {
    const email = txt(p.email).toLowerCase(), chave = 'tent_' + email, n = Number(cache.get(chave) || 0);
    exige(n < 5, 'Muitas tentativas. Aguarde 15 minutos');
    const u = rows('usuarios').find(x => x.email === email);
    if (!u || u.hash !== hash(String(p.senha), u.salt)) { cache.put(chave, String(n + 1), 900); throw Error('E-mail ou senha inválidos'); }
    const token = Utilities.getUuid();
    cache.put(token, u.id, 21600);
    return {token};
  }
  const id = cache.get(String(p.token));
  const eu = id && rows('usuarios').find(u => u.id === id);
  exige(eu, 'Sessão expirada');
  if (p.acao !== 'listar') agir(p, eu);
  return listar(eu);
}

function agir(p, eu) {
  const admin = eu.perfil === 'admin';
  if (p.acao === 'aprovar') {
    const u = rows('usuarios').find(x => x.id === p.id && x.perfil === 'instalador');
    exige(admin && u); u.aprovado = !u.aprovado; return upd('usuarios', u);
  }
  if (p.acao === 'disponivel') { exige(eu.perfil === 'instalador'); eu.disponivel = !eu.disponivel; return upd('usuarios', eu); }
  if (p.acao === 'kit') {
    const k = rows('kits').find(x => x.id === p.id);
    exige(admin && k); k.venda = Math.max(0, Number(p.venda) || 0); k.locacao = Math.max(0, Number(p.locacao) || 0);
    return upd('kits', k);
  }
  let c;
  if (p.acao === 'novo') {
    exige(admin && REGIOES.includes(p.regiao));
    exige(['Instalação', 'Manutenção'].includes(p.tipo) && ['venda', 'locacao'].includes(p.modalidade));
    exige(rows('kits').some(k => k.id === p.kit));
    c = {id: uid(), cliente: txt(p.cliente), telefone: txt(p.telefone), tipo: p.tipo, especialidade: p.tipo === 'Manutenção' ? 'Manutenção' : txt(p.especialidade),
      kit: p.kit, modalidade: p.modalidade, endereco: txt(p.endereco), regiao: txt(p.regiao), recusas: '', criado: new Date().toISOString()};
    ofertar(c, eu); return add('chamados', c);
  }
  c = rows('chamados').find(x => x.id === p.id);
  exige(c, 'Chamado não encontrado');
  const meu = c.instalador === eu.id;
  const passo = {aceitar: ['oferecido', 'aceito'], caminho: ['aceito', 'a caminho'],
    iniciar: ['a caminho', 'em atendimento'], concluir: ['em atendimento', 'aguardando validação']}[p.acao];
  if (passo) { exige(meu && eu.aprovado && c.status === passo[0]); mudar(c, passo[1], eu); }
  else if (p.acao === 'recusar') { exige(meu && c.status === 'oferecido'); c.recusas += eu.id + ','; ofertar(c, eu); }
  else if (p.acao === 'redistribuir') { exige(admin && c.status === 'aguardando atribuição'); c.recusas = ''; ofertar(c, eu); }
  else if (p.acao === 'confirmar') {
    exige(admin && c.status === 'aguardando validação');
    const k = rows('kits').find(x => x.id === c.kit);
    if (c.tipo === 'Instalação' && Number(k[c.modalidade]) > 0) calcular(c, Number(k[c.modalidade]));
    mudar(c, 'concluído', eu);
  }
  else if (p.acao === 'equipamento') {
    exige(meu && c.status === 'em atendimento');
    return add('equipamentos', {id: 'VG-' + uid(), chamado: c.id, descricao: txt(p.descricao), instalador: eu.id, data: new Date().toISOString()});
  }
  else if (p.acao === 'avaliar') {
    const nota = Number(p.nota);
    exige(admin && c.status === 'concluído' && !c.nota && [1, 2, 3, 4, 5].includes(nota));
    c.nota = nota; c.comentario = String(p.comentario || '').slice(0, 300);
  }
  else if (p.acao === 'base') { exige(admin && c.status === 'concluído' && c.tipo === 'Instalação' && !c.pago && Number(p.base) > 0); calcular(c, Number(p.base)); }
  else if (p.acao === 'pagar') { exige(admin && c.comissao && !c.pago); c.pago = new Date().toISOString(); }
  else exige(false);
  upd('chamados', c);
}

function calcular(c, base) { c.base = base; c.comissao = Math.round(base * PCT[c.modalidade]) / 100; }
function mudar(c, status, eu) { c.status = status; add('historico', {chamado: c.id, status, usuario: eu.nome, data: new Date().toISOString()}); }
function ofertar(c, eu) {
  const abertos = rows('chamados').filter(x => x.status !== 'concluído');
  const carga = u => abertos.filter(x => x.instalador === u.id).length;
  const apto = rows('usuarios').filter(u => u.perfil === 'instalador' && u.aprovado && u.disponivel && String(u.regiao).split(', ').includes(c.regiao) &&
    String(u.especialidades).includes(c.especialidade) && !c.recusas.includes(u.id)).sort((a, b) => carga(a) - carga(b))[0];
  c.instalador = apto ? apto.id : '';
  mudar(c, apto ? 'oferecido' : 'aguardando atribuição', eu);
}

function listar(eu) {
  const us = rows('usuarios'), nome = id => (us.find(u => u.id === id) || {}).nome || '';
  const admin = eu.perfil === 'admin', eq = rows('equipamentos');
  const chamados = rows('chamados').filter(c => admin || c.instalador === eu.id).reverse().map(c => {
    const o = {...c, clienteNome: c.cliente, instaladorNome: nome(c.instalador), equipamentos: eq.filter(e => e.chamado === c.id),
      prazo: c.tipo === 'Manutenção' ? new Date(new Date(c.criado).getTime() + SLA_HORAS * 36e5).toISOString() : ''};
    if (eu.perfil === 'instalador' && c.status === 'oferecido') { o.endereco = ''; o.clienteNome = ''; o.cliente = o.telefone = ''; }
    delete o.recusas; return o;
  });
  return {eu: {nome: eu.nome, perfil: eu.perfil, aprovado: eu.aprovado, disponivel: eu.disponivel}, chamados, kits: rows('kits'),
    parceiros: admin ? us.filter(u => u.perfil === 'instalador').map(({id, nome, regiao, especialidades, aprovado}) => ({id, nome, regiao, especialidades, aprovado})) : []};
}
