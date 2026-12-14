import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';

@Component({ template: '' })
class BlogRouteStub {}

describe('blog routes', () => {
    it('redirects legacy links while retaining category, post and query parameters', async () => {
        TestBed.configureTestingModule({
            providers: [provideRouter(routes.map(route =>
                route.path === 'blogs' || route.path?.startsWith('blogs/:')
                    ? { path: route.path, component: BlogRouteStub }
                    : route
            ))]
        });
        const harness = await RouterTestingHarness.create();
        const router = TestBed.inject(Router);

        for (const [oldUrl, newUrl] of [
            ['/tutorials', '/blogs'],
            ['/tutorials/wow', '/blogs/wow'],
            ['/tutorials/wow/42?q=guia', '/blogs/wow/42?q=guia'],
            ['/diablo2/tutorials', '/blogs/diablo2'],
            ['/arcade/tutorials', '/blogs/arcade'],
            ['/warcraft3/tutorials', '/blogs/warcraft3']
        ]) {
            await harness.navigateByUrl(oldUrl, BlogRouteStub);
            expect(router.url).toBe(newUrl);
        }
    });
});
