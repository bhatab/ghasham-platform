export function isAdminRouteActive(pathname: string, href: string, links: readonly string[]): boolean {
  if (pathname === href) return true;
  if (href === "/admin" || href === "/admin/store" || !pathname.startsWith(`${href}/`)) return false;
  return !links.some((other) => other !== href && other.startsWith(`${href}/`) && (pathname === other || pathname.startsWith(`${other}/`)));
}
