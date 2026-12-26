import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, catchError, finalize, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { User } from '../interfaces/user.interface';
import { LoggerService, ContextLogger } from './logger.service';
import { CsrfService } from './csrf.service';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly API_URL = `${environment.apiUrl}/auth`;
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$: Observable<User | null> = this.currentUserSubject.asObservable();
  private logger: ContextLogger;
  private sessionRestore$?: Observable<User | null>;

  constructor(
    private http: HttpClient,
    private csrfService: CsrfService,
    private loggerService: LoggerService,
    @Inject(PLATFORM_ID) private platformId: object
  ) {
    this.logger = this.loggerService.createContextLogger('AuthService');
  }

  isAuthenticated(): boolean {
    return this.currentUserSubject.value !== null;
  }

  getCurrentUser(): User | null {
    return this.currentUserSubject.value;
  }

  restoreSession(): Observable<User | null> {
    if (!isPlatformBrowser(this.platformId)) {
      return of(null);
    }
    if (this.currentUserSubject.value) {
      return of(this.currentUserSubject.value);
    }
    if (!this.sessionRestore$) {
      this.sessionRestore$ = this.http.get<User>(`${this.API_URL}/session`).pipe(
        tap(user => this.currentUserSubject.next(user)),
        map(user => user),
        catchError(error => {
          if (error.status === 401) {
            this.currentUserSubject.next(null);
            return of(null);
          }
          return throwError(() => error);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.sessionRestore$;
  }

  register(user: Omit<User, 'id'>): Observable<User> {
    return this.csrfService.refresh().pipe(
      switchMap(() => this.http.post<User>(`${this.API_URL}/register`, user)),
      switchMap(registeredUser => this.csrfService.refresh().pipe(map(() => registeredUser))),
      tap(registeredUser => {
        this.currentUserSubject.next(registeredUser);
        this.sessionRestore$ = of(registeredUser);
        this.logger.info('User registered successfully', { userId: registeredUser.id });
      }),
      catchError(error => {
        this.logger.error('Registration failed', { status: error.status });
        return throwError(() => error);
      })
    );
  }

  login(email: string, password: string): Observable<User> {
    return this.csrfService.refresh().pipe(
      switchMap(() => this.http.post<User>(`${this.API_URL}/login`, { email, password })),
      switchMap(user => this.csrfService.refresh().pipe(map(() => user))),
      tap(user => {
        this.currentUserSubject.next(user);
        this.sessionRestore$ = of(user);
        this.logger.info('User logged in successfully', { userId: user.id });
      }),
      catchError(error => {
        this.logger.error('Login failed', { status: error.status });
        return throwError(() => error);
      })
    );
  }

  logout(): Observable<void> {
    return this.csrfService.refresh().pipe(
      switchMap(() => this.http.post<void>(`${this.API_URL}/logout`, {})),
      map(() => undefined),
      tap(() => this.logger.info('User logged out')),
      catchError(error => {
        this.logger.error('Logout failed', { status: error.status });
        return throwError(() => error);
      }),
      finalize(() => {
        this.currentUserSubject.next(null);
        this.sessionRestore$ = undefined;
        this.csrfService.clear();
      })
    );
  }
}
