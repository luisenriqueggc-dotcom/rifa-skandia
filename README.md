# Que gire la suerte · Electric Night by Skandia

Rifa para la fiesta de fin de año. Incluye las imágenes del evento, tres vistas web, guardado compartido en Supabase y exportaciones CSV para Excel. El código utiliza Node.js y JavaScript sin dependencias de npm.

| Ruta | Uso |
| --- | --- |
| `/registro` | Comparte esta dirección o su QR en la entrada. Se captura nombre, pulsera y código de acceso. |
| `/pantalla` | Abre esta dirección en el equipo del proyector. Inicia sesión y pulsa **Pantalla completa**. |
| `/control` | Panel privado del anfitrión. Configura premios, administra el registro, ejecuta sorteos y descarga CSV. |

## Publicar en GitHub y Vercel

1. Crea un proyecto en [Supabase](https://supabase.com/dashboard). Desde **SQL Editor → New query**, ejecuta el contenido de `setup.sql` una vez.
2. En **Settings → API Keys**, copia la clave del servidor `sb_secret_…`. En **Connect** o **Settings → Data API** localiza la URL del proyecto, con formato `https://TU-PROYECTO.supabase.co`. Mantén habilitada la Data API.
3. Descomprime el ZIP y coloca el contenido en la raíz de un repositorio nuevo de GitHub. Puedes usar un repositorio privado. Incluye `api/`, `lib/`, `public/`, `package.json`, `setup.sql` y `vercel.json`. Las rutas con imágenes ya están configuradas.
4. En [Vercel](https://vercel.com/new), importa el repositorio. Usa la raíz del repositorio como **Root Directory** y selecciona **Other** si Vercel pide un preset. Deja que `vercel.json` configure la salida estática `public`.
5. Agrega estas variables en **Environment Variables** para **Production**. Si ya habías desplegado, haz **Redeploy** para aplicarlas.

   | Variable | Valor |
   | --- | --- |
   | `SUPABASE_URL` | URL del proyecto de Supabase. |
   | `SUPABASE_SECRET_KEY` | Clave secreta de Supabase, solo para el servidor. |
   | `ADMIN_KEY` | Clave privada y aleatoria de al menos 20 caracteres, para el anfitrión. |
   | `SCREEN_KEY` | Otra clave privada y aleatoria de al menos 20 caracteres, para proyección. |
   | `ENTRY_CODE` | Código de al menos 6 caracteres que el equipo comparte en la entrada. |

6. Abre `https://TU-PROYECTO.vercel.app/registro` desde un teléfono sin sesión de Vercel. Usa esa URL para el QR. Verifica que los otros dos teléfonos o equipos puedan abrir `/control` y `/pantalla` con sus claves.

Las claves se configuran en Vercel. Nunca las subas a GitHub. Para ensayar con datos de prueba en Vercel, usa otro proyecto o una rama de base de datos separada con su propia URL y clave.

## Operación durante la fiesta

1. En recepción, comparte el QR y el código. Cada pulsera representa una participación. `024` y `24` identifican la misma pulsera. El formulario evita sustituir un nombre ya ligado a esa pulsera.
2. En `/control`, captura los nombres de los 16 premios y marca cuál es para el grupo invitado. En **Pulseras del grupo invitado**, captura las pulseras de las personas presentes de tu lista de nueve después de que se registren. Verifica la relación nombre–pulsera en el panel antes de iniciar. Los datos del grupo quedan en el panel.
3. Cierra el registro cuando termine la recepción si ya tienes el padrón final. La proyección muestra las altas conforme llegan. En el vinilo verás todas las participaciones disponibles, abreviadas si hay muchas, y en la franja inferior se turnan los nombres completos. La pantalla nunca muestra números de pulsera.
4. Abre `/pantalla` en el proyector. En `/control`, elige un premio pendiente y pulsa **Anunciar premio**. El segundo clic, **Girar vinilo**, inicia la animación. El servidor elige al azar entre las participaciones elegibles. El nombre y el premio aparecen juntos al terminar el giro.
5. Si la persona está presente, pulsa **Confirmar entrega**. Si se fue, elige **Está ausente · nueva vuelta**, confirma y pulsa **Girar vinilo** otra vez. El sistema excluye de los próximos sorteos tanto a quienes ya ganaron como a quienes fueron marcados ausentes. Si no quedan candidatos para un premio, puedes pausarlo y seguir con otro.
6. Descarga **Registros CSV** y **Resultados CSV** desde el panel. Este último incluye las entregas, las ausencias y el tamaño del grupo elegible por giro. Si Excel no separa las columnas automáticamente, usa **Datos → Desde texto/CSV**, con delimitador coma y codificación UTF-8.

### Premio del grupo invitado

La misma animación se usa en los 16 premios. En el premio invitado aparece **Sorteo entre el grupo invitado**. Las pulseras que corresponden a ese grupo participan únicamente por ese premio. Los otros 15 premios se sortean entre el público general. La proyección no identifica quién forma parte del grupo. Si no asistió ninguna persona del grupo invitado, confirma esa situación en el panel para avanzar con los premios generales. Si falta un invitado que todavía podría llegar, espera a que se registre antes de comenzar.

### Prueba local

Requiere Node.js 22. En la carpeta descomprimida, ejecuta:

```bash
LOCAL_DEMO=1 ADMIN_KEY=demo-anfitrion-2026-cambiar SCREEN_KEY=demo-proyeccion-2026-cambiar ENTRY_CODE=ELECTRIC npm start
```

Abre `http://localhost:3000`. Registra datos ficticios y prueba ambas clases de premio. El modo local guarda el ensayo en `electric-night.state.json` e ignora Supabase. Usa un solo proceso local. El modo de demostración queda desactivado en Vercel. Puedes cambiar `PORT` si 3000 está ocupado.

### Referencias

- [Vercel Functions con Node.js](https://vercel.com/docs/functions/runtimes/node-js)
- [Configuración de proyectos Vercel](https://vercel.com/docs/project-configuration)
- [API REST de Supabase](https://supabase.com/docs/guides/api)
- [Claves secretas de Supabase](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)
