import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class CsrfService {
  private readonly API_URL = `${environment.apiUrl}/auth`;
  private csrfToken: string | null = null;

  constructor(private http: HttpClient) {}

  getToken(): string | null {
    return this.csrfToken;
  }

  refresh(): Observable<void> {
    return this.http.get<{ token: string }>(`${this.API_URL}/csrf`).pipe(
      tap(response => {
        this.csrfToken = response.token;
      }),
      map(() => undefined)
    );
  }

  clear(): void {
    this.csrfToken = null;
  }
}
