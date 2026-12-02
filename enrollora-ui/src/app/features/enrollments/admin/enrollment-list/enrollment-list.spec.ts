import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';
import { EnrollmentService } from '../../enrollment.service';
import {
  EnrollmentPagedResult,
  EnrollmentResponse,
} from '../../enrollment.models';
import { EnrollmentListComponent } from './enrollment-list';

describe('EnrollmentListComponent', () => {
  let component: EnrollmentListComponent;
  let fixture: ComponentFixture<EnrollmentListComponent>;
  let enrollmentService: { getEnrollments: ReturnType<typeof vi.fn> };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    enrollmentService = {
      getEnrollments: vi.fn().mockReturnValue(
        of(createPagedResult(createEnrollments(), 12, 2)),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [EnrollmentListComponent],
      providers: [{ provide: EnrollmentService, useValue: enrollmentService }],
    }).compileComponents();

    fixture = TestBed.createComponent(EnrollmentListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load and display enrollment details and pagination totals', () => {
    expect(enrollmentService.getEnrollments).toHaveBeenCalledWith(1, 10);
    expect(component.enrollments()).toHaveLength(2);
    expect(component.totalRecords()).toBe(12);
    expect(component.totalPages()).toBe(2);
    expect(component.isLoading()).toBe(false);

    const pageText = fixture.nativeElement.textContent;
    expect(pageText).toContain('Alex Student');
    expect(pageText).toContain('alex@example.com');
    expect(pageText).toContain('Web Development');
    expect(pageText).toContain('Active');
    expect(pageText).toContain('Cancelled');
    expect(pageText).toContain('Showing 2 of 12 enrollments');
  });

  it('should render active and cancelled status styles', () => {
    const badges: NodeListOf<HTMLElement> =
      fixture.nativeElement.querySelectorAll('.status-badge');

    expect(badges).toHaveLength(2);
    expect(badges[0].classList.contains('active')).toBe(true);
    expect(badges[0].textContent).toContain('Active');
    expect(badges[1].classList.contains('inactive')).toBe(true);
    expect(badges[1].textContent).toContain('Cancelled');
  });

  it('should display an empty state when no enrollments are returned', () => {
    enrollmentService.getEnrollments.mockReturnValue(
      of(createPagedResult([], 0, 0)),
    );

    component.loadEnrollments();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No enrollments found.');
    expect(component.totalRecords()).toBe(0);
    expect(component.enrollments()).toHaveLength(0);
  });

  it('should show a loading state until the request completes', () => {
    const enrollments$ = new Subject<EnrollmentPagedResult>();
    enrollmentService.getEnrollments.mockReturnValue(enrollments$);

    component.loadEnrollments();
    fixture.detectChanges();

    expect(component.isLoading()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Loading enrollments...');

    enrollments$.next(createPagedResult(createEnrollments(), 12, 2));
    fixture.detectChanges();

    expect(component.isLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Alex Student');
  });

  it('should display a load error and retry the request', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    enrollmentService.getEnrollments.mockReturnValue(
      throwError(() => new Error('Offline')),
    );

    component.loadEnrollments();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Unable to load enrollments.');
    expect(component.isLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain(
      'Unable to load enrollments.',
    );

    enrollmentService.getEnrollments.mockReturnValue(
      of(createPagedResult([createEnrollment(3)], 1, 1)),
    );
    fixture.nativeElement.querySelector('.alert button').click();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('');
    expect(component.enrollments()[0].enrollmentId).toBe(3);
    expect(enrollmentService.getEnrollments).toHaveBeenCalledTimes(3);
  });

  it('should navigate between pages without crossing pagination limits', () => {
    component.nextPage();

    expect(component.pageNumber()).toBe(2);
    expect(enrollmentService.getEnrollments).toHaveBeenLastCalledWith(2, 10);
    const callsOnLastPage = enrollmentService.getEnrollments.mock.calls.length;

    component.nextPage();
    expect(component.pageNumber()).toBe(2);
    expect(enrollmentService.getEnrollments).toHaveBeenCalledTimes(callsOnLastPage);

    component.previousPage();
    expect(component.pageNumber()).toBe(1);
    expect(enrollmentService.getEnrollments).toHaveBeenLastCalledWith(1, 10);
    const callsOnFirstPage = enrollmentService.getEnrollments.mock.calls.length;

    component.previousPage();
    expect(component.pageNumber()).toBe(1);
    expect(enrollmentService.getEnrollments).toHaveBeenCalledTimes(callsOnFirstPage);
  });
});

function createEnrollments(): EnrollmentResponse[] {
  return [
    createEnrollment(1, {
      studentName: 'Alex Student',
      studentEmail: 'alex@example.com',
      courseName: 'Web Development',
      status: 0,
    }),
    createEnrollment(2, {
      studentName: 'Taylor Student',
      studentEmail: 'taylor@example.com',
      courseName: 'Data Science',
      status: 1,
    }),
  ];
}

function createEnrollment(
  enrollmentId: number,
  overrides: Partial<EnrollmentResponse> = {},
): EnrollmentResponse {
  return {
    enrollmentId,
    studentId: 10,
    studentName: 'Student Name',
    studentEmail: 'student@example.com',
    courseId: 20,
    courseName: 'Course Name',
    enrolledAt: '2026-11-25T00:00:00Z',
    status: 0,
    ...overrides,
  };
}

function createPagedResult(
  items: EnrollmentResponse[],
  totalRecords = items.length,
  totalPages = 1,
): EnrollmentPagedResult {
  return {
    items,
    pageNumber: 1,
    pageSize: 10,
    totalRecords,
    totalPages,
  };
}
