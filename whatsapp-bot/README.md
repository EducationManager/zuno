# 🤖 Bot de WhatsApp con Baileys

## Requisitos
- [Node.js 18 o superior](https://nodejs.org) (recomendado LTS)

## Instalación (Windows / PC)
1. Descomprime el zip.
2. Abre una terminal dentro de la carpeta y ejecuta:
   ```
   npm install
   npm start
   ```
   (En Windows también puedes hacer doble clic en `iniciar.bat`.)
3. Escanea el **QR** que aparece en la terminal desde
   WhatsApp > Dispositivos vinculados > Vincular dispositivo.

### Conectar con código en vez de QR
En `config.js` pon tu número en `pairingNumber` (ej: `'595981123456'`, sin +).
Al iniciar se mostrará un código para ingresar en
WhatsApp > Dispositivos vinculados > Vincular con número de teléfono.

## Configuración
Edita `config.js`: prefijo, nombre y número(s) del dueño.

## Comandos incluidos (prefijo `/`)
| Comando | Descripción |
|---|---|
| /menu | Lista de comandos |
| /ping | Prueba de respuesta |
| /hola | Saludo con mención |
| /dado | Lanza un dado |
| /eco texto | Repite el texto |
| /todos texto | Menciona a todos (grupo, dueño) |

## Comandos de Geometry Dash (GDBrowser)
| Comando | Qué hace |
|---|---|
| `/search gd-level: NOMBRE` | Busca un nivel: creador, IDs, dificultad (con imagen), estrellas, descargas, likes, canción, etc. |
| `/search gd-levels: NOMBRE` | Lista de hasta 10 resultados con sus IDs |
| `/search gd-id: ID` | Nivel por ID |
| `/search gd-creator: USUARIO` | Perfil del creador/jugador (IDs, estrellas, demons, CP, redes) |
| `/search gd-song: ID` | Info de una canción |
| `/download soundtrack:ID` | Descarga y envía la canción como audio |

Alias: `/buscar`, `/descargar`, `/dl`. Código en `lib/gd.js`, `commands/search.js` y `commands/download.js`.

## Crear un comando nuevo
Crea `commands/micomando.js`:
```js
export default {
  name: 'micomando',
  aliases: ['mc'],
  description: 'Lo que hace',
  // ownerOnly: true, groupOnly: true,
  async run({ sock, msg, from, args, text, reply }) {
    await reply('¡Funciona!');
  }
};
```
Se carga automáticamente al reiniciar.

## Notas
- La sesión se guarda en `./session`. Bórrala para vincular otro número.
- Usa el bot con responsabilidad: el uso de bots no oficiales puede llevar a bloqueos de WhatsApp.
