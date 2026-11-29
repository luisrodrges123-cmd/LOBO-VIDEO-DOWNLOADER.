const $ = selector => document.querySelector(selector);
let userCache = [];

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || 'No se pudo completar la solicitud.');
  return data;
}

function say(message) { $('#msg').textContent = message; }

function metric(label, value, note, accent = '') {
  const card = document.createElement('article');
  card.className = `metric-card ${accent}`;
  const name = document.createElement('span'); name.textContent = label;
  const number = document.createElement('strong'); number.textContent = Number(value || 0).toLocaleString('es-MX');
  const detail = document.createElement('small'); detail.textContent = note;
  card.append(name, number, detail);
  return card;
}

function renderStats(data) {
  const root = $('#stats'); root.replaceChildren(
    metric('Usuarios registrados', data.users, `${data.new_today} nuevos hoy`, 'blue'),
    metric('Cuentas activas', data.active, `${data.blocked} bloqueadas`, 'green'),
    metric('Consultas hoy', data.today, 'Cupo de 10 al día por cuenta', 'cyan'),
    metric('Consultas · 7 días', data.last_7_days, `${data.operations} en total`, 'amber')
  );
  renderTrend(data.trend || []);
  renderPlatforms(data.platforms || []);
  renderTopUsers(data.topUsers || []);
}

function renderTrend(days) {
  const root = $('#trend'); root.replaceChildren();
  const max = Math.max(1, ...days.map(day => Number(day.value)));
  for (const day of days) {
    const column = document.createElement('div'); column.className = 'trend-column';
    const value = document.createElement('span'); value.className = 'trend-value'; value.textContent = day.value;
    const track = document.createElement('div'); track.className = 'trend-track';
    const bar = document.createElement('i'); bar.style.height = `${Math.max(5, Number(day.value) / max * 100)}%`; track.append(bar);
    const label = document.createElement('small'); label.textContent = new Date(`${day.date}T12:00:00`).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
    column.append(value, track, label); root.append(column);
  }
}

function renderPlatforms(platforms) {
  const root = $('#platformStats'); root.replaceChildren();
  const colors = ['#27d8ec', '#3c8cff', '#51dfb1', '#f0b45b'];
  if (!platforms.length) { root.textContent = 'Todavía no hay consultas registradas.'; return; }
  const max = Math.max(1, ...platforms.map(item => Number(item.value)));
  platforms.forEach((item, index) => {
    const row = document.createElement('div'); row.className = 'platform-stat';
    const top = document.createElement('div'); top.className = 'platform-stat-top';
    const name = document.createElement('span'); name.textContent = item.platform;
    const amount = document.createElement('b'); amount.textContent = item.value;
    const track = document.createElement('div'); track.className = 'platform-track';
    const bar = document.createElement('i'); bar.style.width = `${Number(item.value) / max * 100}%`; bar.style.background = colors[index % colors.length];
    track.append(bar); top.append(name, amount); row.append(top, track); root.append(row);
  });
}

function renderTopUsers(users) {
  const root = $('#topUsers'); root.replaceChildren();
  if (!users.length) { root.textContent = 'Aún no hay actividad.'; return; }
  users.forEach((user, index) => {
    const row = document.createElement('div'); row.className = 'activity-row';
    const identity = document.createElement('span'); identity.textContent = `${index + 1}. ${user.username}`;
    const value = document.createElement('b'); value.textContent = `${user.operations} consultas`;
    row.append(identity, value); root.append(row);
  });
}

function renderUsers(users) {
  userCache = users;
  const box = $('#users'); box.replaceChildren();
  if (!users.length) { box.textContent = 'No hay usuarios que coincidan.'; return; }
  for (const user of users) {
    const row = document.createElement('div'); row.className = 'admin-user-row';
    const identity = document.createElement('div'); identity.className = 'admin-user-identity';
    const name = document.createElement('b'); name.textContent = user.username;
    const email = document.createElement('small'); email.textContent = user.email;
    const status = document.createElement('span'); status.className = `user-status ${user.status}`; status.textContent = user.status === 'active' ? 'Activa' : user.status === 'blocked' ? 'Bloqueada' : user.status;
    identity.append(name, email, status);
    const controls = document.createElement('div'); controls.className = 'admin-user-controls';
    const limit = document.createElement('input'); limit.type = 'number'; limit.min = '0'; limit.max = '10'; limit.value = Math.min(10, user.daily_limit); limit.setAttribute('aria-label', `Límite diario para ${user.username}`);
    const save = document.createElement('button'); save.className = 'ghost'; save.textContent = 'Límite';
    save.onclick = async () => {
      try { await api(`/admin/users/${user.id}`, { method: 'PUT', body: JSON.stringify({ dailyLimit: Number(limit.value) }) }); say(`Límite actualizado para ${user.username}.`); }
      catch (error) { say(error.message); }
    };
    const toggle = document.createElement('button'); toggle.className = 'ghost'; toggle.textContent = user.status === 'blocked' ? 'Desbloquear' : 'Bloquear';
    toggle.onclick = async () => { try { await api(`/admin/users/${user.id}/${user.status === 'blocked' ? 'unblock' : 'block'}`, { method: 'POST' }); await loadUsers($('#search').value); } catch (error) { say(error.message); } };
    controls.append(limit, save, toggle); row.append(identity, controls); box.append(row);
  }
}

async function loadUsers(search = '') {
  const result = await api(`/admin/users?q=${encodeURIComponent(search)}`);
  renderUsers(result.users);
}

async function load() {
  try {
    const dashboard = await api('/admin/dashboard'); renderStats(dashboard);
    const maintenance = await api('/maintenance');
    $('#maint').checked = !!maintenance.enabled; $('#maintMessage').value = maintenance.message || '';
    await loadUsers();
    const operations = await api('/admin/downloads');
    const list = $('#ops'); list.replaceChildren();
    for (const item of operations.items.slice(0, 8)) {
      const row = document.createElement('div'); row.className = 'activity-row';
      const detail = document.createElement('span'); detail.textContent = `${item.email || 'Cuenta eliminada'} · ${item.platform}`;
      const date = document.createElement('small'); date.textContent = new Date(item.created_at).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
      row.append(detail, date); list.append(row);
    }
    if (!operations.items.length) list.textContent = 'Aún no hay consultas registradas.';
    $('#adminContent').hidden = false; $('#accessState').hidden = true; $('#logout').hidden = false;
    $('#updatedAt').textContent = `Actualizado ${new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`;
  } catch (error) {
    $('#adminContent').hidden = true; $('#logout').hidden = true; $('#accessState').hidden = false; $('#loginLink').hidden = false;
    if (error.message.includes('permisos') || error.message.includes('sesión')) say('Inicia sesión desde el sitio con una cuenta administradora para ver este panel.');
    else say(`No se pudo cargar el panel: ${error.message}`);
  }
}

$('#searchBtn').onclick = () => loadUsers($('#search').value).catch(error => say(error.message));
$('#search').addEventListener('keydown', event => { if (event.key === 'Enter') $('#searchBtn').click(); });
$('#saveMaint').onclick = async () => {
  try {
    await api('/admin/maintenance', { method: 'PUT', body: JSON.stringify({ enabled: $('#maint').checked, message: $('#maintMessage').value }) });
    say('Mantenimiento actualizado.');
  } catch (error) { say(error.message); }
};
$('#logout').onclick = async () => { await api('/auth/logout', { method: 'POST' }); location.href = '/'; };
load();
