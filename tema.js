// Alterna entre tema escuro (padrão) e claro, e lembra a escolha
const botaoTema = document.getElementById('tema');
function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  botaoTema.textContent = tema === 'claro' ? '🌙 Escuro' : '☀️ Claro';
  try { localStorage.setItem('tema', tema); } catch (e) {}
}
botaoTema.onclick = () => aplicarTema(document.documentElement.dataset.tema === 'claro' ? 'escuro' : 'claro');
let salvo = null;
try { salvo = localStorage.getItem('tema'); } catch (e) {}
aplicarTema(salvo || 'escuro');
