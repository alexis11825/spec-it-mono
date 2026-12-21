import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CrearResenaPayload {
  productId: number;
  calificacion: number;
  comentario: string;
}

@Injectable({ providedIn: 'root' })
export class ReviewService {
  private baseUrl = environment.apiUrl; // e.g., '/api/v1'
  private http = inject(HttpClient);

  crearResena(payload: CrearResenaPayload): Observable<any> {
    return this.http.post(`${this.baseUrl}/reviews`, payload, { withCredentials: true });
  }

  obtenerPorProducto(productId: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/reviews/product/${productId}`);
  }
}
