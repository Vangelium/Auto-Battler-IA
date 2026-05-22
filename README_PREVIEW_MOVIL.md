# Preview movil / Vercel

Este proyecto esta preparado para subirse al repo nuevo:

https://github.com/Vangelium/Auto-Battle-AI-Noegenesis-Preview

## Subir a GitHub

Ejecuta en Windows:

```bat
SUBIR_PREVIEW_GITHUB.bat
```

El script:

- no empuja al repo viejo `origin`
- configura un remoto separado llamado `preview`
- ejecuta `npm run lint`
- ejecuta `npm run build`
- crea un commit snapshot
- sube esta version a `preview/main`

## Conectar con Vercel

En Vercel:

1. Add New Project
2. Importar `Vangelium/Auto-Battle-AI-Noegenesis-Preview`
3. Framework: Vite
4. Build Command: `npm run build`
5. Output Directory: `dist`

El archivo `vercel.json` ya deja configurado el fallback para que la app abra correctamente.

## Probar en celular

Cuando Vercel entregue la URL publica, abre esa URL desde el celular.

Despues se puede convertir en PWA para instalarla desde "Agregar a pantalla de inicio".
