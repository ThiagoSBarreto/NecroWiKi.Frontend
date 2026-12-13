import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { TutorialService } from './tutorial.service';

describe('TutorialService voting', () => {
    let service: TutorialService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()]
        });
        service = TestBed.inject(TutorialService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('sends the selected vote and returns the server summary', () => {
        const summary = { upvotes: 2, downvotes: 1, upvoted: false, downvoted: true };
        service.vote('42', -1).subscribe(result => expect(result).toEqual(summary));
        const request = http.expectOne(`${environment.backendContext}tutorials/42/vote`);
        expect(request.request.method).toBe('PUT');
        expect(request.request.body).toEqual({ value: -1 });
        request.flush(summary);
    });

    it('loads ordered comments for a post', () => {
        const comments = [{
            id: 2,
            ownerId: 7,
            ownerName: 'Jogador',
            createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z',
            markdown: '**Olá**'
        }];
        service.getComments('42').subscribe(result => expect(result).toEqual(comments));
        const request = http.expectOne(`${environment.backendContext}tutorials/42/comments`);
        expect(request.request.method).toBe('GET');
        request.flush(comments);
    });

    it('creates and updates comments through the post comment routes', () => {
        const payload = new FormData();
        const comment = {
            id: 5,
            ownerId: 7,
            ownerName: 'Jogador',
            createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z',
            markdown: 'Comentário'
        };
        service.createComment('42', payload).subscribe(result => expect(result).toEqual(comment));
        const createRequest = http.expectOne(`${environment.backendContext}tutorials/42/comments`);
        expect(createRequest.request.method).toBe('POST');
        expect(createRequest.request.body).toBe(payload);
        createRequest.flush(comment);

        service.updateComment('42', 5, payload).subscribe(result => expect(result).toEqual(comment));
        const updateRequest = http.expectOne(`${environment.backendContext}tutorials/42/comments/5`);
        expect(updateRequest.request.method).toBe('PUT');
        expect(updateRequest.request.body).toBe(payload);
        updateRequest.flush(comment);
    });

    it('deletes a comment through its post route', () => {
        service.deleteComment('42', 5).subscribe();
        const request = http.expectOne(`${environment.backendContext}tutorials/42/comments/5`);
        expect(request.request.method).toBe('DELETE');
        request.flush(null);
    });

    it('sends a comment vote through the comment route', () => {
        const summary = { upvotes: 0, downvotes: 1, upvoted: false, downvoted: true };
        service.voteComment('42', 5, -1).subscribe(result => expect(result).toEqual(summary));
        const request = http.expectOne(`${environment.backendContext}tutorials/42/comments/5/vote`);
        expect(request.request.method).toBe('PUT');
        expect(request.request.body).toEqual({ value: -1 });
        request.flush(summary);
    });
});
