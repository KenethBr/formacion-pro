/**
 * @file Punto de entrada principal del frontend de FormaciónPro.
 * Monta la aplicación React en el nodo `#root` bajo `StrictMode` y carga la hoja de estilos global.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/theme.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
