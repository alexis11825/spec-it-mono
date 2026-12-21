@echo off
echo ============================================
echo   E-Commerce Enterprise - Startup Script
echo ============================================
echo.

echo Starting services with Docker Compose...
docker-compose up -d

echo.
echoWaiting for services to start...
timeout /t 10 /nobreak >nul

echo.
echo ============================================
echo   Services Started!
echo ============================================
echo.
echo Frontend:  http://localhost:4200
echo Backend:   http://localhost:3000
echo Swagger:   http://localhost:3000/api/docs
echo Odoo:      http://localhost:8069
echo.
echo To stop services: docker-compose down
echo To view logs:     docker-compose logs -f
echo.
pause
