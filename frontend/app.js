const $ = selector => document.querySelector(selector);
let mode = 'login';
let currentUser = null;
const dialog = $('#authDialog');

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

function showResult(message, type = '') {
  const box = $('#result');
  box.replaceChildren(document.createTextNode(message));
  box.className = `result ${type}`;
}

function startVideoDownload(item) {
  const form = document.createElement('form');
  const ticket = document.createElement('input');
  form.method = 'POST';
  form.action = item.url;
  form.hidden = true;
  ticket.type = 'hidden';
  ticket.name = 'ticket';
  ticket.value = item.ticket;
  form.append(ticket);
  document.body.append(form);
  form.submit();
  form.remove();
}

function setMode(nextMode) {
  mode = nextMode;
  $('#authTitle').textContent = mode === 'login' ? 'Inicia sesión' : 'Crear cuenta';
  $('#authMode').textContent = mode === 'login' ? 'BIENVENIDO' : 'ÚNETE A VIDEOGO';
  $('#fullNameLabel').hidden = mode === 'login';
  $('#fullName').required = mode === 'register';
  $('#usernameLabel').hidden = mode === 'login';
  $('#username').required = mode === 'register';
  $('#termsLabel').hidden = mode === 'login';
  $('#termsAccepted').required = mode === 'register';
  $('#forgotPassword').hidden = mode === 'register';
  $('#tiktokLogin').hidden = mode === 'register';
  $('#password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('#switchAuth').textContent = mode === 'login' ? 'Regístrate' : 'Inicia sesión';
  $('.switch').firstChild.textContent = mode === 'login' ? '¿Aún no tienes cuenta? ' : '¿Ya tienes cuenta? ';
  $('#authMessage').textContent = '';
}

$('#processBtn').onclick = async () => {
  const button = $('#processBtn');
  if (button.disabled) return;
  button.disabled = true;
  const url = $('#urlInput').value.trim();
  showResult('Revisando el enlace…');
  try {
    const checked = await api('/download/validate', { method: 'POST', body: JSON.stringify({ url }) });
    if (!currentUser) {
      const platform = { tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram' }[checked.platform] || checked.platform;
      showResult(`Enlace válido de ${platform}. Inicia sesión para solicitar opciones de descarga.`, 'success');
      return;
    }
    if (!$('#rightsConfirm').checked) {
      showResult('Confirma que eres dueño del video o tienes permiso para descargarlo.', 'error');
      return;
    }
    const processed = await api('/download/process', {
      method: 'POST',
      body: JSON.stringify({ url, rightsConfirmed: true }),
    });
    const downloads = processed.downloads || [];
    showResult(`${processed.job.detail} Esta consulta consumió ${processed.requestCost} créditos del proveedor. Te quedan ${processed.remaining} consultas hoy.`, 'success');
    for (const [index, item] of downloads.entries()) {
      const link = document.createElement('a');
      link.href = item.url;
      link.className = 'video-download-link';
      link.textContent = `${index === 0 ? 'Descargar ahora' : 'Descargar otra opción'} · ${item.quality}`;
      link.onclick = event => { event.preventDefault(); startVideoDownload(item); };
      $('#result').append(document.createElement('br'), link);
      if (index === 0) {
        // The same-origin POST receives Content-Disposition: attachment and streams the verified file.
        startVideoDownload(item);
      }
    }
    if (downloads.length) {
      const note = document.createElement('p');
      note.className = 'download-started';
      note.textContent = 'La descarga debería comenzar automáticamente. Si tu navegador la bloquea, usa “Descargar ahora”.';
      $('#result').append(note);
    }
    if (processed.openUrl) {
      const original = document.createElement('a');
      original.href = processed.openUrl;
      original.target = '_blank';
      original.rel = 'noopener noreferrer';
      original.textContent = 'Abrir video original';
      $('#result').append(document.createElement('br'), original);
    }
  } catch (error) {
    showResult(error.message, 'error');
  } finally {
    button.disabled = false;
  }
};

$('#loginOpen').onclick = () => { setMode('login'); dialog.showModal(); };
$('#registerOpen').onclick = () => { setMode('register'); dialog.showModal(); };
$('#switchAuth').onclick = () => setMode(mode === 'login' ? 'register' : 'login');
$('.close').onclick = () => dialog.close();

$('#authSubmit').onclick = async event => {
  event.preventDefault();
  if (!$('#email').reportValidity() || !$('#password').reportValidity() || (mode === 'register' && (!$('#fullName').reportValidity() || !$('#username').reportValidity() || !$('#termsAccepted').reportValidity()))) return;
  try {
    const body = { email: $('#email').value, password: $('#password').value };
    if (mode === 'register') Object.assign(body, { username: $('#username').value, fullName: $('#fullName').value, termsAccepted: $('#termsAccepted').checked });
    let result = await api(`/auth/${mode === 'login' ? 'login' : 'register'}`, { method: 'POST', body: JSON.stringify(body) });
    if (result.verificationRequired) { $('#authMessage').textContent = result.message; return; }
    if (result.twoFactorRequired) {
      const code = prompt(result.message);
      if (!code) return;
      result = await api('/auth/login/2fa', { method: 'POST', body: JSON.stringify({ code }) });
    }
    currentUser = result.user;
    dialog.close();
    if (currentUser.roles?.some(role => ['admin', 'superadmin'].includes(role))) { location.href = '/admin/'; return; }
    if (currentUser.roles?.includes('moderator')) { location.href = '/moderator.html'; return; }
    location.href = '/perfil.html';
  } catch (error) {
    $('#authMessage').textContent = error.message;
  }
};

$('#forgotPassword').onclick = async () => {
  const email = $('#email').value.trim();
  if (!email) { $('#authMessage').textContent = 'Escribe tu correo y vuelve a intentarlo.'; return; }
  try {
    const result = await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
    $('#authMessage').textContent = result.message;
  } catch (error) {
    $('#authMessage').textContent = error.message;
  }
};

const tiktokFlow = new URLSearchParams(location.search).get('tiktok');
const tiktokErrors = {
  'not-configured': 'El acceso con TikTok todavía no está configurado.',
  'sign-in-to-link': 'Inicia sesión antes de conectar TikTok.',
  'state-error': 'No se pudo validar la solicitud. Intenta de nuevo.',
  denied: 'No autorizaste el acceso de TikTok.',
  'authorization-error': 'TikTok no pudo completar la autorización. Intenta de nuevo.',
  'session-expired': 'Tu sesión venció; inicia sesión y vuelve a conectar TikTok.',
  'already-linked': 'Esa cuenta de TikTok ya está vinculada a otra cuenta VIDEOGO.',
  'not-linked': 'Inicia sesión en VIDEOGO y conecta TikTok desde Mi perfil antes de continuar.',
  'account-unavailable': 'La cuenta VIDEOGO vinculada no está disponible.',
  'session-error': 'No se pudo iniciar la sesión. Intenta de nuevo.',
};
if (tiktokFlow && !['signed-in', 'connected', 'admin-2fa'].includes(tiktokFlow)) {
  setMode('login');
  dialog.showModal();
  $('#authMessage').textContent = tiktokErrors[tiktokFlow] || 'No se pudo completar el acceso con TikTok.';
}
if (tiktokFlow === 'connected') showResult('La cuenta de TikTok se conectó correctamente. Ve a Mi perfil para revisar la conexión.', 'success');
if (new URLSearchParams(location.search).get('login') === '1') { setMode('login'); dialog.showModal(); }

const publicView = new URLSearchParams(location.search).get('vista') === 'publica';
if (!publicView) api('/auth/me').then(({ user }) => {
  currentUser = user;
  if (!user) return;
  $('#profileLink').hidden = false;
  $('#loginOpen').hidden = true;
  $('#registerOpen').hidden = true;
  if (user.roles?.some(role => ['admin', 'superadmin'].includes(role))) {
    $('#profileLink').href = '/admin/';
    $('#profileLink').textContent = 'Panel de administración';
    return;
  }
  if (user.roles?.includes('moderator')) {
    $('#profileLink').href = '/moderator.html';
    $('#profileLink').textContent = 'Panel de moderación';
    return;
  }
  $('#profileLink').textContent = `Mi perfil · ${user.username}`;
}).catch(() => {});

if (tiktokFlow === 'admin-2fa') {
  setMode('login');
  dialog.showModal();
  const code = prompt('Verifica tu cuenta administradora con el código de tu aplicación de autenticación:');
  if (code) api('/auth/login/2fa', { method: 'POST', body: JSON.stringify({ code }) }).then(({ user }) => {
    if (user.roles?.some(role => ['admin', 'superadmin'].includes(role))) location.href = '/admin/';
    else $('#authMessage').textContent = 'La cuenta no tiene permisos de administración.';
  }).catch(error => { $('#authMessage').textContent = error.message; });
  else $('#authMessage').textContent = 'Necesitas completar la verificación de dos pasos para acceder.';
}
