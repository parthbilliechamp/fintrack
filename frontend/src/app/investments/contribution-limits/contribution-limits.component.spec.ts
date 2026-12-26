import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { InvestmentService } from '../../shared/services/investment.service';

import { ContributionLimitsComponent } from './contribution-limits.component';

describe('ContributionLimitsComponent', () => {
  let component: ContributionLimitsComponent;
  let fixture: ComponentFixture<ContributionLimitsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ContributionLimitsComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: InvestmentService,
          useValue: {
            contributionLimits$: of([]),
            getContributionStatus: () => of([
              { accountType: 'RRSP', limit: 0, used: 0, remaining: 0, overLimit: false },
              { accountType: 'TFSA', limit: 0, used: 0, remaining: 0, overLimit: false },
              { accountType: 'FHSA', limit: 0, used: 0, remaining: 0, overLimit: false }
            ]),
            getContributions: () => of([])
          }
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ContributionLimitsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
