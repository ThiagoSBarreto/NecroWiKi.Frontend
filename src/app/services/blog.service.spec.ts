import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { BlogService } from './blog.service';

describe('BlogService', () => {
    let service: BlogService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()]
        });
        service = TestBed.inject(BlogService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('loads the blog feed and a post from the renamed API', () => {
        service.getBlogs('wow', '  guia  ').subscribe();
        const list = http.expectOne(request =>
            request.url === `${environment.backendContext}blogs` &&
            request.params.get('category') === 'wow' && request.params.get('q') === 'guia'
        );
        expect(list.request.method).toBe('GET');
        list.flush([]);

        service.getBlog('42').subscribe();
        const post = http.expectOne(`${environment.backendContext}blogs/42`);
        expect(post.request.method).toBe('GET');
        post.flush({});
    });

    it('uses the renamed API for post changes and images', () => {
        const payload = new FormData();
        service.publishBlog(payload).subscribe();
        const create = http.expectOne(`${environment.backendContext}blogs`);
        expect(create.request.method).toBe('POST');
        expect(create.request.body).toBe(payload);
        create.flush({});

        service.updateBlog('42', payload).subscribe();
        const update = http.expectOne(`${environment.backendContext}blogs/42`);
        expect(update.request.method).toBe('PUT');
        expect(update.request.body).toBe(payload);
        update.flush({});

        service.deleteBlog('42').subscribe();
        const remove = http.expectOne(`${environment.backendContext}blogs/42`);
        expect(remove.request.method).toBe('DELETE');
        remove.flush(null);

        service.getImage('42', 'a b.png').subscribe();
        const image = http.expectOne(`${environment.backendContext}blogs/42/images/a%20b.png`);
        expect(image.request.responseType).toBe('blob');
        image.flush(new Blob());

        service.getImages('42').subscribe(names => expect(names).toEqual(['a b.png']));
        const images = http.expectOne(`${environment.backendContext}blogs/42/images`);
        expect(images.request.method).toBe('GET');
        images.flush(['a b.png']);

        service.getCoverImage('42').subscribe();
        const cover = http.expectOne(`${environment.backendContext}blogs/42/cover`);
        expect(cover.request.responseType).toBe('blob');
        cover.flush(new Blob());
        expect(service.imageBaseUrl('42')).toBe(new URL('blogs/42/', environment.backendContext).toString());
    });

    it('sends the selected vote and returns the server summary', () => {
        const summary = { upvotes: 2, downvotes: 1, upvoted: false, downvoted: true };
        service.vote('42', -1).subscribe(result => expect(result).toEqual(summary));
        const request = http.expectOne(`${environment.backendContext}blogs/42/vote`);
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
        const request = http.expectOne(`${environment.backendContext}blogs/42/comments`);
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
        const createRequest = http.expectOne(`${environment.backendContext}blogs/42/comments`);
        expect(createRequest.request.method).toBe('POST');
        expect(createRequest.request.body).toBe(payload);
        createRequest.flush(comment);

        service.updateComment('42', 5, payload).subscribe(result => expect(result).toEqual(comment));
        const updateRequest = http.expectOne(`${environment.backendContext}blogs/42/comments/5`);
        expect(updateRequest.request.method).toBe('PUT');
        expect(updateRequest.request.body).toBe(payload);
        updateRequest.flush(comment);
    });

    it('deletes a comment through its post route', () => {
        service.deleteComment('42', 5).subscribe();
        const request = http.expectOne(`${environment.backendContext}blogs/42/comments/5`);
        expect(request.request.method).toBe('DELETE');
        request.flush(null);
    });

    it('sends a comment vote through the comment route', () => {
        const summary = { upvotes: 0, downvotes: 1, upvoted: false, downvoted: true };
        service.voteComment('42', 5, -1).subscribe(result => expect(result).toEqual(summary));
        const request = http.expectOne(`${environment.backendContext}blogs/42/comments/5/vote`);
        expect(request.request.method).toBe('PUT');
        expect(request.request.body).toEqual({ value: -1 });
        request.flush(summary);
    });
});
