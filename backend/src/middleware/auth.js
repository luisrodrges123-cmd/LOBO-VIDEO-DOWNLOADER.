export function requireAuth(req,res,next) { if (!req.session.user) return res.status(401).json({error:'Inicia sesión para continuar.'}); if (req.session.user.status !== 'active') return res.status(403).json({error:'La cuenta no está activa.'}); next(); }
import { pool } from '../db/pool.js';

async function enforceAdmin2FA(req,res,roles){
  if (!roles.some(role=>role==='admin'||role==='superadmin') || req.path.includes('/security/2fa')) return true;
  const result=await pool.query('SELECT admin_totp_enabled_at FROM users WHERE id=$1',[req.session.user.id]);
  if(result.rows[0]?.admin_totp_enabled_at)return true;
  res.status(403).json({error:'Configura la verificación de dos pasos antes de usar el panel administrativo.',code:'ADMIN_2FA_REQUIRED'});
  return false;
}

export function requireRoles(...allowed) {
  return async (req,res,next) => {
    if (!req.session.user || req.session.user.status !== 'active') return res.status(401).json({error:'Inicia sesión para continuar.'});
    try {
      const result = await pool.query('SELECT role FROM user_roles WHERE user_id=$1',[req.session.user.id]);
      const roles = result.rows.map(row => row.role);
      if (!roles.some(role => allowed.includes(role))) return res.status(403).json({error:'No tienes permisos para esta acción.'});
      if(!await enforceAdmin2FA(req,res,roles))return;
      req.currentRoles = roles;
      next();
    } catch (error) { next(error); }
  };
}

export const requireAdmin = requireRoles('admin','superadmin');
export const requireSuperAdmin = requireRoles('superadmin');
export const requireModerator = requireRoles('moderator','admin','superadmin');

export const ROLE_PERMISSIONS = Object.freeze({
  superadmin:['users.read','users.manage','roles.manage','providers.manage','analytics.read','audit.read','security.manage','settings.manage','reports.read','media.moderate'],
  admin:['users.read','users.manage','providers.manage','analytics.read','audit.read','settings.manage','reports.read','media.moderate'],
  moderator:['reports.read','media.moderate'],
  user:['profile.read','profile.update','history.read','links.validate']
});

export function requirePermission(permission) {
  return async (req,res,next) => {
    if (!req.session.user || req.session.user.status !== 'active') return res.status(401).json({error:'Inicia sesión para continuar.'});
    try {
      const result = await pool.query('SELECT rp.permission FROM user_roles ur JOIN role_permissions rp ON rp.role=ur.role WHERE ur.user_id=$1',[req.session.user.id]);
      const allowed = result.rows.some(row => row.permission === permission);
      if (!allowed) return res.status(403).json({error:'No tienes permisos para esta acción.'});
      const roleResult=await pool.query('SELECT role FROM user_roles WHERE user_id=$1',[req.session.user.id]),roles=roleResult.rows.map(row=>row.role);
      if(!await enforceAdmin2FA(req,res,roles))return;
      req.currentRoles = roles;
      next();
    } catch (error) { next(error); }
  };
}
