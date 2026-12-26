import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { InvestmentService } from '../../shared/services/investment.service';

import { InvestmentOverviewComponent } from './investment-overview.component';

describe('InvestmentOverviewComponent', () => {
  let component: InvestmentOverviewComponent;
  let fixture: ComponentFixture<InvestmentOverviewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InvestmentOverviewComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: InvestmentService,
          useValue: {
            getInvestmentSummary: () => of({}),
            getInvestmentsByAccountType: () => of([]),
            getContributionStatus: () => of([])
          }
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(InvestmentOverviewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
