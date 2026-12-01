import { createBrowserRouter, RouterProvider } from 'react-router';
import { routes } from '@/routes';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import { applyThemeColor, applyThemeMode, readThemeColor, readThemeMode } from './theme/theme';
import { loadBranding } from './api/branding';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './api/queryClient';

applyThemeColor(readThemeColor());
applyThemeMode(readThemeMode());
// App name, logo, default theme and sidebar links from Custom Metadata (ZeroClick Branding).
void loadBranding();

// Normalize basename: strip trailing slash so it matches URLs like /lwr/application/ai/c-app
const rawBasePath = (globalThis as any).SFDC_ENV?.basePath;
const basename =
  typeof rawBasePath === 'string' ? rawBasePath.replace(/\/+$/, '') : undefined;
const router = createBrowserRouter(routes, { basename });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    
    {/* One data cache for every page: coming back to a page shows its data at once. */}
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
);
