import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { BlogComment, BlogDocument, BlogListItem, BlogVoteSummary } from '../models/blog.models';

@Injectable({ providedIn: 'root' })
export class BlogService {
    private readonly http = inject(HttpClient);
    private readonly apiUrl = environment.backendContext;

    getBlogs(category: string | null, search = ''): Observable<BlogListItem[]> {
        let params = new HttpParams();
        if (category) {
            params = params.set('category', category);
        }
        if (search.trim()) {
            params = params.set('q', search.trim());
        }

        return this.http.get<BlogListItem[]>(`${this.apiUrl}blogs`, { params });
    }

    getBlog(slug: string): Observable<BlogDocument> {
        return this.http.get<BlogDocument>(`${this.apiUrl}blogs/${encodeURIComponent(slug)}`);
    }

    getComments(slug: string): Observable<BlogComment[]> {
        return this.http.get<BlogComment[]>(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/comments`
        );
    }

    createComment(slug: string, payload: FormData): Observable<BlogComment> {
        return this.http.post<BlogComment>(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/comments`, payload
        );
    }

    updateComment(slug: string, commentId: number, payload: FormData): Observable<BlogComment> {
        return this.http.put<BlogComment>(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/comments/${commentId}`, payload
        );
    }

    deleteComment(slug: string, commentId: number): Observable<void> {
        return this.http.delete<void>(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/comments/${commentId}`
        );
    }

    voteComment(slug: string, commentId: number, value: 1 | -1): Observable<BlogVoteSummary> {
        return this.http.put<BlogVoteSummary>(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/comments/${commentId}/vote`, { value }
        );
    }

    vote(slug: string, value: 1 | -1): Observable<BlogVoteSummary> {
        return this.http.put<BlogVoteSummary>(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/vote`, { value }
        );
    }

    getImage(slug: string, fileName: string): Observable<Blob> {
        return this.http.get(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/images/${encodeURIComponent(fileName)}`,
            { responseType: 'blob' }
        );
    }

    getImages(slug: string): Observable<string[]> {
        return this.http.get<string[]>(`${this.apiUrl}blogs/${encodeURIComponent(slug)}/images`);
    }

    getCoverImage(slug: string): Observable<Blob> {
        return this.http.get(
            `${this.apiUrl}blogs/${encodeURIComponent(slug)}/cover`,
            { responseType: 'blob' }
        );
    }

    publishBlog(payload: FormData): Observable<BlogDocument> {
        return this.http.post<BlogDocument>(`${this.apiUrl}blogs`, payload);
    }

    updateBlog(slug: string, payload: FormData): Observable<BlogDocument> {
        return this.http.put<BlogDocument>(`${this.apiUrl}blogs/${encodeURIComponent(slug)}`, payload);
    }

    deleteBlog(slug: string): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}blogs/${encodeURIComponent(slug)}`);
    }

    imageBaseUrl(slug: string): string {
        return new URL(`blogs/${encodeURIComponent(slug)}/`, this.apiUrl).toString();
    }
}