import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ExpenseService } from '../../shared/services/expense.service';
import { ExpenseDashboardComponent } from './expense-dashboard.component';

describe('ExpenseDashboardComponent', () => {
  let component: ExpenseDashboardComponent;
  let fixture: ComponentFixture<ExpenseDashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpenseDashboardComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: ExpenseService,
          useValue: {
            getExpenseSummary: () => of({ total: 0, count: 0, average: 0, byCategory: [] }),
            getMonthlyAggregates: () => of([]),
            getCategoryAggregates: () => of([])
          }
        }
      ]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(ExpenseDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
