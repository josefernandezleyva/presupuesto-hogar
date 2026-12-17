// ÚNICA fuente de la versión de la app. Es lo único que se cambia al publicar.
// La leen: la pantalla (Más y Ajustes), el index.html y el service worker (importScripts):
// al cambiar este número, el celular descarga la versión nueva sola.
// Script clásico (no módulo) para que el service worker también pueda cargarlo.
globalThis.APP_VERSION = '3.10.0';
