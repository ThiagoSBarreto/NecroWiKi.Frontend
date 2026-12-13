import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { TutorialComment, TutorialDocument, TutorialListItem, TutorialVoteSummary } from '../models/tutorial.models';

@Injectable({ providedIn: 'root' })
export class TutorialService {
    private readonly http = inject(HttpClient);
    private readonly apiUrl = environment.backendContext;

    getTutorials(category: string | null, search = ''): Observable<TutorialListItem[]> {
        let params = new HttpParams();
        if (category) {
            params = params.set('category', category);
        }
        if (search.trim()) {
            params = params.set('q', search.trim());
        }

        return this.http.get<TutorialListItem[]>(`${this.apiUrl}tutorials`, { params });
    }

    getTutorial(slug: string): Observable<TutorialDocument> {
        return this.http.get<TutorialDocument>(`${this.apiUrl}tutorials/${encodeURIComponent(slug)}`);
    }

    getComments(slug: string): Observable<TutorialComment[]> {
        return this.http.get<TutorialComment[]>(
            `${this.apiUrl}tutorials/${encodeURIComponent(slug)}/comments`
        );
    }

    createComment(slug: string, payload: FormData): Observable<TutorialComment> {
        return this.http.post<TutorialComment>(
            `${this.apiUrl}tutorials/${encodeURIComponent(slug)}/comments`, payload
        );
    }

    updateComment(slug: string, commentId: number, payload: FormData): Observable<TutorialComment> {
        return this.http.put<TutorialComment>(
            `${this.apiUrl}tutorials/${encodeURIComponent(slug)}/comments/${commentId}`, payload
        );
    }

    deleteComment(slug: string, commentId: number): Observable<void> {
        return this.http.delete<void>(
            `${this.apiUrl}tutorials/${encodeURIComponent(slug)}/comments/${commentId}`
        );
    }

    voteComment(slug: string, commentId: number, value: 1 | -1): Observable<TutorialVoteSummary> {
        return this.http.put<TutorialVoteSummary>(
            `${this.apiUrl}tutorials/${encodeURIComponent(slug)}/comments/${commentId}/vote`, { value }
        );
    }

    vote(slug: string, value: 1 | -1): Observable<TutorialVoteSummary> {
        return this.http.put<TutorialVoteSummary>(
            `${this.apiUrl}tutorials/${encodeURIComponent(slug)}/vote`, { value }
        );
    }

    getImage(slug: string, fileName: string): Observable<Blob> {
        return this.http.get(
            `${this.apiUrl}tutorials/${encodeURIComponent(slug)}/images/${encodeURIComponent(fileName)}`,
            { responseType: 'blob' }
        );
    }

    publishTutorial(payload: FormData): Observable<TutorialDocument> {
        return this.http.post<TutorialDocument>(`${this.apiUrl}tutorials`, payload);
    }

    updateTutorial(slug: string, payload: FormData): Observable<TutorialDocument> {
        return this.http.put<TutorialDocument>(`${this.apiUrl}tutorials/${encodeURIComponent(slug)}`, payload);
    }

    deleteTutorial(slug: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}tutorials/${encodeURIComponent(slug)}`);
    }

    imageBaseUrl(slug: string): string {
        return new URL(`tutorials/${encodeURIComponent(slug)}/`, this.apiUrl).toString();
    }
}