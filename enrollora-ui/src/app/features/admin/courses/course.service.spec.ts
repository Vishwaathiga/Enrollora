import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CoursePagedResult,
  CourseResponse,
  SaveCourseRequest,
} from './course.models';
import { CourseService } from './course.service';

describe('CourseService', () => {
  let service: CourseService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(CourseService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('should retrieve courses with default pagination parameters', () => {
    let response: CoursePagedResult | undefined;

    service.getCourses().subscribe((result) => {
      response = result;
    });

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses'),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('pageNumber')).toBe('1');
    expect(request.request.params.get('pageSize')).toBe('10');

    const result = createPagedResult([]);
    request.flush(result);
    expect(response).toEqual(result);
  });

  it('should include all provided course filters, including false and zero values', () => {
    service.getCourses(2, 5, {
      search: 'Angular',
      isActive: false,
      availability: 'open',
      minFees: 0,
      maxFees: 2500,
      minCapacity: 0,
      maxCapacity: 30,
    }).subscribe();

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses'),
    );
    expect(request.request.params.get('pageNumber')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('5');
    expect(request.request.params.get('search')).toBe('Angular');
    expect(request.request.params.get('isActive')).toBe('false');
    expect(request.request.params.get('availability')).toBe('open');
    expect(request.request.params.get('minFees')).toBe('0');
    expect(request.request.params.get('maxFees')).toBe('2500');
    expect(request.request.params.get('minCapacity')).toBe('0');
    expect(request.request.params.get('maxCapacity')).toBe('30');
    request.flush(createPagedResult([]));
  });

  it('should omit empty and null filter values', () => {
    service.getCourses(1, 10, {
      search: '',
      isActive: null,
      availability: '',
      minFees: null,
      maxFees: null,
      minCapacity: null,
      maxCapacity: null,
    }).subscribe();

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses'),
    );
    expect(request.request.params.keys()).toEqual(['pageNumber', 'pageSize']);
    request.flush(createPagedResult([]));
  });

  it('should omit filter values that are undefined', () => {
    service.getCourses(1, 10, {}).subscribe();

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses'),
    );
    expect(request.request.params.keys()).toEqual(['pageNumber', 'pageSize']);
    request.flush(createPagedResult([]));
  });

  it('should retrieve a course by id', () => {
    const course = createCourse();
    let response: CourseResponse | undefined;

    service.getCourseById(7).subscribe((result) => {
      response = result;
    });

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses/7'),
    );
    expect(request.request.method).toBe('GET');
    request.flush(course);
    expect(response).toEqual(course);
  });

  it('should create a course with the supplied request body', () => {
    const body = createSaveRequest();

    service.createCourse(body).subscribe();

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses'),
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush(createCourse());
  });

  it('should update a course with the supplied id and request body', () => {
    const body = createSaveRequest({ courseName: 'Updated Course' });

    service.updateCourse(7, body).subscribe();

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses/7'),
    );
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(body);
    request.flush(createCourse({ courseName: 'Updated Course' }));
  });

  it('should deactivate a course by id', () => {
    let response: { message: string } | undefined;

    service.deactivateCourse(7).subscribe((result) => {
      response = result;
    });

    const request = httpTestingController.expectOne(
      (req) => req.url.endsWith('/courses/7'),
    );
    expect(request.request.method).toBe('DELETE');
    request.flush({ message: 'Course deactivated.' });
    expect(response).toEqual({ message: 'Course deactivated.' });
  });
});

function createCourse(
  overrides: Partial<CourseResponse> = {},
): CourseResponse {
  return {
    courseId: 7,
    courseName: 'Angular Basics',
    duration: '6 Months',
    fees: 1000,
    capacity: 20,
    enrolledCount: 5,
    availableSeats: 15,
    isActive: true,
    ...overrides,
  };
}

function createPagedResult(items: CourseResponse[]): CoursePagedResult {
  return {
    items,
    pageNumber: 1,
    pageSize: 10,
    totalRecords: items.length,
    totalPages: items.length ? 1 : 0,
  };
}

function createSaveRequest(
  overrides: Partial<SaveCourseRequest> = {},
): SaveCourseRequest {
  return {
    courseName: 'Angular Basics',
    duration: '6 Months',
    fees: 1000,
    capacity: 20,
    isActive: true,
    ...overrides,
  };
}
