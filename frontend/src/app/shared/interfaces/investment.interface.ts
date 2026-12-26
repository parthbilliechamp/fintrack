export interface Investment {
    id: string;
    userId: string;
    accountName: string;
    accountType: 'RRSP' | 'TFSA' | 'FHSA' | 'Savings';
    investedAmount: number;
    currentValue: number;
}

export interface ContributionLimit {
    id: string;
    userId: string;
    year: number;
    accountType: 'RRSP' | 'TFSA' | 'FHSA';
    limit: number;
}

export interface Contribution {
    id: string;
    userId: string;
    accountType: 'RRSP' | 'TFSA' | 'FHSA';
    year: number;
    amount: number;
    date: string;
    description?: string;
}

export interface ContributionStatus {
    accountType: 'RRSP' | 'TFSA' | 'FHSA';
    limit: number;
    used: number;
    remaining: number;
    overLimit: boolean;
}
