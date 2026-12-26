import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { InvestmentService } from '../../shared/services/investment.service';

import { InvestmentDashboardComponent } from './investment-dashboard.component';

describe('InvestmentDashboardComponent', () => {
  let component: InvestmentDashboardComponent;
  let fixture: ComponentFixture<InvestmentDashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InvestmentDashboardComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: InvestmentService,
          useValue: {
            getInvestmentSummary: () => of({
              totalInvested: 0,
              totalValue: 0,
              growth: 0,
              growthPercentage: 0
            }),
            getInvestmentsByAccountType: () => of([])
          }
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(InvestmentDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
