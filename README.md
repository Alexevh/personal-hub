# Personal Hub

Centro de control de aplicaciones personales independientes. Las abre en su propia pestaña y reúne lo que cada una decide publicar: resumen, objetivos y eventos. Sin servidor, cuentas ni conexiones externas.

## Uso

```bash
npm install
npm run dev      # desarrollo
npm test         # lógica, protocolo e importación (Vitest)
npm run build    # biblioteca de integración + tipos + sitio en dist/
npm run e2e      # Chrome real contra dist/; un escenario: npm run e2e -- respaldo
```

En Windows, si Vitest dice «failed to find the runner», la terminal está en `c:\` en minúscula. Entrá de nuevo con `cd C:\...`.

La primera vez aparecen las cinco apps publicadas como accesos directos. **Configuración → Cargar la demostración** agrega dos apps de prueba (código en `public/demo/`) con actividad, misiones y XP. **Quitar la demostración** borra todo eso.

## Publicación en GitHub Pages

1. Crear el repositorio `personal-hub` en la misma cuenta que las otras apps y subir la rama `main`.
2. `.github/workflows/deploy.yml` corre las pruebas, compila y publica `dist/` en la rama `gh-pages`.
3. En el repositorio, Pages tiene que servir `gh-pages` desde la raíz.

Tiene que quedar bajo el **mismo origen** que las demás. Si una app usa un dominio propio, el navegador no le deja compartir datos con el hub, aunque sigue funcionando como acceso directo.

## Documentación

- [Arquitectura y decisiones](docs/ARQUITECTURA.md)
- [Integrar una aplicación](docs/INTEGRACION.md)
