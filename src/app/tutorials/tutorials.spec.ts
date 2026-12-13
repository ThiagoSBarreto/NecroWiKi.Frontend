import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { vi } from 'vitest';
import { ConfirmationService } from 'primeng/api';

import { TutorialComment, TutorialDocument } from '../models/tutorial.models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TutorialService } from '../services/tutorial.service';
import { TutorialsComponent } from './tutorials';

describe('TutorialsComponent editor', () => {
    let fixture: ComponentFixture<TutorialsComponent>;
    let component: TutorialsComponent;
    const tutorial: TutorialDocument = {
        id: 1,
        slug: 'guia',
        title: 'Guia',
        category: 'wow',
        summary: 'Resumo',
        videoUrl: null,
        ownerId: 1,
        ownerName: 'Autor',
        createdAt: '2025-12-01',
        updatedAt: '2026-01-01',
        upvotes: 12,
        downvotes: 3,
        upvoted: false,
        downvoted: false,
        comments: 0,
        markdown: '# Conteúdo original'
    };
    let service: {
        getTutorials: ReturnType<typeof vi.fn>;
        getTutorial: ReturnType<typeof vi.fn>;
        getComments: ReturnType<typeof vi.fn>;
        createComment: ReturnType<typeof vi.fn>;
        updateComment: ReturnType<typeof vi.fn>;
        deleteComment: ReturnType<typeof vi.fn>;
        voteComment: ReturnType<typeof vi.fn>;
        getImage: ReturnType<typeof vi.fn>;
        publishTutorial: ReturnType<typeof vi.fn>;
        updateTutorial: ReturnType<typeof vi.fn>;
        deleteTutorial: ReturnType<typeof vi.fn>;
        vote: ReturnType<typeof vi.fn>;
    };
    let confirmation: { confirm: ReturnType<typeof vi.fn>; requireConfirmation$: typeof NEVER };
    let toast: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        service = {
            getTutorials: vi.fn().mockReturnValue(of([])),
            getTutorial: vi.fn().mockReturnValue(of(tutorial)),
            getComments: vi.fn().mockReturnValue(of([])),
            createComment: vi.fn(),
            updateComment: vi.fn(),
            deleteComment: vi.fn(),
            voteComment: vi.fn(),
            getImage: vi.fn(),
            publishTutorial: vi.fn().mockReturnValue(NEVER),
            updateTutorial: vi.fn().mockReturnValue(NEVER),
            deleteTutorial: vi.fn(),
            vote: vi.fn()
        };
        confirmation = { confirm: vi.fn(), requireConfirmation$: NEVER };
        toast = { error: vi.fn(), success: vi.fn() };
        await TestBed.configureTestingModule({
            imports: [TutorialsComponent],
            providers: [
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
                { provide: Router, useValue: { navigate: vi.fn() } },
                { provide: TutorialService, useValue: service },
                { provide: ConfirmationService, useValue: confirmation },
                { provide: ToastService, useValue: toast },
                { provide: AuthService, useValue: { isAdmin: () => false, account: () => null } }
            ]
        }).overrideComponent(TutorialsComponent, {
            set: { providers: [{ provide: ConfirmationService, useValue: confirmation }] }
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

    it('allows the numeric owner ID to manage their own post', () => {
        vi.spyOn(TestBed.inject(AuthService), 'account').mockReturnValue({
            id: 1, userName: 'Autor', role: 'User'
        });
        expect(component.canManage(tutorial)).toBe(true);
        expect(component.canManage({ ...tutorial, ownerId: 2 })).toBe(false);
    });

    it('orders posts by creation date and shows their vote counts', () => {
        service.getTutorials.mockReturnValue(of([
            { ...tutorial, slug: 'antigo', title: 'Antigo', createdAt: '2025-01-01', updatedAt: '2026-07-01' },
            { ...tutorial, slug: 'recente', title: 'Recente', createdAt: '2026-06-01', upvotes: 0, downvotes: 2 }
        ]));
        component.onSearchChange('');
        fixture.detectChanges();

        const cards = fixture.nativeElement.querySelectorAll('.tutorial-card');
        expect(cards[0].textContent).toContain('Recente');
        expect(cards[1].textContent).toContain('Antigo');
        expect(cards[0].querySelector('time').getAttribute('datetime')).toBe('2026-06-01');
        expect(cards[0].querySelector('.post-votes button:first-child').textContent.trim()).toBe('0');
        expect(cards[0].querySelector('.post-votes button:last-child').textContent.trim()).toBe('2');
        expect(cards[0].querySelector('.comment-count').textContent.trim()).toBe('0');
        expect(cards[0].querySelector('.post-votes button').disabled).toBe(false);
        expect(cards[0].querySelector('.post-votes button:last-child').disabled).toBe(false);
        cards[0].querySelector('.tutorial-card__open').click();
        expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/tutorials', 'wow', 'recente']);
    });

    it('shows creation date and vote counts below the article', () => {
        service.vote.mockReturnValue(of({ upvotes: 13, downvotes: 3, upvoted: true, downvoted: false }));
        component.isArticle.set(true);
        component.tutorial.set({ ...tutorial });
        component.loading.set(false);
        fixture.detectChanges();

        const article = fixture.nativeElement.querySelector('.tutorial-article');
        expect(article.querySelector('.article-votes')).not.toBeNull();
        expect(article.querySelector('.article-votes .comment-count').textContent.trim()).toBe('0');
        expect(article.querySelector('time').getAttribute('datetime')).toBe(tutorial.createdAt);
        expect(article.querySelector('.article-votes button:first-child').textContent.trim()).toBe('12');
        expect(article.querySelector('.article-votes button:last-child').textContent.trim()).toBe('3');
        const upvoteButton = article.querySelector('.article-votes button:first-child');
        expect(upvoteButton.disabled).toBe(false);
        upvoteButton.click();
        fixture.detectChanges();
        expect(service.vote).toHaveBeenCalledWith(tutorial.slug, 1);
        expect(upvoteButton.textContent.trim()).toBe('13');
    });

    it('handles a downvote when clicking the article button', () => {
        service.vote.mockReturnValue(of({ upvotes: 12, downvotes: 4, upvoted: false, downvoted: true }));
        component.isArticle.set(true);
        component.tutorial.set({ ...tutorial });
        component.loading.set(false);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('.article-votes button:last-child');
        expect(button.disabled).toBe(false);
        button.click();
        fixture.detectChanges();
        expect(service.vote).toHaveBeenCalledWith(tutorial.slug, -1);
        expect(button.textContent.trim()).toBe('4');
    });

    it('creates a Markdown comment, updates its count and limits editing to its owner or an admin', async () => {
        const comment: TutorialComment = {
            id: 8,
            ownerId: 1,
            ownerName: 'Autor do comentário',
            createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z',
            markdown: '**Comentário**',
            parentId: null, isDeleted: false, upvotes: 0, downvotes: 0, upvoted: false, downvoted: false
        };
        vi.spyOn(TestBed.inject(AuthService), 'account').mockReturnValue({
            id: 1, userName: 'Autor', role: 'User'
        });
        service.createComment.mockReturnValue(of(comment));
        component.isArticle.set(true);
        component.loading.set(false);
        component.tutorial.set({ ...tutorial });
        component.commentMarkdown = comment.markdown;
        component.saveComment();
        expect(service.createComment).toHaveBeenCalledWith(
            tutorial.slug, expect.any(FormData)
        );
        const payload = service.createComment.mock.calls[0][1] as FormData;
        expect(await readFile(payload.get('markdownFile') as File)).toBe(comment.markdown);
        expect(component.comments()).toEqual([comment]);
        expect(component.tutorial()?.comments).toBe(1);
        expect(component.canManageComment(comment)).toBe(true);
        expect(component.canManageComment({ ...comment, ownerId: 2 })).toBe(false);
        fixture.detectChanges();
        await vi.waitFor(() => expect(fixture.nativeElement.querySelector('.article-comment')).not.toBeNull());
        expect(fixture.nativeElement.querySelector('.article-comment__meta').textContent).toContain(comment.ownerName);
        expect(fixture.nativeElement.querySelector('.article-comment .comment-edit')).not.toBeNull();
    });

    it('preserves a removed comment as a placeholder and excludes it from the count', () => {
        const comment: TutorialComment = {
            id: 8,
            ownerId: 1,
            ownerName: 'Autor do comentário',
            createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z',
            markdown: 'Comentário',
            parentId: null, isDeleted: false, upvotes: 0, downvotes: 0, upvoted: false, downvoted: false
        };
        vi.spyOn(TestBed.inject(AuthService), 'account').mockReturnValue({
            id: 1, userName: 'Autor', role: 'User'
        });
        service.deleteComment.mockReturnValue(of(undefined));
        component.tutorial.set({ ...tutorial, comments: 1 });
        component.comments.set([comment]);

        component.deleteComment(comment);

        expect(confirmation.confirm).toHaveBeenCalledWith(expect.objectContaining({
            header: 'Excluir comentário',
            message: 'Excluir o comentário de Autor do comentário? Esta ação não pode ser desfeita.',
            acceptLabel: 'Excluir',
            rejectLabel: 'Cancelar'
        }));
        confirmation.confirm.mock.calls[0][0].accept();
        expect(service.deleteComment).toHaveBeenCalledWith(tutorial.slug, comment.id);
        expect(component.comments()).toEqual([{ ...comment, markdown: '', isDeleted: true }]);
        expect(component.tutorial()?.comments).toBe(0);
        expect(toast.success).toHaveBeenCalledWith('Comentário excluído', 'O comentário foi removido.');
    });

    it('renders nested replies under their parent and sends the selected parent when replying', async () => {
        const base: TutorialComment = {
            id: 8, ownerId: 1, ownerName: 'Autor', createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z', markdown: 'Raiz',
            parentId: null, isDeleted: false, upvotes: 0, downvotes: 0, upvoted: false, downvoted: false
        };
        const reply = { ...base, id: 9, parentId: 8, markdown: 'Resposta' };
        const nested = { ...base, id: 10, parentId: 9, markdown: 'Resposta aninhada' };
        component.isArticle.set(true);
        component.loading.set(false);
        component.tutorial.set({ ...tutorial });
        service.createComment.mockReturnValueOnce(of(base)).mockReturnValueOnce(of(reply)).mockReturnValueOnce(of(nested));
        component.commentMarkdown = base.markdown;
        component.saveComment();
        component.replyToComment(base);
        component.commentMarkdown = reply.markdown;
        component.saveComment();
        expect((service.createComment.mock.calls[1][1] as FormData).get('parentId')).toBe('8');
        component.replyToComment(reply);
        component.commentMarkdown = nested.markdown;
        component.saveComment();
        fixture.detectChanges();
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelectorAll('.comment-replies')).toHaveLength(2);
        });
        expect(fixture.nativeElement.querySelector('.comment-replies .comment-replies').textContent).toContain('Resposta aninhada');
        expect(component.tutorial()?.comments).toBe(3);

        vi.spyOn(TestBed.inject(AuthService), 'account').mockReturnValue({
            id: 1, userName: 'Autor', role: 'User'
        });
        service.deleteComment.mockReturnValue(of(undefined));
        component.deleteComment(base);
        confirmation.confirm.mock.calls[0][0].accept();
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('.comment-removed')?.textContent).toContain('[comentário removido]');
            expect(fixture.nativeElement.querySelector('.comment-replies .comment-replies')?.textContent)
                .toContain('Resposta aninhada');
        });
        expect(component.tutorial()?.comments).toBe(2);
    });

    it('uses the server vote summary and preserves it when editing a reply', () => {
        const comment: TutorialComment = {
            id: 9, ownerId: 1, ownerName: 'Autor', createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z', markdown: 'Resposta', parentId: 8,
            isDeleted: false, upvotes: 1, downvotes: 0, upvoted: true, downvoted: false
        };
        const vote = { upvotes: 0, downvotes: 1, upvoted: false, downvoted: true };
        component.tutorial.set({ ...tutorial });
        component.comments.set([comment]);
        service.voteComment.mockReturnValue(of(vote));
        component.voteComment(comment, -1);
        expect(service.voteComment).toHaveBeenCalledWith(tutorial.slug, 9, -1);
        expect(component.comments()[0]).toEqual({ ...comment, ...vote });
        service.updateComment.mockReturnValue(of({ ...comment, ...vote, markdown: 'Editado' }));
        component.editComment(component.comments()[0]);
        component.commentMarkdown = 'Editado';
        component.saveComment();
        expect(component.comments()[0]).toEqual({ ...comment, ...vote, markdown: 'Editado' });
    });

    it('does not change comment votes when the request fails', () => {
        const comment: TutorialComment = {
            id: 8, ownerId: 1, ownerName: 'Autor', createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z', markdown: 'Comentário', parentId: null,
            isDeleted: false, upvotes: 1, downvotes: 0, upvoted: true, downvoted: false
        };
        const request = new Subject<never>();
        service.voteComment.mockReturnValue(request);
        component.tutorial.set({ ...tutorial });
        component.comments.set([comment]);
        component.voteComment(comment, -1);
        component.voteComment(comment, 1);
        expect(service.voteComment).toHaveBeenCalledTimes(1);
        expect(component.votingCommentIds().has(comment.id)).toBe(true);
        request.error(new HttpErrorResponse({ status: 500 }));
        expect(component.votingCommentIds().has(comment.id)).toBe(false);
        expect(component.comments()).toEqual([comment]);
        expect(toast.error).toHaveBeenCalled();
    });

    it('uses the Angular confirmation dialog before deleting a post', () => {
        service.deleteTutorial.mockReturnValue(of(undefined));
        component.deleteTutorial(tutorial);

        expect(confirmation.confirm).toHaveBeenCalledWith(expect.objectContaining({
            header: 'Excluir post',
            message: 'Excluir o post "Guia"? Esta ação não pode ser desfeita.'
        }));
        confirmation.confirm.mock.calls[0][0].accept();
        expect(service.deleteTutorial).toHaveBeenCalledWith(tutorial.slug);
        expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/tutorials', 'wow']);
    });

    it('replaces an upvote with a downvote using the server counts', () => {
        service.getTutorials.mockReturnValue(of([{ ...tutorial, upvotes: 0, downvotes: 0 }]));
        service.vote
            .mockReturnValueOnce(of({ upvotes: 1, downvotes: 0, upvoted: true, downvoted: false }))
            .mockReturnValueOnce(of({ upvotes: 0, downvotes: 1, upvoted: false, downvoted: true }))
            .mockReturnValueOnce(of({ upvotes: 1, downvotes: 0, upvoted: true, downvoted: false }));
        component.onSearchChange('');
        fixture.detectChanges();

        const buttons = fixture.nativeElement.querySelectorAll('.tutorial-card .post-votes button');
        expect(buttons[0].textContent.trim()).toBe('0');
        expect(buttons[0].getAttribute('aria-label')).toBe('Curtidas: 0');
        expect(buttons[1].textContent.trim()).toBe('0');
        expect(buttons[1].getAttribute('aria-label')).toBe('Não curtidas: 0');
        buttons[0].click();
        fixture.detectChanges();
        expect(buttons[0].textContent.trim()).toBe('1');
        expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
        expect(getComputedStyle(buttons[0].querySelector('i')).color).toBe('rgb(88, 214, 141)');
        buttons[1].click();
        fixture.detectChanges();
        expect(buttons[0].textContent.trim()).toBe('0');
        expect(buttons[1].textContent.trim()).toBe('1');
        expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
        expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
        expect(getComputedStyle(buttons[1].querySelector('i')).color).toBe('var(--necro-danger)');
        buttons[0].click();
        fixture.detectChanges();
        expect(buttons[0].textContent.trim()).toBe('1');
        expect(buttons[1].textContent.trim()).toBe('0');
        expect(service.vote.mock.calls).toEqual([['guia', 1], ['guia', -1], ['guia', 1]]);
    });

    it('waits for the vote response and reports failures without changing counts', () => {
        const request = new Subject<never>();
        service.getTutorials.mockReturnValue(of([tutorial]));
        service.vote.mockReturnValueOnce(request).mockReturnValueOnce(throwError(() =>
            new HttpErrorResponse({ status: 500 })));
        component.onSearchChange('');
        fixture.detectChanges();
        const buttons = fixture.nativeElement.querySelectorAll('.tutorial-card .post-votes button');
        buttons[0].click();
        fixture.detectChanges();
        expect(buttons[0].disabled).toBe(true);
        expect(buttons[1].disabled).toBe(true);
        expect(buttons[0].textContent.trim()).toBe('12');
        request.error(new HttpErrorResponse({ status: 500 }));
        fixture.detectChanges();
        expect(buttons[0].disabled).toBe(false);
        expect(buttons[0].textContent.trim()).toBe('12');
        expect(toast.error).toHaveBeenCalled();
        buttons[1].click();
        expect(service.vote).toHaveBeenCalledTimes(2);
    });

    it('uses the update date when the API does not provide a creation date', () => {
        service.getTutorials.mockReturnValue(of([{ ...tutorial, createdAt: undefined }]));
        component.onSearchChange('');
        fixture.detectChanges();
        const date = fixture.nativeElement.querySelector('.tutorial-card time');
        expect(date.getAttribute('datetime')).toBe(tutorial.updatedAt);
        expect(date.textContent).toContain('Atualizado em');
    });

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
