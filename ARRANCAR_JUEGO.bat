@echo off
cd /d "%~dp0"
echo Iniciando AutoBattler IA...
echo.
echo Se abrira el navegador en http://localhost:3001/
echo Deja esta ventana abierta mientras juegas.
echo.
start "" "http://localhost:3001/"
npm run dev
pause
