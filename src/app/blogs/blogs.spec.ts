import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { vi } from 'vitest';
import { ConfirmationService } from 'primeng/api';

import { BlogComment, BlogDocument } from '../models/blog.models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { BlogService } from '../services/blog.service';
import { BlogsComponent } from './blogs';

describe('BlogsComponent editor', () => {
    let fixture: ComponentFixture<BlogsComponent>;
    let component: BlogsComponent;
    const blog: BlogDocument = {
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
        getBlogs: ReturnType<typeof vi.fn>;
        getBlog: ReturnType<typeof vi.fn>;
        getComments: ReturnType<typeof vi.fn>;
        createComment: ReturnType<typeof vi.fn>;
        updateComment: ReturnType<typeof vi.fn>;
        deleteComment: ReturnType<typeof vi.fn>;
        voteComment: ReturnType<typeof vi.fn>;
        getImage: ReturnType<typeof vi.fn>;
        getImages: ReturnType<typeof vi.fn>;
        getCoverImage: ReturnType<typeof vi.fn>;
        publishBlog: ReturnType<typeof vi.fn>;
        updateBlog: ReturnType<typeof vi.fn>;
        deleteBlog: ReturnType<typeof vi.fn>;
        vote: ReturnType<typeof vi.fn>;
    };
    let confirmation: { confirm: ReturnType<typeof vi.fn>; requireConfirmation$: typeof NEVER };
    let toast: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        service = {
            getBlogs: vi.fn().mockReturnValue(of([])),
            getBlog: vi.fn().mockReturnValue(of(blog)),
            getComments: vi.fn().mockReturnValue(of([])),
            createComment: vi.fn(),
            updateComment: vi.fn(),
            deleteComment: vi.fn(),
            voteComment: vi.fn(),
            getImage: vi.fn(),
            getImages: vi.fn().mockReturnValue(of([])),
            getCoverImage: vi.fn(),
            publishBlog: vi.fn().mockReturnValue(NEVER),
            updateBlog: vi.fn().mockReturnValue(NEVER),
            deleteBlog: vi.fn(),
            vote: vi.fn()
        };
        confirmation = { confirm: vi.fn(), requireConfirmation$: NEVER };
        toast = { error: vi.fn(), success: vi.fn() };
        await TestBed.configureTestingModule({
            imports: [BlogsComponent],
            providers: [
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
                { provide: Router, useValue: { navigate: vi.fn() } },
                { provide: BlogService, useValue: service },
                { provide: ConfirmationService, useValue: confirmation },
                { provide: ToastService, useValue: toast },
                { provide: AuthService, useValue: { isAdmin: () => false, account: () => null } }
            ]
        }).overrideComponent(BlogsComponent, {
            set: { providers: [{ provide: ConfirmationService, useValue: confirmation }] }
        }).compileComponents();
        fixture = TestBed.createComponent(BlogsComponent);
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
        expect(component.canManage(blog)).toBe(true);
        expect(component.canManage({ ...blog, ownerId: 2 })).toBe(false);
    });

    it('orders posts by creation date and shows their vote counts', () => {
        service.getBlogs.mockReturnValue(of([
            { ...blog, slug: 'antigo', title: 'Antigo', createdAt: '2025-01-01', updatedAt: '2026-07-01' },
            { ...blog, slug: 'recente', title: 'Recente', createdAt: '2026-06-01', upvotes: 0, downvotes: 2 }
        ]));
        component.onSearchChange('');
        fixture.detectChanges();

        const cards = fixture.nativeElement.querySelectorAll('.blog-card');
        expect(cards[0].textContent).toContain('Recente');
        expect(cards[1].textContent).toContain('Antigo');
        expect(cards[0].querySelector('time').getAttribute('datetime')).toBe('2026-06-01');
        expect(cards[0].querySelector('.post-votes button:first-child').textContent.trim()).toBe('0');
        expect(cards[0].querySelector('.post-votes button:nth-of-type(2)').textContent.trim()).toBe('2');
        expect(cards[0].querySelector('.comment-count').textContent.trim()).toBe('0');
        expect(cards[0].querySelector('.post-votes button').disabled).toBe(false);
        expect(cards[0].querySelector('.post-votes button:nth-of-type(2)').disabled).toBe(false);
        cards[0].querySelector('.blog-card__open').click();
        expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/blogs', 'wow', 'recente']);
    });

    it('shows the author and category before the content and the localized date beside the votes', () => {
        service.getBlogs.mockReturnValue(of([{
            ...blog, createdAt: '2026-12-13', contentPreview: 'Conteúdo'
        }]));
        service.vote.mockReturnValue(of({ upvotes: 13, downvotes: 3, upvoted: true, downvoted: false }));
        component.onSearchChange('');
        fixture.detectChanges();

        const card = fixture.nativeElement.querySelector('.blog-card');
        const author = card.querySelector('.blog-card__author');
        const category = card.querySelector('.category-label');
        const footer = card.querySelector('.blog-card__footer');
        expect(author.textContent.trim()).toBe('por Autor');
        expect(author.nextElementSibling).toBe(category);
        expect(category.textContent.trim()).toBe('World of Warcraft');
        expect(category.querySelector('img').getAttribute('src')).toContain('/images/wotlk.png');
        expect(getComputedStyle(category).color).toBe('rgb(251, 191, 36)');
        expect(footer.querySelector('time').textContent.replace(/\s+/g, ' ').trim())
            .toBe('Publicado em 13 de Dezembro de 2026');
        expect(footer.querySelectorAll('.post-votes button').length).toBe(2);
        expect(footer.querySelector('.comment-count')).not.toBeNull();
        expect(card.querySelector('.blog-card__open .post-votes')).toBeNull();
        footer.querySelector('.post-votes button').click();
        expect(service.vote).toHaveBeenCalledWith(blog.slug, 1);
        expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
    });

    it('uses the post category icon and sidebar color, with a fallback for unknown categories', () => {
        service.getBlogs.mockReturnValue(of([
            { ...blog, slug: 'social', category: 'blog' },
            { ...blog, slug: 'arcade', category: 'arcade' },
            { ...blog, slug: 'other', category: 'other' }
        ]));
        component.onSearchChange('');
        fixture.detectChanges();

        const categories = fixture.nativeElement.querySelectorAll('.blog-card .category-label');
        expect(categories[0].querySelector('.pi-book')).not.toBeNull();
        expect(getComputedStyle(categories[0]).color).toBe('rgb(192, 132, 252)');
        expect(categories[1].querySelector('img').getAttribute('src')).toContain('/images/n64.png');
        expect(getComputedStyle(categories[1]).color).toBe('rgb(34, 211, 238)');
        expect(categories[2].textContent.trim()).toBe('other');
    });

    it('shows creation date and vote counts below the article', () => {
        service.vote.mockReturnValue(of({ upvotes: 13, downvotes: 3, upvoted: true, downvoted: false }));
        component.isArticle.set(true);
        component.blog.set({ ...blog });
        component.loading.set(false);
        fixture.detectChanges();

        const article = fixture.nativeElement.querySelector('.blog-article');
        expect(article.querySelector('.article-votes')).not.toBeNull();
        expect(article.querySelector('.article-votes .comment-count').textContent.trim()).toBe('0');
        expect(article.querySelector('time').getAttribute('datetime')).toBe(blog.createdAt);
        expect(article.querySelector('time').textContent.replace(/\s+/g, ' ').trim())
            .toBe('Publicado em 1 de Dezembro de 2025');
        expect(article.querySelector('.article-votes button:first-child').textContent.trim()).toBe('12');
        expect(article.querySelector('.article-votes button:nth-of-type(2)').textContent.trim()).toBe('3');
        const upvoteButton = article.querySelector('.article-votes button:first-child');
        expect(upvoteButton.disabled).toBe(false);
        upvoteButton.click();
        fixture.detectChanges();
        expect(service.vote).toHaveBeenCalledWith(blog.slug, 1);
        expect(upvoteButton.textContent.trim()).toBe('13');
    });

    it('handles a downvote when clicking the article button', () => {
        service.vote.mockReturnValue(of({ upvotes: 12, downvotes: 4, upvoted: false, downvoted: true }));
        component.isArticle.set(true);
        component.blog.set({ ...blog });
        component.loading.set(false);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('.article-votes button:nth-of-type(2)');
        expect(button.disabled).toBe(false);
        button.click();
        fixture.detectChanges();
        expect(service.vote).toHaveBeenCalledWith(blog.slug, -1);
        expect(button.textContent.trim()).toBe('4');
    });

    it('creates a Markdown comment, updates its count and limits editing to its owner or an admin', async () => {
        const comment: BlogComment = {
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
        component.blog.set({ ...blog });
        component.commentMarkdown = comment.markdown;
        component.saveComment();
        expect(service.createComment).toHaveBeenCalledWith(
            blog.slug, expect.any(FormData)
        );
        const payload = service.createComment.mock.calls[0][1] as FormData;
        expect(await readFile(payload.get('markdownFile') as File)).toBe(comment.markdown);
        expect(component.comments()).toEqual([comment]);
        expect(component.blog()?.comments).toBe(1);
        expect(component.canManageComment(comment)).toBe(true);
        expect(component.canManageComment({ ...comment, ownerId: 2 })).toBe(false);
        fixture.detectChanges();
        await vi.waitFor(() => expect(fixture.nativeElement.querySelector('.article-comment')).not.toBeNull());
        expect(fixture.nativeElement.querySelector('.article-comment__meta').textContent).toContain(comment.ownerName);
        expect(fixture.nativeElement.querySelector('.article-comment .comment-edit')).not.toBeNull();
    });

    it('preserves a removed comment as a placeholder and excludes it from the count', () => {
        const comment: BlogComment = {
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
        component.blog.set({ ...blog, comments: 1 });
        component.comments.set([comment]);

        component.deleteComment(comment);

        expect(confirmation.confirm).toHaveBeenCalledWith(expect.objectContaining({
            header: 'Excluir comentário',
            message: 'Excluir o comentário de Autor do comentário? Esta ação não pode ser desfeita.',
            acceptLabel: 'Excluir',
            rejectLabel: 'Cancelar'
        }));
        confirmation.confirm.mock.calls[0][0].accept();
        expect(service.deleteComment).toHaveBeenCalledWith(blog.slug, comment.id);
        expect(component.comments()).toEqual([{ ...comment, markdown: '', isDeleted: true }]);
        expect(component.blog()?.comments).toBe(0);
        expect(toast.success).toHaveBeenCalledWith('Comentário excluído', 'O comentário foi removido.');
    });

    it('renders nested replies under their parent and sends the selected parent when replying', async () => {
        const base: BlogComment = {
            id: 8, ownerId: 1, ownerName: 'Autor', createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z', markdown: 'Raiz',
            parentId: null, isDeleted: false, upvotes: 0, downvotes: 0, upvoted: false, downvoted: false
        };
        const reply = { ...base, id: 9, parentId: 8, markdown: 'Resposta' };
        const nested = { ...base, id: 10, parentId: 9, markdown: 'Resposta aninhada' };
        component.isArticle.set(true);
        component.loading.set(false);
        component.blog.set({ ...blog });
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
        expect(component.blog()?.comments).toBe(3);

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
        expect(component.blog()?.comments).toBe(2);
    });

    it('uses the server vote summary and preserves it when editing a reply', () => {
        const comment: BlogComment = {
            id: 9, ownerId: 1, ownerName: 'Autor', createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z', markdown: 'Resposta', parentId: 8,
            isDeleted: false, upvotes: 1, downvotes: 0, upvoted: true, downvoted: false
        };
        const vote = { upvotes: 0, downvotes: 1, upvoted: false, downvoted: true };
        component.blog.set({ ...blog });
        component.comments.set([comment]);
        service.voteComment.mockReturnValue(of(vote));
        component.voteComment(comment, -1);
        expect(service.voteComment).toHaveBeenCalledWith(blog.slug, 9, -1);
        expect(component.comments()[0]).toEqual({ ...comment, ...vote });
        service.updateComment.mockReturnValue(of({ ...comment, ...vote, markdown: 'Editado' }));
        component.editComment(component.comments()[0]);
        component.commentMarkdown = 'Editado';
        component.saveComment();
        expect(component.comments()[0]).toEqual({ ...comment, ...vote, markdown: 'Editado' });
    });

    it('does not change comment votes when the request fails', () => {
        const comment: BlogComment = {
            id: 8, ownerId: 1, ownerName: 'Autor', createdAt: '2026-03-01T10:00:00Z',
            updatedAt: '2026-03-01T10:00:00Z', markdown: 'Comentário', parentId: null,
            isDeleted: false, upvotes: 1, downvotes: 0, upvoted: true, downvoted: false
        };
        const request = new Subject<never>();
        service.voteComment.mockReturnValue(request);
        component.blog.set({ ...blog });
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
        service.deleteBlog.mockReturnValue(of(undefined));
        component.deleteBlog(blog);

        expect(confirmation.confirm).toHaveBeenCalledWith(expect.objectContaining({
            header: 'Excluir post',
            message: 'Excluir o post "Guia"? Esta ação não pode ser desfeita.'
        }));
        confirmation.confirm.mock.calls[0][0].accept();
        expect(service.deleteBlog).toHaveBeenCalledWith(blog.slug);
        expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/blogs', 'wow']);
    });

    it('replaces an upvote with a downvote using the server counts', () => {
        service.getBlogs.mockReturnValue(of([{ ...blog, upvotes: 0, downvotes: 0 }]));
        service.vote
            .mockReturnValueOnce(of({ upvotes: 1, downvotes: 0, upvoted: true, downvoted: false }))
            .mockReturnValueOnce(of({ upvotes: 0, downvotes: 1, upvoted: false, downvoted: true }))
            .mockReturnValueOnce(of({ upvotes: 1, downvotes: 0, upvoted: true, downvoted: false }));
        component.onSearchChange('');
        fixture.detectChanges();

        const buttons = fixture.nativeElement.querySelectorAll('.blog-card .post-votes button');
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
        service.getBlogs.mockReturnValue(of([blog]));
        service.vote.mockReturnValueOnce(request).mockReturnValueOnce(throwError(() =>
            new HttpErrorResponse({ status: 500 })));
        component.onSearchChange('');
        fixture.detectChanges();
        const buttons = fixture.nativeElement.querySelectorAll('.blog-card .post-votes button');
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
        service.getBlogs.mockReturnValue(of([{ ...blog, createdAt: undefined }]));
        component.onSearchChange('');
        fixture.detectChanges();
        const date = fixture.nativeElement.querySelector('.blog-card time');
        expect(date.getAttribute('datetime')).toBe(blog.updatedAt);
        expect(date.textContent.replace(/\s+/g, ' ').trim()).toBe('Atualizado em 1 de Janeiro de 2026');
    });

    it('sends the entered Markdown as a file when creating and rejects empty content', async () => {
        component.openCreateDialog();
        component.title = 'Guia';
        component.summary = 'Resumo';
        component.markdown = '  ';
        component.publish();
        expect(service.publishBlog).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalled();

        component.markdown = '# Novo guia\n\nConteúdo';
        component.publish();
        const payload = service.publishBlog.mock.calls[0][0] as FormData;
        const file = payload.get('markdownFile') as File;
        expect(file.name).toBe('blog.md');
        expect(await readFile(file)).toBe('# Novo guia\n\nConteúdo');
    });

    it('loads the existing content and sends edits on update', async () => {
        component.openEditDialog({ ...blog, videoUrl: 'https://example.com/video.mp4' });
        expect(component.markdown).toBe(blog.markdown);
        component.markdown = '# Alterado';
        component.publish();
        expect(service.updateBlog.mock.calls[0][0]).toBe('guia');
        const payload = service.updateBlog.mock.calls[0][1] as FormData;
        expect(await readFile(payload.get('markdownFile') as File)).toBe('# Alterado');
        expect(payload.get('videoUrl')).toBe('https://example.com/video.mp4');
        component.closeCreateDialog();
        component.openCreateDialog();
        expect(component.markdown).toBe('');
    });

    it('closes unchanged create and edit forms without confirmation', () => {
        component.openCreateDialog();
        component.closeCreateDialog();
        expect(component.showCreateDialog).toBe(false);
        component.openEditDialog(blog);
        component.title = 'Alterado';
        component.title = blog.title;
        component.closeCreateDialog();
        expect(component.showCreateDialog).toBe(false);
        expect(confirmation.confirm).not.toHaveBeenCalled();
    });

    it('confirms closing a changed editor and keeps it open when rejected', async () => {
        component.openCreateDialog();
        fixture.detectChanges();
        await fixture.whenStable();
        const title: HTMLInputElement = fixture.nativeElement.querySelector('.blog-dialog input[name="title"]');
        title.value = 'Rascunho';
        title.dispatchEvent(new Event('input'));
        fixture.detectChanges();

        fixture.nativeElement.querySelector('.blog-dialog .p-dialog-close-button').click();
        fixture.detectChanges();
        expect(component.showCreateDialog).toBe(true);
        expect(fixture.nativeElement.querySelector('.blog-dialog input[name="title"]').value).toBe('Rascunho');
        expect(confirmation.confirm).toHaveBeenCalledTimes(1);
        component.closeCreateDialog();
        expect(confirmation.confirm).toHaveBeenCalledTimes(1);
        const request = confirmation.confirm.mock.calls[0][0];
        expect(request.key).toBe('blog-discard');
        request.reject();
        expect(component.title).toBe('Rascunho');
        expect(component.showCreateDialog).toBe(true);

        component.closeCreateDialog();
        confirmation.confirm.mock.calls[1][0].accept();
        expect(component.showCreateDialog).toBe(false);
        expect(component.title).toBe('');
    });

    it('requests confirmation when the editor mask or Escape closes a changed form', async () => {
        component.openCreateDialog();
        component.markdown = 'Rascunho';
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const mask: HTMLElement = fixture.nativeElement.querySelector('.blog-dialog').closest('.p-dialog-mask');
        mask.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        expect(confirmation.confirm).toHaveBeenCalledTimes(1);
        confirmation.confirm.mock.calls[0][0].reject();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(confirmation.confirm).toHaveBeenCalledTimes(2);
        expect(component.showCreateDialog).toBe(true);
        expect(component.markdown).toBe('Rascunho');
        confirmation.confirm.mock.calls[1][0].reject();
    });

    it('detects changed edit fields and pending image changes', () => {
        component.openEditDialog({ ...blog, hasCoverImage: true });
        component.summary = 'Resumo alterado';
        component.closeCreateDialog();
        expect(confirmation.confirm).toHaveBeenCalledTimes(1);
        confirmation.confirm.mock.calls[0][0].reject();
        component.summary = blog.summary;

        component.removeCover();
        component.closeCreateDialog();
        expect(confirmation.confirm).toHaveBeenCalledTimes(2);
        confirmation.confirm.mock.calls[1][0].reject();
        component.removeExistingCover.set(false);

        component.imageFiles = [new File(['image'], 'imagem.png', { type: 'image/png' })];
        component.closeCreateDialog();
        expect(confirmation.confirm).toHaveBeenCalledTimes(3);
        confirmation.confirm.mock.calls[2][0].accept();
        expect(component.imageFiles).toEqual([]);
        expect(component.showCreateDialog).toBe(false);
    });

    it('detects a selected cover and closes without confirmation if it is removed again', () => {
        component.openCreateDialog();
        component.coverFile = new File(['cover'], 'capa.png', { type: 'image/png' });
        component.closeCreateDialog();
        expect(confirmation.confirm).toHaveBeenCalledTimes(1);
        confirmation.confirm.mock.calls[0][0].reject();
        component.removeCover();
        component.closeCreateDialog();
        expect(component.showCreateDialog).toBe(false);
        expect(confirmation.confirm).toHaveBeenCalledTimes(1);
    });

    it('does not confirm or discard while publishing', () => {
        component.openCreateDialog();
        component.title = 'Rascunho';
        component.isPublishing.set(true);
        component.closeCreateDialog();
        expect(component.showCreateDialog).toBe(true);
        expect(component.title).toBe('Rascunho');
        expect(confirmation.confirm).not.toHaveBeenCalled();
    });

    it('shows category icons in navigation, selected value and selector options', async () => {
        const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
        });
        try {
        component.openCreateDialog();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const navWow = fixture.nativeElement.querySelector('.category-nav button[data-category="gold"] img');
        expect(navWow.getAttribute('src')).toContain('/images/wotlk.png');
        const select = fixture.nativeElement.querySelector('p-select');
        expect(select.querySelector('.p-select-label img').getAttribute('src')).toContain('/images/wotlk.png');
        select.click();
        fixture.detectChanges();
        await vi.waitFor(() => {
            const options = document.querySelectorAll('[role="option"]');
            expect(options.length).toBe(6);
            expect(options[0].querySelector('.pi-book')).not.toBeNull();
            expect(options[1].querySelector('img')?.getAttribute('src')).toContain('/images/wotlk.png');
        });
        (document.querySelector('[role="option"]') as HTMLElement).click();
        fixture.detectChanges();
        expect(component.category).toBe('blog');
        expect(select.querySelector('.p-select-label .pi-book')).not.toBeNull();
        } finally {
            fixture.destroy();
            if (originalMatchMedia) Object.defineProperty(window, 'matchMedia', originalMatchMedia);
            else Reflect.deleteProperty(window, 'matchMedia');
        }
    });

    it('inserts uploaded editor images at the cursor with safely encoded filenames', async () => {
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:image') });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
        try {
            component.openCreateDialog();
            component.markdown = 'Antes depois';
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
            const editor: HTMLTextAreaElement = fixture.nativeElement.querySelector('#blog-markdown');
            editor.setSelectionRange(6, 6);
            const toolbar: HTMLElement = fixture.nativeElement.querySelector('.markdown-toolbar');
            const input = toolbar.querySelector('input[type="file"]') as HTMLInputElement;
            const openPicker = vi.spyOn(input, 'click').mockImplementation(() => {});
            toolbar.querySelector<HTMLButtonElement>('[aria-label="Inserir imagem"]')!.click();
            expect(openPicker).toHaveBeenCalledOnce();
            const image = new File(['image'], 'capa (1).png', { type: 'image/png' });
            Object.defineProperty(input, 'files', { value: [image] });
            input.dispatchEvent(new Event('change'));
            expect(component.markdown).toBe('Antes ![imagem](images/capa%20%281%29.png)depois');
            expect(component.imageFiles).toEqual([image]);
            expect(Array.from(toolbar.querySelectorAll('button')).every(button =>
                button.title && button.getAttribute('aria-label'))).toBe(true);
            component.resetForm();
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });

    it('adds images across selections, replaces duplicate names and sends only remaining images', () => {
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        const create = vi.fn().mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second').mockReturnValueOnce('blob:replacement');
        const revoke = vi.fn();
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
        try {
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
        expect(component.selectedImageUrls().get('first.png')).toBe('blob:replacement');
        expect(revoke).toHaveBeenCalledWith('blob:first');
        component.showCreateDialog = true;
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.blog-form__cover .selected-images img')?.getAttribute('src'))
            .toBe('blob:replacement');
        component.removeImage(replacement);
        expect(revoke).toHaveBeenCalledWith('blob:replacement');
        component.publish();
        const payload = service.publishBlog.mock.calls[0][0] as FormData;
        expect(payload.getAll('images')).toEqual([second]);
        component.resetForm();
        expect(revoke).toHaveBeenCalledWith('blob:second');
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });

    it('loads saved images with a remove button', async () => {
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        const create = vi.fn().mockReturnValue('blob:saved');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
        try {
            service.getImages.mockReturnValue(of(['saved.png']));
            service.getImage.mockReturnValue(of(new Blob(['saved image'], { type: 'image/png' })));
            component.openEditDialog({ ...blog, markdown: 'Texto\n\n![Salvo](images/saved.png)' });
            await vi.waitFor(() => expect(component.contentImageNames()).toEqual(['saved.png']));
            expect(service.getImage).toHaveBeenCalledWith('guia', 'saved.png');
            await vi.waitFor(() => expect(component.selectedImageUrls().get('saved.png')).toBe('blob:saved'));
            fixture.detectChanges();
            const list: HTMLElement = fixture.nativeElement.querySelector('.selected-images');
            expect(list.querySelector('img')?.getAttribute('src')).toBe('blob:saved');
            expect(list.querySelector('[aria-label="Remover imagem saved.png"]')).not.toBeNull();
            expect(list.querySelectorAll('button')).toHaveLength(1);
            expect(getComputedStyle(list).overflowY).toBe('auto');
            expect(getComputedStyle(list).maxHeight).toBe('10rem');
            component.resetForm();
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });

    it('accepts more than twelve selected images', () => {
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:image') });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
        try {
            component.openCreateDialog();
            const images = Array.from({ length: 13 }, (_, index) =>
                new File(['image'], `image${index}.png`, { type: 'image/png' }));
            const input = document.createElement('input');
            input.type = 'file';
            Object.defineProperty(input, 'files', { configurable: true, value: images });
            input.addEventListener('change', event => component.onImagesSelected(event));
            input.dispatchEvent(new Event('change'));

            expect(component.imageFiles).toEqual(images);
            expect(component.contentImageNames()).toHaveLength(13);
            component.resetForm();
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });

    it('stages deletion of saved images and removes their Markdown reference', async () => {
        service.getImages.mockReturnValue(of(['saved.png']));
        service.getImage.mockReturnValue(of(new Blob(['saved image'], { type: 'image/png' })));
        component.openEditDialog({ ...blog, markdown: 'Texto\n\n![Salvo](images/saved.png)' });
        await vi.waitFor(() => expect(component.contentImageNames()).toEqual(['saved.png']));

        component.removeImage('saved.png');
        expect(component.contentImageNames()).toEqual([]);
        expect(component.markdown).toBe('Texto\n\n');
        component.publish();

        const payload = service.updateBlog.mock.calls[0][1] as FormData;
        expect(payload.getAll('removeImages')).toEqual(['saved.png']);
        expect(payload.getAll('images')).toEqual([]);
    });

    it('sends a selected cover separately and revokes its preview when removed', () => {
        const create = vi.fn().mockReturnValue('blob:cover');
        const revoke = vi.fn();
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
        try {
            component.openCreateDialog();
            component.title = 'Guia';
            component.summary = 'Resumo';
            component.markdown = 'Conteúdo';
            const cover = new File(['cover'], 'capa.webp', { type: 'image/webp' });
            const input = document.createElement('input');
            Object.defineProperty(input, 'files', { value: [cover] });
            input.addEventListener('change', event => component.onCoverSelected(event));
            input.dispatchEvent(new Event('change'));
            expect(component.coverPreview()).toBe('blob:cover');
            component.publish();
            const payload = service.publishBlog.mock.calls[0][0] as FormData;
            expect(payload.get('coverImage')).toEqual(cover);
            expect(payload.has('removeCoverImage')).toBe(false);
            component.removeCover();
            expect(revoke).toHaveBeenCalledWith('blob:cover');
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });

    it('sends cover removal on edit and shows the content excerpt without a cover', () => {
        component.openEditDialog({ ...blog, hasCoverImage: true });
        component.removeCover();
        component.publish();
        const payload = service.updateBlog.mock.calls[0][1] as FormData;
        expect(payload.get('removeCoverImage')).toBe('true');
        expect(payload.has('coverImage')).toBe(false);

        service.getBlogs.mockReturnValue(of([{ ...blog, contentPreview: '## Título\n\n**Trecho** do conteúdo' }]));
        component.onSearchChange('');
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.blog-card__excerpt').textContent).toContain('Trecho do conteúdo');
        expect(fixture.nativeElement.querySelector('.blog-card__open').textContent).not.toContain('Ler post');
    });

    it('shows the cover before the post content and keeps the excerpt', () => {
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        const revoke = vi.fn();
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:card') });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
        try {
            service.getBlogs.mockReturnValue(of([{
                ...blog, hasCoverImage: true, contentPreview: '## Título\n\n**Trecho** do conteúdo'
            }]));
            service.getCoverImage.mockReturnValue(of(new Blob(['cover'])));
            component.onSearchChange('');
            fixture.detectChanges();
            expect(service.getCoverImage).toHaveBeenCalledWith(blog.slug);
            const card = fixture.nativeElement.querySelector('.blog-card__open');
            expect(card.firstElementChild.classList.contains('blog-card__cover')).toBe(true);
            expect(card.querySelector('.blog-card__cover').getAttribute('src')).toBe('blob:card');
            expect(card.querySelector('.blog-card__excerpt').textContent).toContain('Trecho do conteúdo');
            expect(card.textContent).not.toContain('Ler post');
            card.click();
            expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/blogs', 'wow', 'guia']);
            component.ngOnDestroy();
            expect(revoke).toHaveBeenCalledWith('blob:card');
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });

    it('refreshes the current article after saving without changing its URL', () => {
        const updated = { ...blog, markdown: '# Atualizado' };
        service.updateBlog.mockReturnValue(of(updated));
        service.getBlog.mockReturnValue(of(updated));
        component.isArticle.set(true);
        component.blog.set(blog);
        component.openEditDialog(blog);
        component.markdown = updated.markdown;
        component.publish();
        expect(service.getBlog).toHaveBeenCalledWith(blog.slug);
        expect(component.blog()?.markdown).toBe(updated.markdown);
        expect(confirmation.confirm).not.toHaveBeenCalled();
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

    it('opens a separate article preview and returns to the intact editor without publishing', async () => {
        vi.spyOn(TestBed.inject(AuthService), 'account').mockReturnValue({
            id: 1, userName: 'Autor', role: 'User'
        });
        component.openCreateDialog();
        component.title = 'Título do rascunho';
        component.summary = 'Resumo do rascunho';
        component.category = 'wow';
        component.markdown = '**Conteúdo**';
        fixture.detectChanges();

        component.togglePreview();
        await vi.waitFor(() => expect(component.previewMarkdown()).toContain('<strong>'));
        fixture.detectChanges();

        const preview = fixture.nativeElement.querySelector('.blog-preview-dialog .blog-article');
        expect(preview.querySelector('.category-label').textContent).toContain('World of Warcraft');
        expect(preview.querySelector('.article-meta').textContent).toContain('Autor');
        expect(preview.querySelector('time')).toBeNull();
        expect(preview.querySelector('.article-title').textContent).toBe('Título do rascunho');
        expect(preview.querySelector('.article-summary').textContent).toBe('Resumo do rascunho');
        expect(preview.querySelector('.article-prose strong').textContent).toBe('Conteúdo');
        expect(fixture.nativeElement.querySelector('.blog-dialog textarea[name="markdown"]').hidden).toBe(false);
        expect(service.publishBlog).not.toHaveBeenCalled();

        fixture.nativeElement.querySelector('.blog-preview-dialog .p-dialog-close-button').click();
        fixture.detectChanges();
        expect(component.showCreateDialog).toBe(true);
        expect(component.showingPreview()).toBe(false);
        expect(component.title).toBe('Título do rascunho');
        expect(component.markdown).toBe('**Conteúdo**');
    });

    it('previews an edited post with its original author, date and video', async () => {
        component.openEditDialog({ ...blog, videoUrl: 'https://example.com/video.mp4' });
        component.title = 'Título atualizado';
        component.togglePreview();
        await vi.waitFor(() => expect(component.previewMarkdown()).toContain('<h1>'));
        fixture.detectChanges();

        const preview = fixture.nativeElement.querySelector('.blog-preview-dialog .blog-article');
        expect(preview.querySelector('.article-title').textContent).toBe('Título atualizado');
        expect(preview.querySelector('.article-meta').textContent).toContain('Autor');
        expect(preview.querySelector('time').getAttribute('datetime')).toBe(blog.createdAt);
        expect(preview.querySelector('video').getAttribute('src')).toBe('https://example.com/video.mp4');
        expect(service.updateBlog).not.toHaveBeenCalled();
    });

    it('removes selected image references and discards a late preview after closing', async () => {
        const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
        const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
        const create = vi.fn().mockReturnValue('blob:preview');
        const revoke = vi.fn();
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
        try {
            component.openEditDialog(blog);
            const selected = new File(['image'], 'nova.png', { type: 'image/png' });
            component.imageFiles = [selected];
            component.markdown = '![Nova](images/nova.png)';
            component.togglePreview();
            await vi.waitFor(() => expect(component.previewMarkdown()).toContain('blob:preview'));
            expect(create).toHaveBeenCalledWith(selected);
            expect(service.getImage).not.toHaveBeenCalled();
            service.getImage.mockReturnValue(of(new Blob(['saved image'])));
            component.removeImage(selected);
            expect(component.markdown).toBe('');
            expect(service.getImage).not.toHaveBeenCalled();
            await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:preview'));
            component.togglePreview();
            expect(revoke).toHaveBeenCalledWith('blob:preview');

            const image = new Subject<Blob>();
            service.getImage.mockReturnValue(image);
            component.markdown = '![Salva](images/salva.png)';
            component.togglePreview();
            await vi.waitFor(() => expect(service.getImage).toHaveBeenCalledWith('guia', 'salva.png'));
            component.closeCreateDialog();
            confirmation.confirm.mock.calls[0][0].accept();
            image.next(new Blob(['saved']));
            image.complete();
            await vi.waitFor(() => expect(revoke).toHaveBeenCalledTimes(2));
            expect(component.previewMarkdown()).toBe('');
        } finally {
            if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
            else Reflect.deleteProperty(URL, 'createObjectURL');
            if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
            else Reflect.deleteProperty(URL, 'revokeObjectURL');
        }
    });
});
