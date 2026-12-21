import { TestBed } from '@angular/core/testing';
import { AdminDashboardComponent } from './admin-dashboard.component';
import { SeoService } from '../../core/services/seo.service';
import { PLATFORM_ID } from '@angular/core';
import { TranslationService } from '../../core/i18n';

describe('AdminDashboardComponent', () => {
  let component: AdminDashboardComponent;
  let seoMock: { set: jest.Mock };
  let translationMock: { translate: jest.Mock };

  beforeEach(() => {
    seoMock = { set: jest.fn() };
    translationMock = { translate: jest.fn((key: string) => key) };

    TestBed.configureTestingModule({
      providers: [
        AdminDashboardComponent,
        { provide: SeoService, useValue: seoMock },
        { provide: TranslationService, useValue: translationMock },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    component = TestBed.inject(AdminDashboardComponent);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe crearse', () => {
    expect(component).toBeTruthy();
  });

  it('debe llamar SeoService.set con título de admin', () => {
    expect(seoMock.set).toHaveBeenCalledWith({
      title: 'admin.dashboard.title',
      description: 'Gestión del comercio electrónico.',
    });
  });
});
