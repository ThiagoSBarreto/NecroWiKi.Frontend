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
});
