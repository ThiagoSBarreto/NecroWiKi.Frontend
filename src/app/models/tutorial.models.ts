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
}

export type TutorialVoteSummary = Pick<TutorialListItem, 'upvotes' | 'downvotes' | 'upvoted' | 'downvoted'>;

export interface TutorialDocument extends TutorialListItem {
    markdown: string;
}