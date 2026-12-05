import { env } from '../config/env.js';

export const mailConfigured = Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);

export async function sendMail({to,subject,html}) {
  if (!mailConfigured) throw new Error('El correo transaccional no está configurado.');
  const response = await fetch('https://api.resend.com/emails', {
    method:'POST',
    headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify({from:env.EMAIL_FROM,to:[to],subject,html})
  });
  if (!response.ok) throw new Error('El proveedor de correo no pudo enviar el mensaje.');
}
