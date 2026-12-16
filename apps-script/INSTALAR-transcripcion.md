# Instalar la transcripción de voz (app 3.9)

Tiempo: unos 10 minutos. Solo lo hace el dueño de la hoja «Presupuesto del hogar». No se toca `Code.gs`.

## 1. Crear la clave de Gemini
1. Entra a https://aistudio.google.com/apikey con tu cuenta de Google.
2. «Crear clave de API» y cópiala. Plan gratuito: sin costo, pero Google puede usar el contenido para mejorar sus productos.
3. No la pegues en la hoja, en la app ni en un chat.

## 2. Pegar el archivo
1. Abre la hoja › **Extensiones › Apps Script**.
2. A la izquierda, **+ › Secuencia de comandos** y nómbralo `Transcribir`.
3. Borra lo que trae y pega todo el contenido de `Transcribir.gs`. Guarda (ícono de disquete).
4. Comprueba que `Transcribir` aparece **debajo** de `Code` en la lista de archivos.

## 3. Guardar la clave
1. **Configuración del proyecto** (engranaje, a la izquierda) › **Propiedades de la secuencia de comandos** › **Agregar propiedad**.
2. Propiedad: `GEMINI_API_KEY`. Valor: la clave del paso 1. **Guardar**.

## 4. Probar y autorizar
1. Vuelve al editor, abre `Transcribir`, elige la función **probarTranscripcion** en la barra superior y toca **▶ Ejecutar**.
2. Si Google pide permisos («conectarse a un servicio externo»), acéptalos con tu cuenta.
3. En «Registro de ejecución» deben salir tres líneas con **OK**:
   - `OK  envoltorio activo`
   - `OK  clave GEMINI_API_KEY presente`
   - `OK  Gemini responde`
   Si alguna dice ERROR, mándame esa línea.

## 5. Publicar la nueva versión (misma URL)
1. **Implementar › Gestionar implementaciones**.
2. En la implementación de **Aplicación web** que ya usas, toca el lápiz (Editar).
3. En **Versión** elige **Nueva versión** › **Implementar**.
4. La URL `/exec` no cambia: la app sigue conectada igual.

## Qué hace y qué no
- Agrega solo la acción `transcribir`. Sincronización, fotos y avisos siguen pasando por tu `Code.gs` sin cambios.
- Comprueba el código del hogar con tu propio `Code.gs` antes de usar la clave.
- Límite: 80 dictados por día para todo el hogar y 30 segundos por audio.
- El audio va a Gemini (Google) y no se guarda en la hoja ni en Drive.
- Para quitarlo: borra el archivo `Transcribir` y publica una nueva versión. La app vuelve sola al dictado del teclado.
