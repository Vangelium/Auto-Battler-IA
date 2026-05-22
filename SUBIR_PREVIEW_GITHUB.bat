@echo off
setlocal

echo.
echo === Auto-Battle AI - Noegenesis Preview ===
echo Este script sube esta version al repo NUEVO de preview.
echo No empuja nada al repo viejo origin.
echo.

git --version >nul 2>&1
if errorlevel 1 (
  echo ERROR: Git no esta instalado o no esta en PATH.
  pause
  exit /b 1
)

git remote get-url preview >nul 2>&1
if errorlevel 1 (
  git remote add preview https://github.com/Vangelium/Auto-Battle-AI-Noegenesis-Preview.git
) else (
  git remote set-url preview https://github.com/Vangelium/Auto-Battle-AI-Noegenesis-Preview.git
)

echo.
echo Revisando build antes de subir...
call npm run lint
if errorlevel 1 (
  echo.
  echo ERROR: npm run lint fallo. No se subira el preview.
  pause
  exit /b 1
)

call npm run build
if errorlevel 1 (
  echo.
  echo ERROR: npm run build fallo. No se subira el preview.
  pause
  exit /b 1
)

echo.
echo Preparando snapshot para GitHub...
git add -A

git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Noegenesis mobile preview snapshot"
) else (
  echo No hay cambios nuevos para commit.
)

echo.
echo Subiendo SOLO al repo nuevo preview...
git push -u preview HEAD:main
if errorlevel 1 (
  echo.
  echo ERROR: No se pudo subir a GitHub.
  echo Si pide login, inicia sesion en GitHub o usa GitHub Desktop.
  pause
  exit /b 1
)

echo.
echo Listo. Preview subido a:
echo https://github.com/Vangelium/Auto-Battle-AI-Noegenesis-Preview
echo.
pause
