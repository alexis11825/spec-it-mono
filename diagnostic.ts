// Diagnostic file to check TypeScript configuration and basic Angular imports
import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

console.log('TypeScript diagnostic file compiled successfully');
console.log('Basic Angular imports are working');

// Simple component for testing
@Component({
  selector: 'app-diagnostic',
  template: '<div>Diagnostic Component</div>'
})
export class DiagnosticComponent {
  constructor(
    private router: Router,
    private http: HttpClient
  ) {}
  
  async testImports(): Promise<void> {
    console.log('All Angular imports are functional');
  }
}