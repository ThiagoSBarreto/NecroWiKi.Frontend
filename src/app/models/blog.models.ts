export interface BlogListItem {
    id?: number;
    slug: string;
    title: string;
    category: string;
    summary: string;
    contentPreview?: string;
    hasCoverImage?: boolean;
    videoUrl: string | null;
    ownerId: number;
    ownerName: string;
    createdAt?: string;
    updatedAt: string;
    upvotes: number;
    downvotes: number;
    upvoted: boolean;
    downvoted: boolean;
    comments: number;
}

export type BlogVoteSummary = Pick<BlogListItem, 'upvotes' | 'downvotes' | 'upvoted' | 'downvoted'>;

export interface BlogDocument extends BlogListItem {
    markdown: string;
}

export interface BlogComment {
    id: number;
    ownerId: number;
    ownerName: string;
    createdAt: string;
    updatedAt: string;
    markdown: string;
    parentId: number | null;
    isDeleted: boolean;
    upvotes: number;
    downvotes: number;
    upvoted: boolean;
    downvoted: boolean;
}