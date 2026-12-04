export function shouldRefreshTreeAfterSessionAction(
  result: { refreshed: boolean; invalidated: boolean },
  serverAuthenticated: boolean,
): boolean {
  return result.invalidated || (result.refreshed && !serverAuthenticated);
}
