const $ = selector => document.querySelector(selector);
let currentUser = null;

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la solicitud.');
  return data;
}

function message(text, error = false) {
  const target = $('#accountMessage');
  target.textContent = text;
  target.className = error ? 'profile-message error' : 'profile-message';
}

async function loadQuota() {
  try {
    const stats = await api('/user/statistics');
    const used = Math.max(0, stats.today);
    const limit = stats.dailyLimit;
    $('#planLabel').textContent = stats.plan === 'premium' ? 'Premium' : 'Gratis';
    $('#quotaText').textContent = `${used} de ${limit}`;
    $('#quotaBar').style.width = `${limit ? Math.min(100, used / limit * 100) : 100}%`;
    $('#quotaHint').textContent = stats.remaining ? `Te quedan ${stats.remaining} solicitudes para hoy.` : 'Llegaste al límite de hoy.';
  } catch {}
}

async function loadTikTokStatus() {
  try {
    const status = await api('/auth/tiktok/status');
    if (status.connected) {
      $('#tiktokStatus').textContent = status.needsReconnect
        ? `Conectada como ${status.displayName}. Vuelve a autorizar el acceso.`
        : `Conectada como ${status.displayName}.`;
      $('#tiktokConnect').textContent = status.needsReconnect ? 'Reconectar TikTok' : 'Conectar otra cuenta';
      $('#tiktokConnect').hidden = !status.needsReconnect;
      $('#tiktokDisconnect').hidden = false;
    } else {
      $('#tiktokStatus').textContent = 'No hay una cuenta de TikTok conectada.';
      $('#tiktokConnect').textContent = 'Conectar TikTok';
      $('#tiktokConnect').hidden = false;
      $('#tiktokDisconnect').hidden = true;
    }
  } catch {
    $('#tiktokStatus').textContent = 'No se pudo consultar la conexión de TikTok.';
  }
}

async function loadHistory() {
  const history = $('#history');
  try {
    const result = await api('/user/history');
    history.replaceChildren();
    if (!result.items.length) { history.textContent = 'Aún no hay solicitudes registradas.'; return; }
    for (const item of result.items) {
      const row = document.createElement('div');
      const detail = document.createElement('span');
      const remove = document.createElement('button');
      row.className = 'history-row';
      detail.textContent = `${new Date(item.created_at).toLocaleString('es-MX')} · ${item.platform} · ${item.status} · ${item.detail}`;
      remove.type = 'button';
      remove.className = 'ghost';
      remove.textContent = 'Eliminar';
      remove.onclick = async () => {
        try { await api(`/user/history/${item.id}`, { method: 'DELETE' }); row.remove(); }
        catch (error) { message(error.message, true); }
      };
      row.append(detail, remove);
      history.append(row);
    }
  } catch (error) {
    history.textContent = error.message;
  }
}

async function loadProfile() {
  const panel = $('#accountPanel');
  const guest = $('#profileGuest');
  try {
    const result = await api('/auth/me');
    currentUser = result.user;
    if (!currentUser) { guest.hidden = false; $('#logoutBtn').hidden = true; return; }
    if (currentUser.roles?.some(role => ['admin', 'superadmin'].includes(role))) { location.href = '/admin/'; return; }
    if (currentUser.roles?.includes('moderator')) { location.href = '/moderator.html'; return; }
    panel.hidden = false;
    guest.hidden = true;
    $('#logoutBtn').hidden = false;
    $('#welcomeName').textContent = currentUser.username;
    $('#welcome').textContent = currentUser.status === 'active' ? 'Tu cuenta está activa' : 'Tu cuenta está inactiva';
    $('#avatar').textContent = (currentUser.username || 'V').slice(0, 1).toUpperCase();
    $('#profileFullName').value = currentUser.full_name || '';
    $('#profileUsername').value = currentUser.username || '';
    await Promise.all([loadQuota(), loadTikTokStatus()]);
    try {
      const preferences = await api('/user/notification-preferences');
      $('#securityEmails').checked = preferences.security_emails;
      $('#productEmails').checked = preferences.product_emails;
    } catch {}
    const flow = new URLSearchParams(location.search).get('tiktok');
    if (flow === 'connected') message('La cuenta de TikTok se conectó correctamente.');
    if (flow === 'signed-in') message('Iniciaste sesión con TikTok.');
  } catch {
    guest.hidden = false;
    $('#logoutBtn').hidden = true;
  }
}

$('#logoutBtn').onclick = async () => {
  try { await api('/auth/logout', { method: 'POST' }); location.href = '/'; }
  catch (error) { message(error.message, true); }
};

$('#profileForm').onsubmit = async event => {
  event.preventDefault();
  try {
    const result = await api('/user/profile', {
      method: 'PUT',
      body: JSON.stringify({ fullName: $('#profileFullName').value, username: $('#profileUsername').value }),
    });
    currentUser = result.user;
    $('#welcomeName').textContent = currentUser.username;
    $('#avatar').textContent = currentUser.username.slice(0, 1).toUpperCase();
    message('Perfil actualizado.');
  } catch (error) { message(error.message, true); }
};

$('#passwordForm').onsubmit = async event => {
  event.preventDefault();
  try {
    const result = await api('/user/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword: $('#currentPassword').value, newPassword: $('#newPassword').value }),
    });
    message(result.message);
    $('#passwordForm').reset();
  } catch (error) { message(error.message, true); }
};

$('#historyBtn').onclick = loadHistory;
$('#closeOtherSessions').onclick = async () => {
  try { const result = await api('/user/sessions/revoke-others', { method: 'POST' }); message(`Se cerraron ${result.closed} sesiones.`); }
  catch (error) { message(error.message, true); }
};
$('#saveNotifications').onclick = async () => {
  try {
    await api('/user/notification-preferences', {
      method: 'PUT',
      body: JSON.stringify({ securityEmails: $('#securityEmails').checked, productEmails: $('#productEmails').checked }),
    });
    message('Preferencias guardadas.');
  } catch (error) { message(error.message, true); }
};
$('#tiktokDisconnect').onclick = async () => {
  const button = $('#tiktokDisconnect');
  button.disabled = true;
  try { const result = await api('/auth/tiktok/disconnect', { method: 'POST' }); message(result.message); await loadTikTokStatus(); }
  catch (error) { message(error.message, true); }
  finally { button.disabled = false; }
};
$('#deleteAccount').onclick = async () => {
  if (!window.confirm('¿Solicitar la eliminación de tu cuenta VIDEOGO?')) return;
  const password = window.prompt('Escribe tu contraseña actual para confirmar.');
  if (!password) return;
  try { const result = await api('/user/account', { method: 'DELETE', body: JSON.stringify({ password }) }); alert(result.message); location.href = '/'; }
  catch (error) { message(error.message, true); }
};

loadProfile();