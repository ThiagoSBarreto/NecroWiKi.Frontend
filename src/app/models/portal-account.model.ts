export interface PortalAccount {
    id: number;
    userName: string;
    role: 'Admin' | 'User';
}

export interface PortalSession {
    token: string;
    expiresAtUtc: string;
    account: PortalAccount;
}