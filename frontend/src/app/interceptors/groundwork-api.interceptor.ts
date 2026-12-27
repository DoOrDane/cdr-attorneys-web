import { HttpInterceptorFn } from '@angular/common/http';

interface GroundworkConfig {
  apiBaseUrl?: string;
  tenantSlug?: string;
}

export const groundworkApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }

  const cfg: GroundworkConfig =
    typeof window !== 'undefined' ? ((window as unknown as Record<string, unknown>)['__GW_CONFIG__'] as GroundworkConfig | undefined) ?? {} : {};
  const apiBase = (cfg.apiBaseUrl ?? '').replace(/\/+$/, '');
  const tenantSlug = cfg.tenantSlug || 'derose-attorneys';

  const cloned = req.clone({
    url: apiBase ? `${apiBase}${req.url}` : req.url,
    setHeaders: { 'X-Groundwork-Tenant': tenantSlug },
  });

  return next(cloned);
};
