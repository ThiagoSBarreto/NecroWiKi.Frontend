import { CommonModule, NgOptimizedImage, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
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
import { Dialog, DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { ConfirmationService } from 'primeng/api';
import { WIKI_CONFIG } from '../config/wiki.config';
import { BlogComment, BlogDocument, BlogListItem } from '../models/blog.models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { BlogService } from '../services/blog.service';

registerLocaleData(localePt);

interface BlogCategory {
    value: string;
    label: string;
    color: string;
    image?: string;
    icon?: string;
}

interface BlogCommentView extends BlogComment {
    renderedMarkdown: string;
    replies: BlogCommentView[];
}

@Component({
    selector: 'app-blogs',
    imports: [CommonModule, NgOptimizedImage, FormsModule, ButtonModule, ConfirmDialogModule, DialogModule, SelectModule],
    providers: [ConfirmationService],
    templateUrl: './blogs.html',
    styleUrl: './blogs.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class BlogsComponent implements OnDestroy {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly blogService = inject(BlogService);
    private readonly authService = inject(AuthService);
    private readonly toastService = inject(ToastService);
    private readonly sanitizer = inject(DomSanitizer);
    private readonly destroyRef = inject(DestroyRef);
    private readonly confirmationService = inject(ConfirmationService);

    readonly blogs = signal<BlogListItem[]>([]);
    readonly blog = signal<BlogDocument | null>(null);
    readonly renderedMarkdown = signal('');
    readonly loading = signal(true);
    readonly errorMessage = signal('');
    readonly currentCategory = signal<string | null>(null);
    readonly isArticle = signal(false);
    readonly isPublishing = signal(false);
    readonly editingBlog = signal<BlogDocument | null>(null);
    readonly showingPreview = signal(false);
    readonly previewMarkdown = signal('');
    readonly coverUrls = signal<ReadonlyMap<string, string>>(new Map());
    readonly selectedCoverUrl = signal<string | null>(null);
    readonly selectedImageUrls = signal<ReadonlyMap<string, string>>(new Map());
    readonly existingImageNames = signal<string[]>([]);
    readonly removedImageNames = signal<ReadonlySet<string>>(new Set());
    readonly removeExistingCover = signal(false);
    readonly votingPosts = signal<ReadonlySet<string>>(new Set());
    readonly comments = signal<BlogComment[]>([]);
    readonly renderedComments = signal<BlogCommentView[]>([]);
    readonly editingCommentId = signal<number | null>(null);
    readonly replyingTo = signal<BlogComment | null>(null);
    readonly votingCommentIds = signal<ReadonlySet<number>>(new Set());
    readonly commentEditor = viewChild<ElementRef<HTMLTextAreaElement>>('commentEditor');
    readonly markdownEditor = viewChild<ElementRef<HTMLTextAreaElement>>('markdownEditor');
    readonly isSavingComment = signal(false);
    readonly deletingCommentIds = signal<ReadonlySet<number>>(new Set());

    readonly categories: BlogCategory[] = [
        { value: 'blog', label: 'Blog', color: 'lime', icon: 'pi pi-book' },
        { value: 'wow', label: 'World of Warcraft', color: 'gold', image: WIKI_CONFIG.find(item => item.id === 'wow')!.image },
        { value: 'ragnarok', label: 'Ragnarok', color: 'cyan', image: WIKI_CONFIG.find(item => item.id === 'ragnarok')!.image },
        { value: 'warcraft3', label: 'Warcraft III', color: 'red', image: WIKI_CONFIG.find(item => item.id === 'warcraft')!.image },
        { value: 'diablo2', label: 'Diablo II', color: 'crimson', image: WIKI_CONFIG.find(item => item.id === 'diablo2')!.image },
        { value: 'arcade', label: 'Arcade', color: 'green', image: WIKI_CONFIG.find(item => item.id === 'arcade')!.image }
    ];

    showCreateDialog = false;
    title = '';
    category = 'wow';
    summary = '';
    videoUrl = '';
    markdown = '';
    commentMarkdown = '';
    imageFiles: File[] = [];
    coverFile: File | null = null;
    searchTerm = '';
    private markdownImageUrls: string[] = [];
    private previewImageUrls: string[] = [];
    private previewGeneration = 0;
    private contentImagesGeneration = 0;
    private coverGeneration = 0;
    private commentLoadGeneration = 0;
    private commentRenderGeneration = 0;
    private initialForm = { title: '', category: 'wow', summary: '', videoUrl: '', markdown: '' };
    private confirmingDiscard = false;

    constructor() {
        this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
            this.clearMarkdownImageUrls();
            this.clearCoverUrls();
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
                this.loadBlog(slug);
            } else {
                this.blog.set(null);
                this.renderedMarkdown.set('');
                this.loadBlogs(category);
            }
        });
    }

    ngOnDestroy(): void {
        this.clearMarkdownImageUrls();
        this.clearPreview();
        this.clearCoverUrls();
        this.clearSelectedCover();
        this.clearSelectedImages();
    }

    selectCategory(category: string | null): void {
        void this.router.navigate(category ? ['/blogs', category] : ['/blogs']);
    }

    openBlog(blog: BlogListItem): void {
        void this.router.navigate(['/blogs', blog.category, blog.slug]);
    }

    canManage(blog: BlogListItem): boolean {
        return this.authService.isAdmin() || this.authService.account()?.id === blog.ownerId;
    }

    canManageComment(comment: BlogComment): boolean {
        return !comment.isDeleted && (this.authService.isAdmin() || this.authService.account()?.id === comment.ownerId);
    }

    isEditingCommentDeleting(): boolean {
        const commentId = this.editingCommentId();
        return commentId !== null && this.deletingCommentIds().has(commentId);
    }

    editComment(comment: BlogComment): void {
        if (this.deletingCommentIds().has(comment.id)) {
            return;
        }
        this.editingCommentId.set(comment.id);
        this.replyingTo.set(null);
        this.commentMarkdown = comment.markdown;
        this.commentEditor()?.nativeElement.focus();
    }

    replyToComment(comment: BlogComment): void {
        if (this.isSavingComment()) return;
        this.editingCommentId.set(null);
        this.replyingTo.set(comment);
        this.commentMarkdown = '';
        this.commentEditor()?.nativeElement.focus();
    }

    deleteComment(comment: BlogComment): void {
        if (!this.canManageComment(comment) || this.isSavingComment() ||
            this.deletingCommentIds().has(comment.id)) {
            return;
        }

        const slug = this.blog()?.slug;
        if (!slug) {
            return;
        }

        this.confirmationService.confirm({
            key: 'blog-delete',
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

    private performCommentDeletion(slug: string, comment: BlogComment): void {
        this.deletingCommentIds.update(ids => new Set(ids).add(comment.id));
        this.blogService.deleteComment(slug, comment.id).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.deletingCommentIds.update(ids => {
                const next = new Set(ids);
                next.delete(comment.id);
                return next;
            }))
        ).subscribe({
            next: () => {
                if (this.blog()?.slug === slug) {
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

        const article = this.blog();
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
            ? this.blogService.createComment(article.slug, payload)
            : this.blogService.updateComment(article.slug, commentId, payload);

        this.isSavingComment.set(true);
        request.pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.isSavingComment.set(false))
        ).subscribe({
            next: savedComment => {
                if (this.blog()?.slug !== article.slug) return;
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

    voteComment(comment: BlogComment, value: 1 | -1): void {
        const slug = this.blog()?.slug;
        if (!slug || comment.isDeleted || this.votingCommentIds().has(comment.id)) return;
        this.votingCommentIds.update(ids => new Set(ids).add(comment.id));
        this.blogService.voteComment(slug, comment.id, value).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.votingCommentIds.update(ids => {
                const next = new Set(ids);
                next.delete(comment.id);
                return next;
            }))
        ).subscribe({
            next: vote => {
                if (this.blog()?.slug === slug) {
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
        this.captureInitialForm();
        this.showCreateDialog = true;
    }

    openEditDialog(blog: BlogDocument): void {
        this.clearSelectedCover();
        this.clearSelectedImages();
        this.removeExistingCover.set(false);
        this.editingBlog.set(blog);
        this.title = blog.title;
        this.category = blog.category;
        this.summary = blog.summary;
        this.videoUrl = blog.videoUrl ?? '';
        this.clearPreview();
        this.markdown = blog.markdown;
        this.captureInitialForm();
        this.showCreateDialog = true;
        void this.loadExistingImages(blog.slug);
    }

    onSearchChange(search: string): void {
        this.searchTerm = search;
        this.loadBlogs(this.currentCategory());
    }

    deleteBlog(blog: BlogDocument): void {
        this.confirmationService.confirm({
            key: 'blog-delete',
            header: 'Excluir post',
            message: `Excluir o post "${blog.title}"? Esta ação não pode ser desfeita.`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Excluir',
            rejectLabel: 'Cancelar',
            acceptButtonProps: { severity: 'danger' },
            rejectButtonProps: { severity: 'secondary', outlined: true },
            accept: () => this.blogService.deleteBlog(blog.slug).subscribe({
                next: () => {
                    this.toastService.success('Excluído', 'Post removido.');
                    this.selectCategory(blog.category);
                },
                error: error => this.toastService.error('Não foi possível excluir', this.apiErrorMessage(error))
            })
        });
    }

    backToList(): void {
        const category = this.blog()?.category ?? this.currentCategory();
        this.selectCategory(category);
    }

    findCategory(value: string): BlogCategory | undefined {
        return this.categories.find(category => category.value === value);
    }

    contentExcerpt(item: BlogListItem): string {
        if (!item.contentPreview) return item.summary;
        const html = new Marked().parse(item.contentPreview, { async: false });
        const safeHtml = this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
        const text = new DOMParser().parseFromString(safeHtml, 'text/html').body.textContent
            ?.replace(/\s+/g, ' ').trim() ?? '';
        return text.length > 280 ? `${text.slice(0, 280).trimEnd()}…` : text || item.summary;
    }

    onCoverSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        const types = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
        if (!types.includes(file.type) || !/\.(png|jpe?g|gif|webp)$/i.test(file.name) || file.size === 0 || file.size > 10 * 1024 * 1024) {
            this.toastService.error('Imagem inválida', 'Envie uma imagem PNG, JPG, GIF ou WebP de até 10 MB.');
            return;
        }
        this.clearSelectedCover();
        this.coverFile = file;
        this.selectedCoverUrl.set(URL.createObjectURL(file));
        this.removeExistingCover.set(false);
    }

    removeCover(): void {
        this.clearSelectedCover();
        this.removeExistingCover.set(true);
    }

    coverPreview(): string | null {
        if (this.selectedCoverUrl()) return this.selectedCoverUrl();
        const blog = this.editingBlog();
        return blog && !this.removeExistingCover() ? this.coverUrls().get(blog.slug) ?? null : null;
    }

    insertMarkdown(before: string, after = ''): void {
        const editor = this.markdownEditor()?.nativeElement;
        if (!editor) return;
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        this.markdown = this.markdown.slice(0, start) + before + this.markdown.slice(start, end) + after + this.markdown.slice(end);
        editor.value = this.markdown;
        editor.focus();
        editor.setSelectionRange(start + before.length, end + before.length);
    }

    onImagesSelected(event: Event, insertIntoMarkdown = false): void {
        const input = event.target as HTMLInputElement;
        const selectedImages = Array.from(input.files ?? []);
        if (selectedImages.length === 0) {
            return;
        }
        const images = new Map(this.imageFiles.map(image => [image.name, image]));
        selectedImages.forEach(image => images.set(image.name, image));
        const removedNames = new Set(this.removedImageNames());
        selectedImages.forEach(image => removedNames.delete(image.name));
        this.removedImageNames.set(removedNames);
        this.selectedImageUrls.update(urls => {
            const next = new Map(urls);
            selectedImages.forEach(image => {
                const previous = next.get(image.name);
                if (previous) URL.revokeObjectURL(previous);
                next.set(image.name, URL.createObjectURL(image));
            });
            return next;
        });
        this.imageFiles = Array.from(images.values());
        input.value = '';
        if (insertIntoMarkdown) {
            const references = selectedImages.map(image => {
                const fileName = encodeURIComponent(image.name).replace(/[!'()*]/g, char =>
                    `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
                return `![imagem](images/${fileName})`;
            });
            this.insertMarkdown(references.join('\n'));
        }
        if (this.showingPreview()) {
            void this.renderPreview();
        }
    }

    removeImage(image: File | string): void {
        const fileName = typeof image === 'string' ? image : image.name;
        this.imageFiles = this.imageFiles.filter(selected => selected.name !== fileName);
        if (this.existingImageNames().includes(fileName)) {
            this.removedImageNames.update(names => new Set(names).add(fileName));
        }
        this.markdown = this.removeImageReference(this.markdown, fileName);
        this.selectedImageUrls.update(urls => {
            const next = new Map(urls);
            const url = next.get(fileName);
            if (url) URL.revokeObjectURL(url);
            next.delete(fileName);
            return next;
        });
        if (this.showingPreview()) {
            void this.renderPreview();
        }
    }

    contentImageNames(): string[] {
        const removedNames = this.removedImageNames();
        return [...new Set([
            ...this.existingImageNames().filter(name => !removedNames.has(name)),
            ...this.imageFiles.map(image => image.name)
        ])];
    }

    togglePreview(): void {
        if (this.showingPreview()) {
            this.clearPreview();
        } else {
            this.showingPreview.set(true);
            void this.renderPreview();
        }
    }

    onPreviewVisibleChange(visible: boolean): void {
        if (!visible) this.clearPreview();
    }

    previewOwnerName(): string | undefined {
        return this.editingBlog()?.ownerName ?? this.authService.account()?.userName;
    }

    publish(): void {
        if (this.isPublishing()) {
            return;
        }

        const editingBlog = this.editingBlog();
        if (!this.title.trim() || !this.summary.trim() || !this.markdown.trim()) {
            this.toastService.error('Campos obrigatórios', 'Preencha título, resumo e conteúdo do post.');
            return;
        }

        const payload = new FormData();
        payload.append('title', this.title.trim());
        payload.append('category', this.category);
        payload.append('summary', this.summary.trim());
        payload.append('videoUrl', this.videoUrl.trim());
        payload.append('markdownFile', new File([this.markdown], 'blog.md', { type: 'text/markdown' }));
        this.imageFiles.forEach(image => payload.append('images', image, image.name));
        this.removedImageNames().forEach(fileName => payload.append('removeImages', fileName));
        if (this.coverFile) payload.append('coverImage', this.coverFile, this.coverFile.name);
        if (editingBlog && this.removeExistingCover()) payload.append('removeCoverImage', 'true');

        this.isPublishing.set(true);
        const request = editingBlog
            ? this.blogService.updateBlog(editingBlog.slug, payload)
            : this.blogService.publishBlog(payload);
        request.subscribe({
            next: blog => {
                this.isPublishing.set(false);
                this.showCreateDialog = false;
                this.resetForm();
                this.toastService.success(
                    editingBlog ? 'Atualizado' : 'Publicado',
                    editingBlog ? 'Post atualizado com sucesso.' : 'Post publicado com sucesso.'
                );
                const currentBlog = this.blog();
                if (this.isArticle() && currentBlog?.slug === blog.slug && currentBlog.category === blog.category) {
                    this.clearMarkdownImageUrls();
                    this.loadBlog(blog.slug);
                } else {
                    void this.router.navigate(['/blogs', blog.category, blog.slug]);
                }
            },
            error: (error: HttpErrorResponse) => {
                this.isPublishing.set(false);
                this.toastService.error('Não foi possível publicar', this.apiErrorMessage(error));
            }
        });
    }

    closeCreateDialog(): void {
        if (this.isPublishing() || this.confirmingDiscard) return;
        if (this.hasUnsavedChanges()) {
            this.confirmingDiscard = true;
            this.confirmationService.confirm({
                key: 'blog-discard',
                header: 'Descartar alterações?',
                message: 'Você tem alterações não salvas. Deseja descartá-las?',
                icon: 'pi pi-exclamation-triangle',
                acceptLabel: 'Descartar',
                rejectLabel: 'Continuar editando',
                acceptButtonProps: { severity: 'danger' },
                rejectButtonProps: { severity: 'secondary', outlined: true },
                accept: () => {
                    this.confirmingDiscard = false;
                    this.discardForm();
                },
                reject: () => { this.confirmingDiscard = false; }
            });
            return;
        }
        this.discardForm();
    }

    onCreateDialogVisibleChange(visible: boolean, dialog: Dialog): void {
        if (!visible) {
            // PrimeNG changes its own visibility before emitting the close request.
            dialog.visible = true;
            this.closeCreateDialog();
        }
    }

    private discardForm(): void {
        this.showCreateDialog = false;
        this.resetForm();
    }

    private captureInitialForm(): void {
        this.initialForm = {
            title: this.title, category: this.category, summary: this.summary,
            videoUrl: this.videoUrl, markdown: this.markdown
        };
    }

    private hasUnsavedChanges(): boolean {
        return this.title !== this.initialForm.title ||
            this.category !== this.initialForm.category ||
            this.summary !== this.initialForm.summary ||
            this.videoUrl !== this.initialForm.videoUrl ||
            this.markdown !== this.initialForm.markdown ||
            this.coverFile !== null ||
            (this.removeExistingCover() && !!this.editingBlog()?.hasCoverImage) ||
            this.removedImageNames().size > 0 ||
            this.imageFiles.length > 0;
    }

    private loadBlogs(category: string | null): void {
        this.clearCoverUrls();
        const generation = this.coverGeneration;
        this.blogService.getBlogs(category, this.searchTerm).subscribe({
            next: blogs => {
                if (generation !== this.coverGeneration) return;
                this.blogs.set([...blogs].sort(
                    (a, b) => Date.parse(b.createdAt ?? b.updatedAt) - Date.parse(a.createdAt ?? a.updatedAt)
                ));
                blogs.filter(item => item.hasCoverImage).forEach(item => this.loadCover(item.slug, generation));
                this.loading.set(false);
            },
            error: error => {
                if (generation !== this.coverGeneration) return;
                this.loading.set(false);
                this.errorMessage.set(this.apiErrorMessage(error));
            }
        });
    }

    private loadBlog(slug: string): void {
        const generation = this.coverGeneration;
        this.blogService.getBlog(slug).subscribe({
            next: blog => {
                if (generation !== this.coverGeneration) return;
                this.blog.set(blog);
                if (blog.hasCoverImage) this.loadCover(blog.slug, generation);
                this.currentCategory.set(blog.category);
                this.loading.set(false);
                void this.renderMarkdown(blog);
                this.loadComments(blog.slug);
            },
            error: error => {
                if (generation !== this.coverGeneration) return;
                this.loading.set(false);
                this.errorMessage.set(this.apiErrorMessage(error));
            }
        });
    }

    private loadCover(slug: string, generation: number): void {
        this.blogService.getCoverImage(slug).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: image => {
                if (generation !== this.coverGeneration) return;
                const url = URL.createObjectURL(image);
                this.coverUrls.update(urls => {
                    const next = new Map(urls);
                    const previous = next.get(slug);
                    if (previous) URL.revokeObjectURL(previous);
                    next.set(slug, url);
                    return next;
                });
            },
            error: (error: HttpErrorResponse) => {
                if (generation === this.coverGeneration) {
                    this.toastService.error('Não foi possível carregar a imagem de capa', this.apiErrorMessage(error));
                }
            }
        });
    }

    private clearCoverUrls(): void {
        this.coverGeneration++;
        this.coverUrls().forEach(url => URL.revokeObjectURL(url));
        this.coverUrls.set(new Map());
    }

    private clearSelectedCover(): void {
        const url = this.selectedCoverUrl();
        if (url) URL.revokeObjectURL(url);
        this.selectedCoverUrl.set(null);
        this.coverFile = null;
    }

    private clearSelectedImages(): void {
        this.contentImagesGeneration++;
        this.selectedImageUrls().forEach(url => URL.revokeObjectURL(url));
        this.selectedImageUrls.set(new Map());
        this.imageFiles = [];
        this.existingImageNames.set([]);
        this.removedImageNames.set(new Set());
    }

    private async loadExistingImages(slug: string): Promise<void> {
        const generation = ++this.contentImagesGeneration;
        try {
            const names = await firstValueFrom(this.blogService.getImages(slug));
            if (generation !== this.contentImagesGeneration) return;
            this.existingImageNames.set(names);
            const loadedImages = await Promise.all(names.map(async fileName => {
                try {
                    return { fileName, image: await firstValueFrom(this.blogService.getImage(slug, fileName)) };
                } catch {
                    return { fileName, image: null };
                }
            }));
            if (generation !== this.contentImagesGeneration) return;

            const urls = new Map(this.selectedImageUrls());
            const removedNames = this.removedImageNames();
            loadedImages.forEach(({ fileName, image }) => {
                const hasReplacement = this.imageFiles.some(selected => selected.name === fileName);
                if (image && !hasReplacement && !removedNames.has(fileName)) {
                    urls.set(fileName, URL.createObjectURL(image));
                }
            });
            this.selectedImageUrls.set(urls);
            if (loadedImages.some(({ image }) => image === null)) {
                this.toastService.error(
                    'Lista de imagens incompleta',
                    'Uma ou mais imagens do post não puderam ser carregadas.'
                );
            }
        } catch (error) {
            if (generation === this.contentImagesGeneration) {
                const message = error instanceof HttpErrorResponse
                    ? this.apiErrorMessage(error)
                    : 'Verifique a conexão e tente novamente.';
                this.toastService.error('Não foi possível carregar as imagens', message);
            }
        }
    }

    private removeImageReference(markdown: string, fileName: string): string {
        const encodedName = encodeURIComponent(fileName).replace(/[!'()*]/g, char =>
            `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
        const names = [...new Set([fileName, encodedName])]
            .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('|');
        const reference = new RegExp(
            `!\\[[^\\]]*\\]\\(\\s*(?:\\.\\/)?images\\/(?:${names})(?:\\s+(?:"[^"]*"|'[^']*'))?\\s*\\)`,
            'g'
        );
        return markdown.replace(reference, '');
    }

    private loadComments(slug: string): void {
        const generation = ++this.commentLoadGeneration;
        this.blogService.getComments(slug).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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

    private setComments(comments: BlogComment[]): void {
        const orderedComments = [...comments].sort(
            (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id
        );
        this.comments.set(orderedComments);
        const count = orderedComments.filter(comment => !comment.isDeleted).length;
        this.blog.update(article => article ? { ...article, comments: count } : article);
        this.blogs.update(items => items.map(item =>
            item.slug === this.blog()?.slug ? { ...item, comments: count } : item));
        void this.renderComments(orderedComments);
    }

    private async renderComments(comments: BlogComment[]): Promise<void> {
        const generation = ++this.commentRenderGeneration;
        const parser = new Marked({ async: true, breaks: false, gfm: true, pedantic: false });
        const rendered: BlogCommentView[] = await Promise.all(comments.map(async comment => ({
            ...comment,
            renderedMarkdown: this.sanitizer.sanitize(
                SecurityContext.HTML, await parser.parse(comment.markdown)
            ) ?? '',
            replies: []
        })));
        if (generation === this.commentRenderGeneration) {
            const byId = new Map(rendered.map(comment => [comment.id, comment]));
            const roots: BlogCommentView[] = [];
            for (const comment of rendered) {
                const parent = comment.parentId === null ? undefined : byId.get(comment.parentId);
                if (parent) parent.replies.push(comment);
                else roots.push(comment);
            }
            this.renderedComments.set(roots);
        }
    }

    private async renderMarkdown(blog: BlogDocument): Promise<void> {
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
                    const image = await firstValueFrom(this.blogService.getImage(blog.slug, fileName));
                    const objectUrl = URL.createObjectURL(image);
                    this.markdownImageUrls.push(objectUrl);
                    token.href = objectUrl;
                } catch {
                    token.href = '';
                }
            }
        });
        const html = await parser.parse(blog.markdown);
        this.renderedMarkdown.set(this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '');
    }

    private clearMarkdownImageUrls(): void {
        this.markdownImageUrls.forEach(url => URL.revokeObjectURL(url));
        this.markdownImageUrls = [];
    }

    private async renderPreview(): Promise<void> {
        const generation = ++this.previewGeneration;
        const imageUrls: string[] = [];
        const editingBlog = this.editingBlog();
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
                    const image = selectedImage ?? (editingBlog
                        ? await firstValueFrom(this.blogService.getImage(editingBlog.slug, fileName))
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
        this.clearSelectedCover();
        this.clearSelectedImages();
        this.removeExistingCover.set(false);
        this.editingBlog.set(null);
        this.title = '';
        this.category = this.currentCategory() ?? 'wow';
        this.summary = '';
        this.videoUrl = '';
        this.markdown = '';
    }

    private apiErrorMessage(error: HttpErrorResponse): string {
        return error.error?.message ?? 'Verifique a conexão e tente novamente.';
    }

    upvotePost(article: BlogListItem): void {
        this.votePost(article, 'up');
    }

    downvotePost(article: BlogListItem): void {
        this.votePost(article, 'down');
    }

    private votePost(article: BlogListItem, direction: 'up' | 'down'): void {
        if (this.votingPosts().has(article.slug)) {
            return;
        }
        this.votingPosts.update(posts => new Set(posts).add(article.slug));
        this.blogService.vote(article.slug, direction === 'up' ? 1 : -1).pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.votingPosts.update(posts => {
                const next = new Set(posts);
                next.delete(article.slug);
                return next;
            }))
        ).subscribe({
            next: vote => {
                this.blogs.update(items => items.map(item =>
                    item.slug === article.slug ? { ...item, ...vote } : item));
                this.blog.update(current =>
                    current?.slug === article.slug ? { ...current, ...vote } : current);
            },
            error: (error: HttpErrorResponse) =>
                this.toastService.error('Não foi possível registrar o voto', this.apiErrorMessage(error))
        });
    }
}