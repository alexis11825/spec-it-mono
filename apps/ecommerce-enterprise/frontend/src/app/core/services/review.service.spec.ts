import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ReviewService, CrearResenaPayload } from './review.service';

describe('ReviewService', () => {
  let service: ReviewService;
  let httpMock: { post: jest.Mock; get: jest.Mock };

  const mockPayload: CrearResenaPayload = {
    productId: 1,
    calificacion: 5,
    comentario: 'Excelente producto',
  };

  beforeEach(() => {
    httpMock = {
      post: jest.fn(),
      get: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        ReviewService,
        { provide: HttpClient, useValue: httpMock },
      ],
    });

    service = TestBed.inject(ReviewService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('crearResena', () => {
    it('debe enviar POST a /reviews con el payload', () => {
      const mockResponse = { id: 1, ...mockPayload };
      httpMock.post.mockReturnValue(of(mockResponse));

      service.crearResena(mockPayload).subscribe((res) => {
        expect(res).toEqual(mockResponse);
      });

      expect(httpMock.post).toHaveBeenCalledWith(
        expect.stringContaining('/reviews'),
        mockPayload,
        { withCredentials: true },
      );
    });

    it('debe propagar error si el POST falla', (done) => {
      httpMock.post.mockReturnValue(throwError(() => new Error('Server error')));

      service.crearResena(mockPayload).subscribe({
        error: (err) => {
          expect(err).toBeTruthy();
          done();
        },
      });
    });
  });

  describe('obtenerPorProducto', () => {
    it('debe enviar GET a /reviews/product/:productId', () => {
      const mockReviews = [
        { id: 1, calificacion: 4, comentario: 'Bueno' },
        { id: 2, calificacion: 5, comentario: 'Excelente' },
      ];
      httpMock.get.mockReturnValue(of(mockReviews));

      service.obtenerPorProducto(1).subscribe((res) => {
        expect(res).toEqual(mockReviews);
      });

      expect(httpMock.get).toHaveBeenCalledWith(
        expect.stringContaining('/reviews/product/1'),
      );
    });

    it('debe devolver array vacío si no hay reseñas', () => {
      httpMock.get.mockReturnValue(of([]));

      service.obtenerPorProducto(999).subscribe((res) => {
        expect(res).toEqual([]);
      });
    });
  });
});
