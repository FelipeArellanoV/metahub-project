/**
 * =========================================================================================
 * PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
 * Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
 * 
 * Memoria / Trabajo de Título:
 * Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
 * Profesor Guía: Dr. Marcos Lévano
 * 
 * Módulo: Punto de Entrada de Renderizado React (main.jsx)
 * Descripción: Monta la aplicación SPA en el nodo DOM raíz con React 18 Concurrent Root.
 * =========================================================================================
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { esAppNativa, instalarConexion, servidor } from './services/conexion.js';
// Dirección del servidor y renovación de la sesión para todas las llamadas a /api (ADR-040).
instalarConexion();
// App Android (ADR-041): sin servidor configurado, lo primero es elegirlo.
if (esAppNativa() && !servidor() && !String(window.location.hash).startsWith('#/servidor')) window.location.hash = '#/servidor';
import './styles.css';
import './professional-theme.css';
import './motion.css';
import './motion-ui.css';
import './sport-theme.css';
import './ipt-report.css';
import './analisis-detalle.css';

import {ThemeProvider} from './components/Theme.jsx';
import {MotionProvider} from './components/Motion.jsx';
import './hooks/useInstallPrompt.js'; // registra el aviso de instalación de la PWA desde que carga la app

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary detectó un error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 28, color: '#0f172a', fontFamily: 'system-ui, -apple-system, sans-serif', maxWidth: 640, margin: '40px auto', background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 10px 25px rgba(0,0,0,0.06)' }}>
          <h2 style={{ color: '#ef4444', margin: '0 0 10px', fontSize: 18 }}>Aviso de Interfaz</h2>
          <p style={{ fontSize: 13, color: '#475569', margin: '0 0 14px' }}>
            Se detectó una interrupción en el renderizado del componente:
          </p>
          <pre style={{ background: '#0f172a', color: '#f8fafc', padding: 14, borderRadius: 10, overflowX: 'auto', fontSize: 12, lineHeight: 1.5 }}>
            {'Ocurrió un error inesperado en esta vista. Recarga la página o vuelve al inicio.'}
          </pre>
          {/* Detalle técnico para el soporte (sin datos personales: solo el error y la pantalla). En el celular no hay
              consola, así que se muestra aquí para poder enviarlo en una captura. */}
          <p style={{ fontSize: 11, color: '#64748b', margin: '10px 0 0', wordBreak: 'break-word' }}>
            Detalle para soporte: {String(this.state.error?.message || this.state.error).slice(0, 300)}
            {' · pantalla '}{(window.location.hash || '#/').split('?')[0]}
          </p>
          <div style={{ marginTop: 20, display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={() => { window.location.reload(); }}
              style={{ padding: '10px 18px', background: '#0284c7', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}
            >
              Recargar página
            </button>
            <button
              type="button"
              onClick={() => { window.location.hash = '#/'; window.location.reload(); }}
              style={{ padding: '10px 18px', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}
            >
              Ir al Inicio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// PWA: el service worker solo se registra en la compilación de producción
// (en desarrollo interferiría con la recarga en caliente de Vite). En la app Android los archivos ya vienen
// dentro del APK, así que no se registra (ADR-041).
if (import.meta.env.PROD && 'serviceWorker' in navigator && !esAppNativa()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(err => console.warn('No se pudo registrar el service worker:', err));
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider><MotionProvider><App /></MotionProvider></ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
