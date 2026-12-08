/** Which tab owns a path. Today also owns the module dashboard and the session log / done screens. */
const ALSO: Record<string, string[]> = {
  "/today": ["/dashboard", "/log"],
};

export function isNavActive(pathname: string, href: string): boolean {
  const roots = [href, ...(ALSO[href] ?? [])];
  return roots.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
