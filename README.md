# Ensayo

Práctica de piano en el navegador. Las notas suenan con síntesis del Web Audio API: no hay archivos de audio. Trae tres fragmentos pedagógicos del rock argentino, los parte en niveles y compara lo que tocás en el teclado en pantalla con la referencia.

El reconocimiento por micrófono es experimental.

## Carpetas

- `src/songs` carga `data/songs.json` y guarda la biblioteca en el navegador.
- `src/editor` valida el JSON y deja editar el tema.
- `src/levels` arma cuatro pasos: notas sueltas, intervalos, frases cortas y el fragmento completo.
- `src/practice` es la práctica: teclado en pantalla, referencia, aciertos y fallos.
- `src/audio-recognition` es el módulo experimental de micrófono y afinación.
- `data/songs.json` tiene los tres fragmentos de ejemplo.

## Formato

Un tema es un objeto. `data/songs.json` es una lista de temas.

```json
{
  "id": "de-musica-ligera",
  "title": "De Música Ligera",
  "artist": "Soda Stereo",
  "bpm": 96,
  "label": "Fragmento pedagógico simplificado",
  "notes": [
    { "pitch": "A4", "startBeat": 0, "durationBeats": 1 }
  ]
}
```

`pitch` va de C3 a C6, con sostenidos o bemoles (`A#4`, `Bb4`). `startBeat` es el inicio en tiempos, desde 0. `durationBeats` es la duración, mayor que 0. `bpm` es el tempo, entre 40 y 240. `label` es opcional. Los tres temas de ejemplo son fragmentos cortos y simplificados, no transcripciones, y no incluyen letra.

## Cómo correrla

```bash
npm install
npm run dev
```

Vite queda en el puerto 4287 y escucha en la red (`host: true`). En la computadora abrí la URL local que imprime la terminal. Desde un teléfono en la misma Wi-Fi, abrí la URL de Network, por ejemplo `http://192.168.1.20:4287`.

La interfaz está hecha para el navegador del teléfono: se puede usar alrededor de 390 px de ancho, el teclado se toca con el dedo y los controles no dependen de pasar el mouse.

`npm test` revisa el formato, los niveles y que el detector afine un tono sintético. `npm run build` genera `dist/`.

## Micrófono experimental

`src/audio-recognition` usa `getUserMedia`, un `AnalyserNode` y YIN (de Cheveigné y Kawahara, 2002) para estimar una sola altura. Muestra la nota más cercana y los cents: bemol, afinado o sostenido.

No lee acordes. Se confunde con el ruido, las notas flojas y un fundamental débil, y el análisis llega con demora. Si la guía suena por el parlante, el micrófono puede tomarla como si la hubieras tocado: conviene usar auriculares.

En el teléfono el micrófono solo funciona si la página es HTTPS o localhost. Abrir la app por la IP de la red con `http://` alcanza para el teclado, no para el micrófono.

La práctica no depende del micrófono. Con el teclado en pantalla alcanza.
