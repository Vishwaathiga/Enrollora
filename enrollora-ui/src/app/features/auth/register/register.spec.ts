import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { RegisterStudentRequest } from '../../../core/auth/auth.models';
import { Register } from './register';

describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>;
  let authService: { register: ReturnType<typeof vi.fn> };
  let router: Router;

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  beforeEach(async () => {
    authService = {
      register: vi.fn().mockReturnValue(of({ message: 'Account created.' })),
    };

    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [
        { provide: AuthService, useValue: authService },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Register);
    component = fixture.componentInstance;
    component.registerRequest = createValidRequest();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockReturnValue(Promise.resolve(true));
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show validation messages for empty required fields', async () => {
    ['name', 'email', 'password', 'department', 'age', 'cgpa'].forEach((name) => {
      setInputValue(name, '');
      blurInput(name);
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const formText = getFormText();
    expect(formText).toContain('Full name is required.');
    expect(formText).toContain('Email is required.');
    expect(formText).toContain('Password is required.');
    expect(formText).toContain('Department is required.');
    expect(formText).toContain('Age is required.');
    expect(formText).toContain('CGPA is required.');
    expect(getSubmitButton().disabled).toBe(true);
  });

  it('should show an error for an invalid email address', async () => {
    setInputValue('email', 'invalid-email');
    blurInput('email');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(getFormText()).toContain('Enter a valid email address.');
    expect(getSubmitButton().disabled).toBe(true);
  });

  it('should show validation messages for password, age, and CGPA ranges', async () => {
    setInputValue('password', 'short');
    blurInput('password');
    setInputValue('age', '16');
    blurInput('age');
    setInputValue('cgpa', '10.1');
    blurInput('cgpa');
    fixture.detectChanges();
    await fixture.whenStable();

    const formText = getFormText();
    expect(formText).toContain('Password must contain at least 8 characters.');
    expect(formText).toContain('Age must be between 17 and 60.');
    expect(formText).toContain('CGPA must be between 0 and 10.');
    expect(getSubmitButton().disabled).toBe(true);
  });

  it('should show range errors for ages above 60 and CGPA below 0', async () => {
    setInputValue('age', '61');
    blurInput('age');
    setInputValue('cgpa', '-0.1');
    blurInput('cgpa');
    fixture.detectChanges();
    await fixture.whenStable();

    const formText = getFormText();
    expect(formText).toContain('Age must be between 17 and 60.');
    expect(formText).toContain('CGPA must be between 0 and 10.');
  });

  it('should show the registering state while the request is pending', () => {
    authService.register.mockReturnValue(new Subject<{ message: string }>());

    component.onRegister();
    fixture.detectChanges();

    expect(getSubmitButton().disabled).toBe(true);
    expect(getSubmitButton().textContent).toContain('Registering...');
  });

  it('should submit valid registration details and show success', async () => {
    vi.useFakeTimers();

    component.onRegister();
    fixture.detectChanges();

    expect(authService.register).toHaveBeenCalledWith(component.registerRequest);
    expect(component.successMessage()).toContain('Registration successful!');
    expect(fixture.nativeElement.querySelector('.alert-success').textContent)
      .toContain('Registration successful!');
    expect(component.errorMessage()).toBe('');
    expect(component.isLoading()).toBe(false);
    expect(router.navigate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(4000);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('should display the API error detail when registration fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    authService.register.mockReturnValue(
      throwError(() => ({ error: { detail: 'Email is already registered.' } })),
    );

    component.onRegister();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Email is already registered.');
    expect(fixture.nativeElement.querySelector('.alert-danger').textContent)
      .toContain('Email is already registered.');
    expect(component.isLoading()).toBe(false);
  });

  it('should display the API error message when detail is unavailable', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    authService.register.mockReturnValue(
      throwError(() => ({ error: { message: 'Registration is unavailable.' } })),
    );

    component.onRegister();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Registration is unavailable.');
    expect(fixture.nativeElement.querySelector('.alert-danger').textContent)
      .toContain('Registration is unavailable.');
    expect(component.isLoading()).toBe(false);
  });

  it('should display a fallback message when the API provides no error message', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    authService.register.mockReturnValue(
      throwError(() => new Error('Offline')),
    );

    component.onRegister();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe(
      'Registration failed. Please try again.',
    );
    expect(fixture.nativeElement.querySelector('.alert-danger').textContent)
      .toContain('Registration failed. Please try again.');
    expect(component.isLoading()).toBe(false);
  });

  function setInputValue(name: string, value: string): void {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      `input[name="${name}"]`,
    );
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function blurInput(name: string): void {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      `input[name="${name}"]`,
    );
    input.dispatchEvent(new Event('blur'));
  }

  function getSubmitButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button[type="submit"]');
  }

  function getFormText(): string {
    return fixture.nativeElement.querySelector('form').textContent;
  }
});

function createValidRequest(): RegisterStudentRequest {
  return {
    name: 'Taylor Student',
    email: 'taylor@example.com',
    password: 'password123',
    department: 'Engineering',
    age: 20,
    cgpa: 3.5,
  };
}
