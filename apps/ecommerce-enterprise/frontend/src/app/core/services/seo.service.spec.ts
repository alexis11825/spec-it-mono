import { TestBed } from '@angular/core/testing';
import { SeoService } from './seo.service';
import { Title, Meta } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { NavigationEnd } from '@angular/router';

describe('SeoService', () => {
  let service: SeoService;
  let titleService: Title;
  let metaService: Meta;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SeoService,
        Title,
        Meta,
        { provide: Router, useValue: { events: new Subject(), url: '/catalog' } },
      ],
    });

    service = TestBed.inject(SeoService);
    titleService = TestBed.inject(Title);
    metaService = TestBed.inject(Meta);
  });

  it('debe establecer el título de la página', () => {
    service.set({ title: 'Catálogo' });
    expect(titleService.getTitle()).toBe('Catálogo — E-Commerce Enterprise');
  });

  it('debe usar el título por defecto si no se proporciona', () => {
    service.set({ title: '' });
    expect(titleService.getTitle()).toBe('E-Commerce Enterprise');
  });

  it('debe establecer la meta descripción', () => {
    service.set({ title: 'Test', description: 'Mi descripción' });
    const tag = metaService.getTag('name="description"');
    expect(tag?.content).toBe('Mi descripción');
  });

  it('debe establecer propiedades og:title y og:description', () => {
    service.set({ title: 'Producto X', description: 'Detalle del producto' });
    const ogTitle = metaService.getTag('property="og:title"');
    const ogDesc = metaService.getTag('property="og:description"');
    expect(ogTitle?.content).toContain('Producto X');
    expect(ogDesc?.content).toBe('Detalle del producto');
  });

  it('debe establecer og:image si se proporciona', () => {
    service.set({ title: 'Test', image: 'https://example.com/img.jpg' });
    const ogImage = metaService.getTag('property="og:image"');
    expect(ogImage?.content).toBe('https://example.com/img.jpg');
  });
});
