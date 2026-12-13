import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { SaveStateService } from './save-state.service';

describe('SaveStateService', () => {
    let service: SaveStateService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()]
        });
        service = TestBed.inject(SaveStateService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('uses the numeric account ID for saving and loading', () => {
        service.save(42, 'nes:game', new Uint8Array([1])).subscribe();
        const save = http.expectOne(request => request.url === `${environment.backendContext}savestate/42`);
        expect(save.request.method).toBe('PUT');
        expect(save.request.params.get('gameKey')).toBe('nes:game');
        save.flush(null);

        service.load(42, 'nes:game').subscribe();
        const load = http.expectOne(request => request.url === `${environment.backendContext}savestate/42`);
        expect(load.request.method).toBe('GET');
        load.flush(new ArrayBuffer(0));
    });

    it('rejects invalid account IDs before sending a request', () => {
        expect(() => service.load(0, 'game')).toThrow();
        expect(() => service.load(-1, 'game')).toThrow();
        expect(() => service.load(1.5, 'game')).toThrow();
    });
});
