import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { NEVER, of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { TutorialDocument } from '../models/tutorial.models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TutorialService } from '../services/tutorial.service';
import { TutorialsComponent } from './tutorials';

describe('TutorialsComponent editor', () => {
    let fixture: ComponentFixture<TutorialsComponent>;
    let component: TutorialsComponent;
    const tutorial: TutorialDocument = {
        slug: 'guia',
        title: 'Guia',
        category: 'wow',
        summary: 'Resumo',
        videoUrl: null,
        ownerId: 'owner',
        ownerName: 'Autor',
        updatedAt: '2026-01-01',
        markdown: '# Conteúdo original'
    };
    let service: {
        getTutorials: ReturnType<typeof vi.fn>;
        getTutorial: ReturnType<typeof vi.fn>;
        getImage: ReturnType<typeof vi.fn>;
        publishTutorial: ReturnType<typeof vi.fn>;
        updateTutorial: ReturnType<typeof vi.fn>;
    };
    let toast: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        service = {
            getTutorials: vi.fn().mockReturnValue(of([])),
            getTutorial: vi.fn().mockReturnValue(of(tutorial)),
            getImage: vi.fn(),
            publishTutorial: vi.fn().mockReturnValue(NEVER),
            updateTutorial: vi.fn().mockReturnValue(NEVER)
        };
        toast = { error: vi.fn(), success: vi.fn() };
        await TestBed.configureTestingModule({
            imports: [TutorialsComponent],
            providers: [
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
                { provide: Router, useValue: { navigate: vi.fn() } },
                { provide: TutorialService, useValue: service },
                { provide: ToastService, useValue: toast },
                { provide: AuthService, useValue: { isAdmin: () => false, account: () => null } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(TutorialsComponent);
        component = fixture.componentInstance;
    });

    async function readFile(file: File): Promise<string> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsText(file);
        });
    }

    it('sends the entered Markdown as a file when creating and rejects empty content', async () => {
        component.openCreateDialog();
        component.title = 'Guia';
        component.summary = 'Resumo';
        component.markdown = '  ';
        component.publish();
        expect(service.publishTutorial).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalled();

        component.markdown = '# Novo guia\n\nConteúdo';
        component.publish();
        const payload = service.publishTutorial.mock.calls[0][0] as FormData;
        const file = payload.get('markdownFile') as File;
        expect(file.name).toBe('tutorial.md');
        expect(await readFile(file)).toBe('# Novo guia\n\nConteúdo');
    });

    it('loads the existing content and sends edits on update', async () => {
        component.openEditDialog({ ...tutorial, videoUrl: 'https://example.com/video.mp4' });
        expect(component.markdown).toBe(tutorial.markdown);
        component.markdown = '# Alterado';
        component.publish();
        expect(service.updateTutorial.mock.calls[0][0]).toBe('guia');
        const payload = service.updateTutorial.mock.calls[0][1] as FormData;
        expect(await readFile(payload.get('markdownFile') as File)).toBe('# Alterado');
        expect(payload.get('videoUrl')).toBe('https://example.com/video.mp4');
        component.closeCreateDialog();
        component.openCreateDialog();
        expect(component.markdown).toBe('');
    });

    it('adds images across selections, replaces duplicate names and sends only remaining images', () => {
        component.openCreateDialog();
        component.title = 'Guia';
        component.summary = 'Resumo';
        component.markdown = '# Guia';
        const first = new File(['first'], 'first.png', { type: 'image/png' });
        const second = new File(['second'], 'second.png', { type: 'image/png' });
        const replacement = new File(['replacement'], 'first.png', { type: 'image/png' });
        const input = document.createElement('input');
        input.type = 'file';
        input.addEventListener('change', event => component.onImagesSelected(event));
        const select = (files: File[]) => {
            Object.defineProperty(input, 'files', { configurable: true, value: files });
            input.dispatchEvent(new Event('change'));
        };

        select([first]);
        select([second]);
        select([replacement]);
        select([]);
        expect(component.imageFiles).toEqual([replacement, second]);
        component.removeImage(replacement);
        component.publish();
        const payload = service.publishTutorial.mock.calls[0][0] as FormData;
        expect(payload.getAll('images')).toEqual([second]);
    });

    it('refreshes the current article after saving without changing its URL', () => {
        const updated = { ...tutorial, markdown: '# Atualizado' };
        service.updateTutorial.mockReturnValue(of(updated));
        service.getTutorial.mockReturnValue(of(updated));
        component.isArticle.set(true);
        component.tutorial.set(tutorial);
        component.openEditDialog(tutorial);
        component.markdown = updated.markdown;
        component.publish();
        expect(service.getTutorial).toHaveBeenCalledWith(tutorial.slug);
        expect(component.tutorial()?.markdown).toBe(updated.markdown);
    });

    it('renders sanitized Markdown in preview and returns to editing', async () => {
        component.openCreateDialog();
        component.markdown = '# Título\n\n**Texto**<script>alert(1)</script>';
        component.togglePreview();
        await vi.waitFor(() => expect(component.previewMarkdown()).toContain('<strong>Texto</strong>'));
        expect(component.previewMarkdown()).toContain('<h1>');
        expect(component.previewMarkdown()).toContain('<strong>Texto</strong>');
        expect(component.previewMarkdown()).not.toContain('<script>');
        component.togglePreview();
        expect(component.showingPreview()).toBe(false);
        expect(component.markdown).toContain('**Texto**');
    });

    it('uses selected images before saved images and discards a late preview after closing', async () => {
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        const create = vi.fn().mockReturnValue('blob:preview');
        const revoke = vi.fn();
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
        try {
            component.openEditDialog(tutorial);
            const selected = new File(['image'], 'nova.png', { type: 'image/png' });
            component.imageFiles = [selected];
            component.markdown = '![Nova](images/nova.png)';
            component.togglePreview();
            await vi.waitFor(() => expect(component.previewMarkdown()).toContain('blob:preview'));
            expect(create).toHaveBeenCalledWith(selected);
            expect(service.getImage).not.toHaveBeenCalled();
            service.getImage.mockReturnValue(of(new Blob(['saved image'])));
            component.removeImage(selected);
            await vi.waitFor(() => expect(service.getImage).toHaveBeenCalledWith('guia', 'nova.png'));
            await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:preview'));
            component.togglePreview();
            expect(revoke).toHaveBeenCalledWith('blob:preview');

            const image = new Subject<Blob>();
            service.getImage.mockReturnValue(image);
            component.markdown = '![Salva](images/salva.png)';
            component.togglePreview();
            await vi.waitFor(() => expect(service.getImage).toHaveBeenCalledWith('guia', 'salva.png'));
            component.closeCreateDialog();
            image.next(new Blob(['saved']));
            image.complete();
            await vi.waitFor(() => expect(revoke).toHaveBeenCalledTimes(3));
            expect(component.previewMarkdown()).toBe('');
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });
});
