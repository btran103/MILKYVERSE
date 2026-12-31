import { ApplicationConfig, importProvidersFrom, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { LucideAngularModule, icons } from 'lucide-angular';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled',
      })
    ),
    importProvidersFrom(
      LucideAngularModule.pick({
        ...icons,
        AlertCircle: icons.CircleAlert,
        AlertTriangle: icons.TriangleAlert,
        CheckCircle: icons.CircleCheck,
        CheckCircle2: icons.CircleCheck,
        XCircle: icons.CircleX,
      })
    ),
  ],
};
