const $ = selector => document.querySelector(selector);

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

function say(message) {
  $('#msg').textContent = message;
}

async function load() {
  try {
    const dashboard = await api('/admin/dashboard');
    $('#stats').innerHTML = Object.entries(dashboard)
      .map(([key, value]) => `<article><b>${value}</b><p>${key}</p></article>`)
      .join('');

    const maintenance = await api('/maintenance');
    $('#maint').checked = !!maintenance.enabled;
    $('#maintMessage').value = maintenance.message || '';

    const users = await api('/admin/users');
    renderUsers(users.users);

    const operations = await api('/admin/downloads');
    $('#ops').textContent = operations.items.slice(0, 20)
      .map(item => `${item.created_at} · ${item.email || 'cuenta eliminada'} · ${item.platform} · ${item.status}`)
      .join('\n') || 'Sin operaciones';

    $('#adminContent').hidden = false;
    $('#loginLink').hidden = true;
    $('#logout').hidden = false;
    say('Sesión administrativa activa.');
  } catch (error) {
    $('#adminContent').hidden = true;
    $('#logout').hidden = true;
    $('#loginLink').hidden = false;
    if (error.message.includes('permisos') || error.message.includes('sesión')) {
      say('No hay una sesión administradora activa. Inicia sesión desde Inicio con una cuenta que tenga rol admin.');
    } else {
      say(`No se pudo cargar el panel: ${error.message}`);
    }
  }
}

function renderUsers(users) {
  const box = $('#users');
  box.replaceChildren();
  for (const user of users) {
    const row = document.createElement('div');
    row.style = 'border-top:1px solid #34384a;padding:12px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    const name = document.createElement('span');
    name.textContent = `${user.username} · ${user.email} · ${user.status} · límite ${user.daily_limit}`;
    row.append(name);
    const toggle = document.createElement('button');
    toggle.className = 'ghost';
    toggle.textContent = user.status === 'blocked' ? 'Desbloquear' : 'Bloquear';
    toggle.onclick = async () => {
      await api(`/admin/users/${user.id}/${user.status === 'blocked' ? 'unblock' : 'block'}`, { method: 'POST' });
      load();
    };
    row.append(toggle);
    box.append(row);
  }
}

$('#searchBtn').onclick = async () => {
  try {
    const result = await api(`/admin/users?q=${encodeURIComponent($('#search').value)}`);
    renderUsers(result.users);
  } catch (error) {
    say(error.message);
  }
};

$('#saveMaint').onclick = async () => {
  try {
    await api('/admin/maintenance', {
      method: 'PUT',
      body: JSON.stringify({ enabled: $('#maint').checked, message: $('#maintMessage').value })
    });
    say('Mantenimiento actualizado.');
  } catch (error) {
    say(error.message);
  }
};

$('#logout').onclick = async () => {
  await api('/auth/logout', { method: 'POST' });
  location.href = '/';
};

load();
