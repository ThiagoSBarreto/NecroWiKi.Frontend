import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, OnDestroy, SecurityContext, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { Marked } from 'marked';
import { finalize, firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { ConfirmationService } from 'primeng/api';
import { TutorialComment, TutorialDocument, TutorialListItem } from '../models/tutorial.models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TutorialService } from '../services/tutorial.service';

interface TutorialCategory {
    value: string;
    label: string;
    color: string;
}

interface TutorialCommentView extends TutorialComment {
    renderedMarkdown: string;
    replies: TutorialCommentView[];
}

@Component({
    selector: 'app-tutorials',
    imports: [CommonModule, FormsModule, ButtonModule, ConfirmDialogModule, DialogModule],
    providers: [ConfirmationService],
    templateUrl: './tutorials.html',
    styleUrl: './tutorials.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TutorialsComponent implements OnDestroy {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly tutorialService = inject(TutorialService);
    private readonly authService = inject(AuthService);
    private readonly toastService = inject(ToastService);
    private readonly sanitizer = inject(DomSanitizer);
    private readonly destroyRef = inject(DestroyRef);
    private readonly confirmationService = inject(ConfirmationService);

    readonly tutorials = signal<TutorialListItem[]>([]);
    readonly tutorial = signal<TutorialDocument | null>(null);
    readonly renderedMarkdown = signal('');
    readonly loading = signal(true);
    readonly errorMessage = signal('');
    readonly currentCategory = signal<string | null>(null);
    readonly isArticle = signal(false);
    readonly isPublishing = signal(false);
    readonly editingTutorial = signal<TutorialDocument | null>(null);
    readonly showingPreview = signal(false);
    readonly previewMarkdown = signal('');
    readonly votingPosts = signal<ReadonlySet<string>>(new Set());
    readonly comments = signal<TutorialComment[]>([]);
    readonly renderedComments = signal<TutorialCommentView[]>([]);
    readonly editingCommentId = signal<number | null>(null);
    readonly replyingTo = signal<TutorialComment | null>(null);
    readonly votingCommentIds = signal<ReadonlySet<number>>(new Set());
    readonly commentEditor = viewChild<ElementRef<HTMLTextAreaElement>>('commentEditor');
    readonly isSavingComment = signal(false);
    readonly deletingCommentIds = signal<ReadonlySet<number>>(new Set());

    readonly categories: TutorialCategory[] = [
        { value: 'blog', label: 'Blog', color: 'lime' },
        { value: 'wow', label: 'World of Warcraft', color: 'gold' },
        { value: 'ragnarok', label: 'Ragnarok', color: 'cyan' },
        { value: 'warcraft3', label: 'Warcraft III', color: 'red' },
        { value: 'diablo2', label: 'Diablo II', color: 'crimson' },
        { value: 'arcade', label: 'Arcade', color: 'green' }
    ];

    showCreateDialog = false;
    title = '';
    category = 'wow';
    summary = '';
    videoUrl = '';
    markdown = '';
    commentMarkdown = '';
    imageFiles: File[] = [];
    searchTerm = '';
    private markdownImageUrls: string[] = [];
    private previewImageUrls: string[] = [];
    private previewGeneration = 0;
    private commentLoadGeneration = 0;
    private commentRenderGeneration = 0;

    constructor() {
        this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
            this.clearMarkdownImageUrls();
            const category = params.get('category');
            const slug = params.get('slug');
            this.currentCategory.set(category);
            this.isArticle.set(slug !== null);
            this.errorMessage.set('');
            this.loading.set(true);
            this.comments.set([]);
            this.renderedComments.set([]);
            this.editingCommentId.set(null);
            this.replyingTo.set(null);
            this.commentMarkdown = '';
            this.commentLoadGeneration++;
            this.commentRenderGeneration++;

            if (slug) {
                this.loadTutorial(slug);
            } else {
                this.tutorial.set(null);
                this.renderedMarkdown.set('');
                this.loadTutorials(category);
            }
        });
    }

    ngOnDestroy(): void {
        this.clearMarkdownImageUrls();
        this.clearPreview();
    }

    selectCategory(category: string | null): void {
        void this.router.navigate(category ? ['/tutorials', category] : ['/tutorials']);
    }

    openTutorial(tutorial: TutorialListItem): void {
        void this.router.navigate(['/tutorials', tutorial.category, tutorial.slug]);
    }

    canManage(tutorial: TutorialListItem): boolean {
        return this.authService.isAdmin() || this.authService.account()?.id === tutorial.ownerId;
    }

    canManageComment(comment: TutorialComment): boolean {
        return !comment.isDeleted && (this.authService.isAdmin() || this.authService.account()?.id === comment.ownerId);
    }

    isEditingCommentDeleting(): boolean {
        const commentId = this.editingCommentId();
        return commentId !== null && this.deletingCommentIds().has(commentId);
    }

    editComment(comment: TutorialComment): void {
        if (this.deletingCommentIds().has(comment.id)) {
            return;
        }
        this.editingCommentId.set(comment.id);
        this.replyingTo.set(null);
        this.commentMarkdown = comment.markdown;
        this.commentEditor()?.nativeElement.focus();
    }

    replyToComment(comment: TutorialComment): void {
        if (this.isSavingComment()) return;
        this.editingCommentId.set(null);
        this.replyingTo.set(comment);
        this.commentMarkdown = '';
        this.commentEditor()?.nativeElement.focus();
    }

    deleteComment(comment: TutorialComment): void {
        if (!this.canManageComment(comment) || this.isSavingComment() ||
            this.deletingCommentIds().has(comment.id)) {
            return;
        }

        const slug = this.tutorial()?.slug;
        if (!slug) {
            return;
        }

        this.confirmationService.confirm({
            key: 'tutorial-delete',
            header: 'Excluir comentário',
            message: `Excluir o comentário de ${comment.ownerName}? Esta ação não pode ser desfeita.`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Excluir',
            rejectLabel: 'Cancelar',
            acceptButtonProps: { severity: 'danger' },
            rejectButtonProps: { severity: 'secondary', outlined: true },
            accept: () => this.performCommentDeletion(slug, comment)
        });
    }

    private performCommentDeletion(slug: string, comment: TutorialComment): void {
        this.deletingCommentIds.update(ids => new Set(ids).add(comment.id));
        this.tutorialService.deleteComment(slug, comment.id).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.deletingCommentIds.update(ids => {
                const next = new Set(ids);
                next.delete(comment.id);
                return next;
            }))
        ).subscribe({
            next: () => {
                if (this.tutorial()?.slug === slug) {
                    this.setComments(this.comments().map(item => item.id === comment.id
                        ? { ...item, isDeleted: true, markdown: '', upvotes: 0, downvotes: 0, upvoted: false, downvoted: false }
                        : item));
                }
                if (this.editingCommentId() === comment.id) {
                    this.cancelCommentEdit();
                }
                this.toastService.success('Comentário excluído', 'O comentário foi removido.');
            },
            error: (error: HttpErrorResponse) =>
                this.toastService.error('Não foi possível excluir o comentário', this.apiErrorMessage(error))
        });
    }

    cancelCommentEdit(): void {
        this.editingCommentId.set(null);
        this.replyingTo.set(null);
        this.commentMarkdown = '';
    }

    saveComment(): void {
        if (this.isSavingComment()) {
            return;
        }

        const article = this.tutorial();
        const markdown = this.commentMarkdown.trim();
        const commentId = this.editingCommentId();
        const parentId = this.replyingTo()?.id;
        if (commentId !== null && this.deletingCommentIds().has(commentId)) {
            return;
        }
        if (!article || !markdown) {
            this.toastService.error('Comentário obrigatório', 'Escreva o comentário em Markdown.');
            return;
        }

        const payload = new FormData();
        payload.append('markdownFile', new File([markdown], 'comment.md', { type: 'text/markdown' }));
        if (commentId === null && parentId !== undefined) {
            payload.append('parentId', String(parentId));
        }
        const request = commentId === null
            ? this.tutorialService.createComment(article.slug, payload)
            : this.tutorialService.updateComment(article.slug, commentId, payload);

        this.isSavingComment.set(true);
        request.pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.isSavingComment.set(false))
        ).subscribe({
            next: savedComment => {
                if (this.tutorial()?.slug !== article.slug) return;
                const nextComments = commentId === null
                    ? [...this.comments(), savedComment]
                    : this.comments().map(comment => comment.id === savedComment.id ? savedComment : comment);
                this.setComments(nextComments);
                this.cancelCommentEdit();
                this.toastService.success(
                    commentId === null ? 'Comentário publicado' : 'Comentário atualizado',
                    commentId === null ? 'Seu comentário foi publicado.' : 'Seu comentário foi atualizado.'
                );
            },
            error: (error: HttpErrorResponse) =>
                this.toastService.error('Não foi possível salvar o comentário', this.apiErrorMessage(error))
        });
    }

    voteComment(comment: TutorialComment, value: 1 | -1): void {
        const slug = this.tutorial()?.slug;
        if (!slug || comment.isDeleted || this.votingCommentIds().has(comment.id)) return;
        this.votingCommentIds.update(ids => new Set(ids).add(comment.id));
        this.tutorialService.voteComment(slug, comment.id, value).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.votingCommentIds.update(ids => {
                const next = new Set(ids);
                next.delete(comment.id);
                return next;
            }))
        ).subscribe({
            next: vote => {
                if (this.tutorial()?.slug === slug) {
                    this.setComments(this.comments().map(item =>
                        item.id === comment.id && !item.isDeleted ? { ...item, ...vote } : item));
                }
            },
            error: (error: HttpErrorResponse) =>
                this.toastService.error('Não foi possível registrar o voto', this.apiErrorMessage(error))
        });
    }

    openCreateDialog(): void {
        this.resetForm();
        this.showCreateDialog = true;
    }

    openEditDialog(tutorial: TutorialDocument): void {
        this.editingTutorial.set(tutorial);
        this.title = tutorial.title;
        this.category = tutorial.category;
        this.summary = tutorial.summary;
        this.videoUrl = tutorial.videoUrl ?? '';
        this.clearPreview();
        this.markdown = tutorial.markdown;
        this.imageFiles = [];
        this.showCreateDialog = true;
    }

    onSearchChange(search: string): void {
        this.searchTerm = search;
        this.loadTutorials(this.currentCategory());
    }

    deleteTutorial(tutorial: TutorialDocument): void {
        this.confirmationService.confirm({
            key: 'tutorial-delete',
            header: 'Excluir post',
            message: `Excluir o post "${tutorial.title}"? Esta ação não pode ser desfeita.`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Excluir',
            rejectLabel: 'Cancelar',
            acceptButtonProps: { severity: 'danger' },
            rejectButtonProps: { severity: 'secondary', outlined: true },
            accept: () => this.tutorialService.deleteTutorial(tutorial.slug).subscribe({
                next: () => {
                    this.toastService.success('Excluído', 'Post removido.');
                    this.selectCategory(tutorial.category);
                },
                error: error => this.toastService.error('Não foi possível excluir', this.apiErrorMessage(error))
            })
        });
    }

    backToList(): void {
        const category = this.tutorial()?.category ?? this.currentCategory();
        this.selectCategory(category);
    }

    categoryLabel(value: string): string {
        return this.categories.find(category => category.value === value)?.label ?? value;
    }

    categoryColor(value: string): string {
        return this.categories.find(category => category.value === value)?.color ?? 'green';
    }

    onImagesSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const selectedImages = Array.from(input.files ?? []);
        if (selectedImages.length === 0) {
            return;
        }
        const images = new Map(this.imageFiles.map(image => [image.name, image]));
        selectedImages.forEach(image => images.set(image.name, image));
        this.imageFiles = Array.from(images.values());
        input.value = '';
        if (this.showingPreview()) {
            void this.renderPreview();
        }
    }

    removeImage(image: File): void {
        this.imageFiles = this.imageFiles.filter(selected => selected !== image);
        if (this.showingPreview()) {
            void this.renderPreview();
        }
    }

    togglePreview(): void {
        if (this.showingPreview()) {
            this.clearPreview();
        } else {
            this.showingPreview.set(true);
            void this.renderPreview();
        }
    }

    publish(): void {
        if (this.isPublishing()) {
            return;
        }

        const editingTutorial = this.editingTutorial();
        if (!this.title.trim() || !this.summary.trim() || !this.markdown.trim()) {
            this.toastService.error('Campos obrigatórios', 'Preencha título, resumo e conteúdo do post.');
            return;
        }

        const payload = new FormData();
        payload.append('title', this.title.trim());
        payload.append('category', this.category);
        payload.append('summary', this.summary.trim());
        payload.append('videoUrl', this.videoUrl.trim());
        payload.append('markdownFile', new File([this.markdown], 'tutorial.md', { type: 'text/markdown' }));
        this.imageFiles.forEach(image => payload.append('images', image, image.name));

        this.isPublishing.set(true);
        const request = editingTutorial
            ? this.tutorialService.updateTutorial(editingTutorial.slug, payload)
            : this.tutorialService.publishTutorial(payload);
        request.subscribe({
            next: tutorial => {
                this.isPublishing.set(false);
                this.showCreateDialog = false;
                this.resetForm();
                this.toastService.success(
                    editingTutorial ? 'Atualizado' : 'Publicado',
                    editingTutorial ? 'Post atualizado com sucesso.' : 'Post publicado com sucesso.'
                );
                const currentTutorial = this.tutorial();
                if (this.isArticle() && currentTutorial?.slug === tutorial.slug && currentTutorial.category === tutorial.category) {
                    this.clearMarkdownImageUrls();
                    this.loadTutorial(tutorial.slug);
                } else {
                    void this.router.navigate(['/tutorials', tutorial.category, tutorial.slug]);
                }
            },
            error: (error: HttpErrorResponse) => {
                this.isPublishing.set(false);
                this.toastService.error('Não foi possível publicar', this.apiErrorMessage(error));
            }
        });
    }

    closeCreateDialog(): void {
        this.showCreateDialog = false;
        this.resetForm();
    }

    private loadTutorials(category: string | null): void {
        this.tutorialService.getTutorials(category, this.searchTerm).subscribe({
            next: tutorials => {
                this.tutorials.set([...tutorials].sort(
                    (a, b) => Date.parse(b.createdAt ?? b.updatedAt) - Date.parse(a.createdAt ?? a.updatedAt)
                ));
                this.loading.set(false);
            },
            error: error => {
                this.loading.set(false);
                this.errorMessage.set(this.apiErrorMessage(error));
            }
        });
    }

    private loadTutorial(slug: string): void {
        this.tutorialService.getTutorial(slug).subscribe({
            next: tutorial => {
                this.tutorial.set(tutorial);
                this.currentCategory.set(tutorial.category);
                this.loading.set(false);
                void this.renderMarkdown(tutorial);
                this.loadComments(tutorial.slug);
            },
            error: error => {
                this.loading.set(false);
                this.errorMessage.set(this.apiErrorMessage(error));
            }
        });
    }

    private loadComments(slug: string): void {
        const generation = ++this.commentLoadGeneration;
        this.tutorialService.getComments(slug).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: comments => {
                if (generation !== this.commentLoadGeneration) {
                    return;
                }
                this.setComments(comments);
            },
            error: (error: HttpErrorResponse) => {
                if (generation === this.commentLoadGeneration) {
                    this.toastService.error('Não foi possível carregar os comentários', this.apiErrorMessage(error));
                }
            }
        });
    }

    private setComments(comments: TutorialComment[]): void {
        const orderedComments = [...comments].sort(
            (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id
        );
        this.comments.set(orderedComments);
        const count = orderedComments.filter(comment => !comment.isDeleted).length;
        this.tutorial.update(article => article ? { ...article, comments: count } : article);
        this.tutorials.update(items => items.map(item =>
            item.slug === this.tutorial()?.slug ? { ...item, comments: count } : item));
        void this.renderComments(orderedComments);
    }

    private async renderComments(comments: TutorialComment[]): Promise<void> {
        const generation = ++this.commentRenderGeneration;
        const parser = new Marked({ async: true, breaks: false, gfm: true, pedantic: false });
        const rendered: TutorialCommentView[] = await Promise.all(comments.map(async comment => ({
            ...comment,
            renderedMarkdown: this.sanitizer.sanitize(
                SecurityContext.HTML, await parser.parse(comment.markdown)
            ) ?? '',
            replies: []
        })));
        if (generation === this.commentRenderGeneration) {
            const byId = new Map(rendered.map(comment => [comment.id, comment]));
            const roots: TutorialCommentView[] = [];
            for (const comment of rendered) {
                const parent = comment.parentId === null ? undefined : byId.get(comment.parentId);
                if (parent) parent.replies.push(comment);
                else roots.push(comment);
            }
            this.renderedComments.set(roots);
        }
    }

    private async renderMarkdown(tutorial: TutorialDocument): Promise<void> {
        const parser = new Marked({
            async: true,
            breaks: false,
            gfm: true,
            pedantic: false
        });
        parser.use({
            walkTokens: async token => {
                if (token.type !== 'image' || !('href' in token)) {
                    return;
                }

                const relativeImage = token.href.replace(/^\.\//, '');
                if (!relativeImage.startsWith('images/')) {
                    return;
                }

                const fileName = decodeURIComponent(relativeImage.slice('images/'.length));
                if (fileName.includes('/') || !fileName) {
                    return;
                }

                try {
                    const image = await firstValueFrom(this.tutorialService.getImage(tutorial.slug, fileName));
                    const objectUrl = URL.createObjectURL(image);
                    this.markdownImageUrls.push(objectUrl);
                    token.href = objectUrl;
                } catch {
                    token.href = '';
                }
            }
        });
        const html = await parser.parse(tutorial.markdown);
        this.renderedMarkdown.set(this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '');
    }

    private clearMarkdownImageUrls(): void {
        this.markdownImageUrls.forEach(url => URL.revokeObjectURL(url));
        this.markdownImageUrls = [];
    }

    private async renderPreview(): Promise<void> {
        const generation = ++this.previewGeneration;
        const imageUrls: string[] = [];
        const editingTutorial = this.editingTutorial();
        const imageFiles = this.imageFiles;
        let imageLoadFailed = false;
        const parser = new Marked({ async: true, breaks: false, gfm: true, pedantic: false });
        parser.use({
            walkTokens: async token => {
                if (token.type !== 'image') {
                    return;
                }

                const relativeImage = token.href.replace(/^\.\//, '');
                if (!relativeImage.startsWith('images/')) {
                    return;
                }

                let fileName: string;
                try {
                    fileName = decodeURIComponent(relativeImage.slice('images/'.length));
                } catch {
                    imageLoadFailed = true;
                    token.href = '';
                    return;
                }
                if (!fileName || fileName.includes('/')) {
                    imageLoadFailed = true;
                    token.href = '';
                    return;
                }

                const selectedImage = imageFiles.find(image => image.name === fileName);
                try {
                    const image = selectedImage ?? (editingTutorial
                        ? await firstValueFrom(this.tutorialService.getImage(editingTutorial.slug, fileName))
                        : null);
                    if (!image) {
                        imageLoadFailed = true;
                        token.href = '';
                        return;
                    }
                    const objectUrl = URL.createObjectURL(image);
                    imageUrls.push(objectUrl);
                    token.href = objectUrl;
                } catch {
                    imageLoadFailed = true;
                    token.href = '';
                }
            }
        });

        try {
            const html = await parser.parse(this.markdown);
            if (generation !== this.previewGeneration) {
                imageUrls.forEach(url => URL.revokeObjectURL(url));
                return;
            }
            this.previewImageUrls.forEach(url => URL.revokeObjectURL(url));
            this.previewImageUrls = imageUrls;
            this.previewMarkdown.set(this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '');
            if (imageLoadFailed) {
                this.toastService.error('Pré-visualização incompleta', 'Não foi possível carregar uma ou mais imagens referenciadas.');
            }
        } catch {
            imageUrls.forEach(url => URL.revokeObjectURL(url));
            if (generation === this.previewGeneration) {
                this.previewMarkdown.set('');
                this.toastService.error('Não foi possível pré-visualizar', 'Verifique o conteúdo Markdown e tente novamente.');
            }
        }
    }

    private clearPreview(): void {
        this.previewGeneration++;
        this.previewImageUrls.forEach(url => URL.revokeObjectURL(url));
        this.previewImageUrls = [];
        this.previewMarkdown.set('');
        this.showingPreview.set(false);
    }

    resetForm(): void {
        this.clearPreview();
        this.editingTutorial.set(null);
        this.title = '';
        this.category = this.currentCategory() ?? 'wow';
        this.summary = '';
        this.videoUrl = '';
        this.markdown = '';
        this.imageFiles = [];
    }

    private apiErrorMessage(error: HttpErrorResponse): string {
        return error.error?.message ?? 'Verifique a conexão e tente novamente.';
    }

    upvotePost(article: TutorialListItem): void {
        this.votePost(article, 'up');
    }

    downvotePost(article: TutorialListItem): void {
        this.votePost(article, 'down');
    }

    private votePost(article: TutorialListItem, direction: 'up' | 'down'): void {
        if (this.votingPosts().has(article.slug)) {
            return;
        }
        this.votingPosts.update(posts => new Set(posts).add(article.slug));
        this.tutorialService.vote(article.slug, direction === 'up' ? 1 : -1).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.votingPosts.update(posts => {
                const next = new Set(posts);
                next.delete(article.slug);
                return next;
            }))
        ).subscribe({
            next: vote => {
                this.tutorials.update(items => items.map(item =>
                    item.slug === article.slug ? { ...item, ...vote } : item));
                this.tutorial.update(current =>
                    current?.slug === article.slug ? { ...current, ...vote } : current);
            },
            error: (error: HttpErrorResponse) =>
                this.toastService.error('Não foi possível registrar o voto', this.apiErrorMessage(error))
        });
    }
}