// One attribute on <html> decides which set of component tokens applies:
// the signed-in app and its account screens, the admin, or the public site.
const site = new Set(['/', '/features', '/about', '/pricing']);
export function surfaceForPath(pathname) {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  return site.has(pathname) ? 'site' : 'app';
}
