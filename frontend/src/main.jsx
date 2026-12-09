import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './estilos/index.css';
import { App } from './App.jsx';

const contenedorRaiz = document.getElementById('root');

if (contenedorRaiz) {
  createRoot(contenedorRaiz).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
