import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { GatewayService } from './gateway-service';
import { map, catchError } from 'rxjs/operators';
import { of } from 'rxjs';

export const AuthGuardService: CanActivateFn = (route, state) => {
  const gateway = inject(GatewayService);
  const router = inject(Router);

  if (gateway.isLoggedIn()) {
    return true;
  }

  return gateway.getProfile().pipe(
    map(profile => {
      if (profile && profile.username) {
        gateway.isLoggedIn.set(true);
        gateway.username.set(profile.username);
        return true;
      }
      // Fallback
      router.navigate(['/']);
      return false;
    }),
    catchError(() => {
      router.navigate(['/']);
      return of(false);
    })
  );
};