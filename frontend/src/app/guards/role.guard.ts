import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { User } from '../models';

function resolveCurrentUser(auth: AuthService): User | null {
  const signalUser = auth.user();
  if (signalUser) return signalUser;
  if (typeof window === 'undefined') return null;
  try {
    const token = localStorage.getItem('milky_token');
    const raw = localStorage.getItem('milky_user');
    if (token && raw) return JSON.parse(raw) as User;
  } catch {
    return null;
  }
  return null;
}

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = resolveCurrentUser(auth);

  if (!user) {
    return router.createUrlTree(['/auth/login'], {
      queryParams: { redirect: state.url },
    });
  }
  return true;
};

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = resolveCurrentUser(auth);

  if (!user) {
    return router.createUrlTree(['/auth/login'], {
      queryParams: { redirect: state.url },
    });
  }

  if (user.role === 'Admin') {
    return true;
  }

  // Staff không được vào trang Admin -> chuyển về Staff Dashboard
  if (user.role === 'Staff') {
    return router.createUrlTree(['/staff-dashboard']);
  }

  return router.createUrlTree(['/']);
};

export const staffGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = resolveCurrentUser(auth);

  if (!user) {
    return router.createUrlTree(['/auth/login'], {
      queryParams: { redirect: state.url },
    });
  }

  if (user.role === 'Staff' || user.role === 'Admin') {
    return true;
  }

  return router.createUrlTree(['/']);
};
