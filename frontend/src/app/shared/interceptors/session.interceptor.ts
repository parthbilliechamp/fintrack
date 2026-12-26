import { Injectable } from '@angular/core';
import {
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest
} from '@angular/common/http';
import { Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CsrfService } from '../services/csrf.service';

@Injectable()
export class SessionInterceptor implements HttpInterceptor {
  constructor(private csrfService: CsrfService) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!request.url.startsWith(environment.apiUrl)) {
      return next.handle(request);
    }

    const unsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase());
    const csrfToken = unsafeMethod ? this.csrfService.getToken() : null;
    const send = (token: string | null): Observable<HttpEvent<unknown>> => {
      const headers = token ? request.headers.set('X-CSRF-Token', token) : request.headers;
      return next.handle(request.clone({ withCredentials: true, headers }));
    };

    if (unsafeMethod && !csrfToken) {
      return this.csrfService.refresh().pipe(
        switchMap(() => send(this.csrfService.getToken()))
      );
    }
    return send(csrfToken);
  }
}
