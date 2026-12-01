/**
 * =========================================================================================
 * PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
 * Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
 * 
 * Memoria / Trabajo de Título:
 * Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
 * Profesor Guía: Dr. Marcos Lévano
 * 
 * Módulo: Enrutador Principal de la Aplicación SPA / PWA (App.jsx)
 * Descripción: Define las rutas declarativas protegidas con validación de tokens JWT
 *              y la navegación principal para entrenadores de atletismo escolar.
 * =========================================================================================
 */

import { lazy, Suspense } from 'react';
import { HashRouter as BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard.jsx';
import Athletes from './pages/Athletes.jsx';
import Sessions from './pages/Sessions.jsx';
import Planning from './pages/Planning.jsx';
import SupportPriority from './pages/SupportPriority.jsx';
// Páginas pesadas y de uso puntual: se cargan al entrar (ADR-026).
const Compare = lazy(() => import('./pages/Compare.jsx'));
import Drills from './pages/Drills.jsx';
import Reports from './pages/Reports.jsx';
import AthletePortal from './pages/AthletePortal.jsx';
import Settings from './pages/Settings.jsx';
import Login from './pages/Login.jsx';
const LiveCapture = lazy(() => import('./pages/LiveCapture.jsx'));
import UploadVideo from './pages/UploadVideo.jsx';
import MyEvolution from './pages/MyEvolution.jsx';
import SessionReviews from './pages/SessionReviews.jsx';
import Collaboration from './pages/Collaboration.jsx';
import Clubs from './pages/Clubs.jsx';
const InformeSesion = lazy(() => import('./pages/InformeSesion.jsx'));
const Calendario = lazy(() => import('./pages/Calendario.jsx'));
const Privacidad = lazy(() => import('./pages/Privacidad.jsx'));
const Recuperar = lazy(() => import('./pages/RecuperarAcceso.jsx').then(m => ({ default: m.Recuperar })));
const Restablecer = lazy(() => import('./pages/RecuperarAcceso.jsx').then(m => ({ default: m.Restablecer })));
const Servidor = lazy(() => import('./pages/AppAndroid.jsx').then(m => ({ default: m.Servidor })));
const DescargarApp = lazy(() => import('./pages/AppAndroid.jsx').then(m => ({ default: m.DescargarApp })));

/**
 * Componente de orden superior que restringe el acceso a usuarios autenticados y con rol autorizado
 */
function ProtectedRoute({ children, allowedRoles }) {
  const token = localStorage.getItem('metahub_token');
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  
  if (allowedRoles && allowedRoles.length > 0) {
    let user = null;
    try {
      const raw = localStorage.getItem('metahub_user');
      if (raw) user = JSON.parse(raw);
    } catch (e) {}

    const role = user?.role || 'entrenador';
    if (!allowedRoles.includes(role)) {
      return <Navigate to={role === 'atleta' ? '/portal' : '/'} replace />;
    }
  }

  return children;
}

/**
 * Componente que redirige al panel principal si el usuario ya cuenta con sesión activa
 */
function PublicAuthRoute({ children }) {
  const token = localStorage.getItem('metahub_token');
  if (token) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function HomeRoute() {
  let user = null;
  try {
    const raw = localStorage.getItem('metahub_user');
    if (raw) user = JSON.parse(raw);
  } catch (e) {
    // Ignore error
  }
  if (user?.role === 'atleta') {
    return <AthletePortal />;
  }
  return <Dashboard />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="mh-route-loading" role="status" aria-busy="true"><span className="mh-spinner" aria-hidden="true"/><span className="mh-visually-hidden">Cargando…</span></div>}>
      <Routes>
        <Route path="/capture-lab" element={<ProtectedRoute allowedRoles={['entrenador']}><LiveCapture /></ProtectedRoute>} />
        <Route path="/reviews" element={<ProtectedRoute allowedRoles={['atleta','entrenador']}><SessionReviews /></ProtectedRoute>} />
        <Route path="/upload" element={<ProtectedRoute allowedRoles={['atleta','entrenador']}><UploadVideo /></ProtectedRoute>} />
        <Route path="/evolution" element={<ProtectedRoute allowedRoles={['atleta']}><MyEvolution /></ProtectedRoute>} />
        <Route path="/informe" element={<ProtectedRoute allowedRoles={['atleta','entrenador']}><InformeSesion /></ProtectedRoute>} />
        <Route path="/clubs" element={<ProtectedRoute allowedRoles={['entrenador']}><Clubs /></ProtectedRoute>} />
        <Route path="/collaboration" element={<ProtectedRoute allowedRoles={['atleta', 'entrenador']}><Collaboration /></ProtectedRoute>} />
        {/* Pública: se puede leer antes de crear una cuenta o de firmar el consentimiento. */}
        <Route path="/privacidad" element={<Privacidad />} />
        {/* Recuperar el acceso (ADR-039): públicas, sin sesión. */}
        <Route path="/recuperar" element={<Recuperar />} />
        <Route path="/restablecer" element={<Restablecer />} />
        {/* App Android sin Play Store (ADR-041): servidor de la app y descarga del APK. */}
        <Route path="/servidor" element={<Servidor />} />
        <Route path="/app-android" element={<DescargarApp />} />
        <Route
          path="/login"
          element={
            <PublicAuthRoute>
              <Login />
            </PublicAuthRoute>
          }
        />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <HomeRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="/athletes"
          element={
            <ProtectedRoute allowedRoles={['entrenador']}>
              <Athletes />
            </ProtectedRoute>
          }
        />
        <Route
          path="/sessions"
          element={
            <ProtectedRoute allowedRoles={['entrenador']}>
              <Sessions />
            </ProtectedRoute>
          }
        />
        <Route
          path="/calendar"
          element={
            <ProtectedRoute allowedRoles={['atleta', 'entrenador']}>
              <Calendario />
            </ProtectedRoute>
          }
        />
        <Route
          path="/priority"
          element={
            <ProtectedRoute allowedRoles={['entrenador']}>
              <SupportPriority />
            </ProtectedRoute>
          }
        />
        <Route
          path="/compare"
          element={
            <ProtectedRoute allowedRoles={['atleta', 'entrenador']}>
              <Compare />
            </ProtectedRoute>
          }
        />
        <Route
          path="/drills"
          element={
            <ProtectedRoute allowedRoles={['atleta', 'entrenador']}>
              <Drills />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute allowedRoles={['entrenador']}>
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal"
          element={
            <ProtectedRoute allowedRoles={['atleta', 'entrenador']}>
              <AthletePortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute allowedRoles={['atleta', 'entrenador']}>
              <Settings />
            </ProtectedRoute>
          }
        />
        <Route
          path="/capture"
          element={
            <ProtectedRoute allowedRoles={['entrenador']}>
              <UploadVideo />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

