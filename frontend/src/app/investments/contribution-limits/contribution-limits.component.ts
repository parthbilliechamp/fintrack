import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { Subject, takeUntil } from 'rxjs';
import { InvestmentService } from '../../shared/services/investment.service';
import { Contribution, ContributionLimit } from '../../shared/interfaces/investment.interface';
import { formatCad } from '../../shared/utils/currency';

interface LimitRow {
  accountType: string;
  limit: number;
  used: number;
  remaining: number;
  limitId?: string;
  overLimit?: boolean;
}

@Component({
  selector: 'app-contribution-limits',
  templateUrl: './contribution-limits.component.html',
  styleUrls: ['./contribution-limits.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatCardModule,
    MatProgressBarModule,
    MatIconModule
  ]
})
export class ContributionLimitsComponent implements OnInit, OnDestroy {
  accountTypes = ['RRSP', 'TFSA', 'FHSA'];
  currentYear: number;
  limitRows: LimitRow[] = [];
  contributions: Contribution[] = [];
  contributionDate = this.getLocalDateString();
  contributionAccountType: 'RRSP' | 'TFSA' | 'FHSA' = 'TFSA';
  contributionAmount: number | null = null;
  contributionDescription = '';
  contributionError = '';
  savingContribution = false;
  limitError = '';
  savingLimitTypes = new Set<string>();
  private contributionLimits: ContributionLimit[] = [];
  private destroy$ = new Subject<void>();

  constructor(
    private investmentService: InvestmentService
  ) {
    this.currentYear = new Date().getFullYear();
    
    // Initialize with predefined rows
    this.initializeLimitRows();
  }

  private getLocalDateString(): string {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  ngOnInit(): void {
    // Subscribe to contribution limits first - this will trigger loadContributionStatus when limits are loaded
    this.investmentService.contributionLimits$.pipe(takeUntil(this.destroy$)).subscribe(limits => {
      this.contributionLimits = limits;
      this.updateLimitRowsFromLimits();
      this.loadContributionStatus();
    });
    
    this.loadContributions();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeLimitRows(): void {
    this.limitRows = this.accountTypes.map(type => ({
      accountType: type,
      limit: 0,
      used: 0,
      remaining: 0
    }));
  }

  loadContributionStatus(): void {
    this.investmentService.getContributionStatus(this.currentYear)
      .subscribe(status => {
        status.forEach(s => {
          const row = this.limitRows.find(r => r.accountType === s.accountType);
          if (row) {
            row.used = s.used;
            row.limit = s.limit;
            row.overLimit = s.overLimit;
            row.remaining = s.overLimit ? -(s.used - s.limit) : s.remaining;
            const existingLimit = this.contributionLimits.find(
              l => l.year === this.currentYear && l.accountType === s.accountType
            );
            row.limitId = existingLimit?.id;
          }
        });
      });
  }

  private loadContributions(): void {
    this.investmentService.getContributions(this.currentYear)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: contributions => {
          this.contributions = contributions;
        },
        error: () => {
          this.contributionError = 'Contributions could not be loaded. Please try again.';
        }
      });
  }

  private updateLimitRowsFromLimits(): void {
    const yearLimits = this.contributionLimits.filter(l => l.year === this.currentYear);
    
    this.limitRows.forEach(row => {
      const existingLimit = yearLimits.find(l => l.accountType === row.accountType);
      if (existingLimit) {
        row.limit = existingLimit.limit;
        row.limitId = existingLimit.id;
        row.remaining = row.limit - row.used;
      }
    });
  }

  saveLimit(item: LimitRow): void {
    if (this.savingLimitTypes.has(item.accountType) || !Number.isFinite(item.limit) || item.limit < 0) return;
    this.limitError = '';
    this.savingLimitTypes.add(item.accountType);
    const finishSave = () => this.savingLimitTypes.delete(item.accountType);
    if (item.limitId) {
      this.investmentService.updateContributionLimit(item.limitId, {
        year: this.currentYear,
        accountType: item.accountType as 'RRSP' | 'TFSA' | 'FHSA',
        limit: item.limit
      }).subscribe({
        next: (updatedLimit) => {
          const index = this.contributionLimits.findIndex(l => l.id === item.limitId);
          if (index !== -1) {
            this.contributionLimits[index].limit = item.limit;
          }
          item.remaining = item.limit - item.used;
          item.overLimit = item.limit > 0 && item.used > item.limit;
          finishSave();
        },
        error: () => {
          this.limitError = 'The contribution limit could not be saved. Please try again.';
          finishSave();
        }
      });
    } else if (item.limit > 0) {
      this.investmentService.addContributionLimit({
        year: this.currentYear,
        accountType: item.accountType as 'RRSP' | 'TFSA' | 'FHSA',
        limit: item.limit
      }).subscribe({
        next: (newLimit) => {
          item.limitId = newLimit.id;
          this.contributionLimits.push(newLimit);
          item.remaining = item.limit - item.used;
          item.overLimit = item.limit > 0 && item.used > item.limit;
          finishSave();
        },
        error: () => {
          this.limitError = 'The contribution limit could not be saved. Please try again.';
          finishSave();
        }
      });
    } else {
      finishSave();
    }
  }

  recordContribution(): void {
    if (this.savingContribution) return;
    this.contributionError = '';
    if (!this.contributionAmount || this.contributionAmount <= 0 || !this.contributionDate) {
      this.contributionError = 'Enter a positive amount and a valid date.';
      return;
    }
    this.savingContribution = true;
    this.investmentService.addContribution({
      accountType: this.contributionAccountType,
      amount: this.contributionAmount,
      date: this.contributionDate,
      ...(this.contributionDescription.trim() ? { description: this.contributionDescription.trim() } : {})
    }).subscribe({
      next: contribution => {
        if (contribution.year === this.currentYear) {
          this.contributions = [contribution, ...this.contributions];
          this.loadContributionStatus();
        }
        this.contributionAmount = null;
        this.contributionDescription = '';
        this.savingContribution = false;
      },
      error: () => {
        this.contributionError = 'The contribution could not be recorded. Please try again.';
        this.savingContribution = false;
      }
    });
  }

  calculateProgress(used: number, limit: number): number {
    if (limit === 0) return 0;
    return Math.min((used / limit) * 100, 100);
  }

  formatCurrency(amount: number): string {
    return formatCad(amount);
  }

  formatPercentage(value: number): string {
    return value.toFixed(1) + '%';
  }

  getAccountIcon(accountType: string): string {
    const icons: Record<string, string> = {
      'RRSP': 'account_balance',
      'TFSA': 'savings',
      'FHSA': 'home'
    };
    return icons[accountType] || 'account_balance_wallet';
  }
}
