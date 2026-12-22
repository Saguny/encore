import { Service, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export type UploadKind = 'photo' | 'avatar' | 'banner';

@Service()
export class UploadService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:8000';

  readonly maxBytes = 15 * 1024 * 1024;

  upload(file: File, kind: UploadKind): Observable<string> {
    const body = new FormData();
    body.append('file', file);
    const params = new HttpParams().set('kind', kind);
    return this.http
      .post<{ url: string }>(`${this.apiUrl}/api/upload`, body, { params, withCredentials: true })
      .pipe(map((res) => res.url));
  }

  errorMessage(err: any): string {
    if (err?.status === 413) return 'Image is too big (max 15 MB)';
    if (err?.status === 415) return 'Only JPEG, PNG or WebP images';
    return typeof err?.error?.detail === 'string' ? err.error.detail : 'Upload failed';
  }
}
