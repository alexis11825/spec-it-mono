// Script para diagnosticar problemas con el token JWT
import * as jwt from 'jsonwebtoken';

// Lee el token de sessionStorage o localStorage (esto se ejecutaría en el navegador)
function diagnoseToken() {
  // Obtener el token JWT
  const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
  
  if (!token) {
    console.log('No se encontró token JWT en el almacenamiento');
    return;
  }
  
  console.log('Token encontrado:', token);
  
  // Decodificar el token sin verificar la firma para ver su contenido
  try {
    const decoded = jwt.decode(token, { complete: true });
    console.log('Payload del token:', decoded);
    
    if (decoded && decoded.payload) {
      console.log('ID de usuario (sub):', decoded.payload.sub);
      console.log('Email:', decoded.payload.email);
      console.log('Rol ID:', decoded.payload.roleId);
      console.log('Tiempo de expiración (exp):', new Date(decoded.payload.exp * 1000));
      console.log('¿Está expirado?', decoded.payload.exp < Date.now() / 1000);
    }
  } catch (error) {
    console.error('Error al decodificar el token:', error);
  }
}

// Ejecutar el diagnóstico
diagnoseToken();