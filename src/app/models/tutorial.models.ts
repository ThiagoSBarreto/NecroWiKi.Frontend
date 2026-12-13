export interface TutorialListItem {
    id?: number;
    slug: string;
    title: string;
    category: string;
    summary: string;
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

export type TutorialVoteSummary = Pick<TutorialListItem, 'upvotes' | 'downvotes' | 'upvoted' | 'downvoted'>;

export interface TutorialDocument extends TutorialListItem {
    markdown: string;
}

export interface TutorialComment {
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