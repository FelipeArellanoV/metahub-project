import {
  Activity,
  Flag,
  Flame,
  Medal,
  Repeat,
  Rocket,
  Scale,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Upload
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout, PageHeader } from '../components/UI.jsx';
import api from '../services/api.js';
import { Skeleton, cardVariants, motion } from '../components/Motion.jsx';
import { resumenDeAnalisis, seguimientoDeFallas } from '../services/analisisSesion.js';
import { bandaDeEdad, dosisPara, ejerciciosParaHallazgos, sinCorreccionPorSentido } from '../services/catalogoEjercicios.js';
import { EvolucionIpt, PerfilIpt } from '../components/GraficosIpt.jsx';
import { DatosSprint } from '../components/DetalleAnalisis.jsx';
import { resumenPerfil } from '../components/PerfilDeportivo.jsx';
import { datosSprint } from '../services/detalleAnalisis.js';
import { perfilDeAnalisis, serieEvolucion } from '../services/informeIpt.js';
import { ChipCarga, LineaBase, RegistroCarga } from '../components/SeguimientoAtleta.jsx';
import HistoriaTecnica from '../components/HistoriaTecnica.jsx';
import { MapaCuerpo } from '../components/VisualizacionesTecnicas.jsx';
import { zonasCuerpo } from '../services/visualizaciones.js';
import { evaluable } from '../services/detalleAnalisis.js';
import useCollaboration from '../hooks/useCollaboration.js';
import { SemanaPlan } from '../components/CalendarioPlan.jsx';
import { useCambios } from '../services/tiempoReal.js';

/**
 * Entrenamiento de hoy: los ejercicios que asignó el entrenador, para marcarlos como hechos (misma API que
 * Seguimiento). Sin ejercicios asignados, muestra los sugeridos por el análisis y que se los pida a su profe.
 */
function EntrenamientoHoy({ sugeridos, banda }) {
  const { data, error, busy, stale, save } = useCollaboration(null, true);
  const tareas = data?.tasks || [];
  const pendientes = tareas.filter(t => !t.done)
    .sort((a, b) => (a.due_at ? new Date(a.due_at) : Infinity) - (b.due_at ? new Date(b.due_at) : Infinity));
  const hechas = tareas.filter(t => t.done);
  const vence = d => d && new Date(d).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
  const pct = tareas.length ? Math.round(hechas.length / tareas.length * 100) : 0;
  if (!data && !error) return <p className="mh-empty-line" role="status">Cargando tus ejercicios…</p>;
  return <div className="mh-hoy">
    {error && <p role="alert" className="da-empty">{error}</p>}
    {tareas.length > 0 && <>
      <div className="mh-hoy-avance">
        <strong>{hechas.length} de {tareas.length} hechos</strong>
        <div className="mh-xp" role="progressbar" aria-label="Ejercicios hechos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <span className="mh-xp-fill" style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
      </div>
      {pendientes.length ? <ul className="mh-hoy-lista">{pendientes.map(t => <li key={t.id}>
        <label>
          <input type="checkbox" checked={false} disabled={busy || stale} onChange={() => save('tasks', t.id, { done: true, version: t.version })} />
          <span><strong>{t.title}</strong>{t.details && <small>{t.details}</small>}
            {t.due_at && <small className={new Date(t.due_at) < new Date() ? 'is-late' : ''}>Para el {vence(t.due_at)}</small>}</span>
        </label>
      </li>)}</ul> : <p className="mh-notice ok"><span><strong>¡Todo hecho!</strong> Completaste los ejercicios que te asignó tu profe.</span></p>}
      {hechas.length > 0 && <details className="mh-hoy-hechas"><summary>Hechos ({hechas.length})</summary>
        <ul className="mh-hoy-lista">{hechas.slice(0, 10).map(t => <li key={t.id} className="is-done"><label>
          <input type="checkbox" checked disabled={busy || stale} onChange={() => save('tasks', t.id, { done: false, version: t.version })} />
          <span><strong>{t.title}</strong></span></label></li>)}</ul></details>}
    </>}
    {!tareas.length && <>
      <p className="mh-block-note">Tu profe todavía no te asigna ejercicios. Estos son los que sugiere tu último video: pídele que te los asigne.</p>
      {sugeridos.length ? <ol className="mh-drills">{sugeridos.slice(0, 3).map(d => <li key={d.id}>
        <strong>{d.name}</strong><span className="mh-drill-dose">{dosisPara(d, banda)}</span>{d.cues && <small>{d.cues}</small>}
      </li>)}</ol> : <p className="mh-empty-line">Sube un video evaluable para recibir ejercicios sugeridos.</p>}
    </>}
  </div>;
}

/** Ícono de cada medalla que entrega la API (progress.medals[].id). */
const MEDAL_ICONS = {
  first_session: Flag,
  consistency: Repeat,
  ipt_75: Rocket,
  ipt_90: Trophy,
  improvement: TrendingUp,
  symmetry: Scale
};

export default function AthletePortal() {

  const [loading, setLoading] = useState(true);
  const [portalData, setPortalData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    let timer;
    async function loadPortal() {
      try {
        const data = await api.portal.getMe();
        if (alive) { setPortalData(data); setError(null); }
      } catch (err) {
        if (alive) setError(err.message || 'Error cargando datos del portal');
      } finally {
        if (alive) {
          setLoading(false);
          timer = setTimeout(loadPortal, 15000);
        }
      }
    }
    loadPortal();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  // Tiempo real (ADR-040): la revisión del entrenador, un análisis listo o un plan nuevo aparecen al instante.
  useCambios(['analisis', 'subida', 'revision', 'plan', 'colaboracion', 'carga'], () => {
    api.portal.getMe().then(data => { setPortalData(data); setError(null); }).catch(() => {});
  });

  const athlete = portalData?.athlete;
  const progress = portalData?.progress;
  const sessions = portalData?.sessions || [];
  const latestAnalysis = portalData?.latestAnalysis;

  // Misma lectura que el Inicio y Ejercicios del entrenador: último análisis, sus hallazgos y los
  // ejercicios del catálogo que corresponden a esos hallazgos (services/catalogoEjercicios.js).
  const ultimo = latestAnalysis ? resumenDeAnalisis({ analysis: latestAnalysis }) : null;
  const hallazgos = ultimo ? ultimo.hallazgos : [];
  const ejercicios = ejerciciosParaHallazgos(hallazgos);
  const seguimiento = seguimientoDeFallas(latestAnalysis, portalData?.previousAnalysis);
  const banda = bandaDeEdad(athlete?.age);

  if (loading) {
    return (
      <Layout>
        <div className="mh-skeleton-stack" role="status" aria-busy="true" style={{ gap: 20 }}>
          <span className="mh-visually-hidden">Cargando ficha del atleta desde VeloPist...</span>
          <div className="mh-skeleton-stack"><Skeleton width="45%" height={11} /><Skeleton width="75%" height={30} radius={10} /><Skeleton width="90%" height={13} /></div>
          <div className="panel-card mh-skeleton-stack">
            <div className="mh-skeleton-identity"><Skeleton width={64} height={64} radius={18} /><div className="mh-skeleton-stack" style={{ flex: 1 }}><Skeleton width="55%" height={20} /><Skeleton width="35%" height={12} /></div></div>
            <div className="mh-skeleton-facts">{[0, 1, 2, 3].map(i => <div className="mh-skeleton-stack" key={i}><Skeleton width="70%" height={10} /><Skeleton width="45%" height={18} /></div>)}</div>
          </div>
          <div className="panel-card mh-skeleton-stack"><Skeleton width="40%" height={16} /><Skeleton height={12} /><Skeleton width="80%" height={12} /></div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="roster-message error" role="alert">
          <div>
            <strong>No se pudo cargar tu portal</strong>
            <p>{error}</p>
            <button className="primary-button" onClick={() => window.location.reload()}>Reintentar</button>
          </div>
        </div>
      </Layout>
    );
  }

  const earnedMedals = progress?.medals?.filter(m => m.earned) || [];
  const allMedals = progress?.medals || [];
  const firstName = (athlete?.name || '').split(' ')[0] || 'atleta';
  // El indicador muestra el último análisis (igual que el Inicio del entrenador). Si ese análisis no tuvo
  // IPT, se dice por qué y se recuerda el último IPT obtenido.
  const ultimoIptValido = Number.isFinite(progress?.latestIpt) ? progress.latestIpt : null;
  const latestIpt = ultimo ? ultimo.ipt : ultimoIptValido;
  const deltaIpt = latestIpt != null && Number.isFinite(progress?.deltaAnterior) ? progress.deltaAnterior : null;
  // Arco del indicador: semicírculo de radio 84 centrado en (100,104); el IPT va de 0 a 100.
  const arc = latestIpt == null ? null : (() => {
    const t = Math.max(0, Math.min(100, latestIpt)) / 100 * Math.PI;
    return `M16 104A84 84 0 0 1 ${(100 - 84 * Math.cos(t)).toFixed(1)} ${(104 - 84 * Math.sin(t)).toFixed(1)}`;
  })();
  const xpRange = progress?.xpNext ? Math.max(1, progress.xpNext - (progress.xpFloor || 0)) : null;
  const xpPct = xpRange ? Math.min(100, Math.round(((progress.xp || 0) - (progress.xpFloor || 0)) / xpRange * 100)) : null;
  const fecha = d => new Date(d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Layout>
      <PageHeader
        eyebrow={'Hola, ' + firstName}
        title="Tu progreso"
        description={[athlete?.trainerName && 'Entrenador: ' + athlete.trainerName, resumenPerfil(athlete?.sportProfile)].filter(Boolean).join(' · ') || undefined}
      />

      <div className="mh-portal">
        {/* Portal ordenado (UX 01-12): lo de hoy primero, luego la técnica y el progreso; lo largo, plegado. */}
        <h2 id="portal-resumen" className="mh-portal-titulo">Tu resultado</h2>
        <motion.section variants={cardVariants} className="mh-gauge-card" aria-label="Tu índice de técnica">
          {latestIpt != null ? <>
            <svg viewBox="0 0 200 112" className="mh-gauge" role="img" aria-label={`IPT ${latestIpt} de 100`}>
              <path d="M16 104a84 84 0 0 1 168 0" className="mh-gauge-track" />
              <path d={arc} className="mh-gauge-value" />
            </svg>
            <span className="mh-gauge-score">{String(latestIpt).replace(".", ",")}</span>
            <span className="mh-gauge-label">
              Índice de técnica (IPT)
              {deltaIpt != null && <> · <b className={deltaIpt >= 0 ? 'is-up' : 'is-down'}>{deltaIpt > 0 ? '+' : ''}{deltaIpt}</b> desde tu análisis anterior</>}
            </span>
            {ultimo?.ic95 && <span className="mh-gauge-label">IC 95 %: {String(ultimo.ic95[0]).replace('.', ',')}–{String(ultimo.ic95[1]).replace('.', ',')}</span>}
          </> : ultimo ? <>
            <span className="mh-kicker">Tu último video no tuvo IPT</span>
            <p className="mh-gauge-empty">{ultimo.motivoSinIpt || 'El video no permitió comparar tu técnica con la referencia.'}</p>
            {ultimoIptValido != null && <p className="mh-block-note">Tu último IPT fue {ultimoIptValido}.</p>}
          </> : <>
            <span className="mh-kicker">Tu primer análisis</span>
            <p className="mh-gauge-empty">Sube un video de tu carrera y aquí verás tu índice de técnica.</p>
          </>}
          <Link className="primary-button mh-gauge-cta" to="/upload"><Upload size={18} aria-hidden="true" />Subir video de carrera</Link>
        </motion.section>

        <motion.ul variants={cardVariants} className="mh-facts" aria-label="Tu estado">
          <li className={athlete?.consent === true ? 'ok' : 'warn'}><ShieldCheck size={16} aria-hidden="true" />Consentimiento {athlete?.consent === true ? 'vigente' : 'pendiente'}</li>
          <li><Activity size={16} aria-hidden="true" />{progress?.sessionCount ?? sessions.length} {(progress?.sessionCount ?? sessions.length) === 1 ? 'sesión' : 'sesiones'}</li>
          {progress?.label && <li><Flame size={16} aria-hidden="true" />{progress.label} · {progress.xp || 0} XP</li>}
        </motion.ul>

        <h2 id="portal-hoy" className="mh-portal-titulo">Hoy</h2>
        <motion.section variants={cardVariants} className="mh-block mh-block-plan" aria-labelledby="mh-semana">
          <div className="mh-block-head"><h2 id="mh-semana" className="mh-block-title">Tu semana</h2></div>
          <SemanaPlan />
        </motion.section>

        <motion.section variants={cardVariants} className="mh-block mh-tarjeta" aria-labelledby="mh-hoy">
          <div className="mh-block-head"><h2 id="mh-hoy" className="mh-block-title">Ejercicios de tu profe</h2></div>
          <EntrenamientoHoy sugeridos={ejercicios} banda={banda} />
        </motion.section>

        {sessions[0] && (
          <motion.section variants={cardVariants} className="mh-block mh-tarjeta" aria-labelledby="mh-carga">
            <details className="mh-carga-plegable" open={!sessions[0].carga}>
              <summary>
                <span id="mh-carga" className="mh-block-title">¿Cómo te fue en tu última sesión?</span>
                <small className={sessions[0].carga ? 'is-ok' : 'is-due'}>{sessions[0].carga ? 'Registrado · esfuerzo ' + sessions[0].carga.rpe + ' de 10' : 'Pendiente de registrar'}</small>
              </summary>
            <RegistroCarga key={sessions[0].id} sessionId={sessions[0].id} carga={sessions[0].carga} editable titulo={'Sesión del ' + fecha(sessions[0].sessionDate)}
              onSaved={carga => setPortalData(d => d && { ...d, sessions: d.sessions.map(x => x.id === sessions[0].id ? { ...x, carga } : x) })} />
            </details>
          </motion.section>
        )}

        <h2 id="portal-tecnica" className="mh-portal-titulo">Tu técnica en el último video</h2>
        <motion.section variants={cardVariants} className="mh-block" aria-labelledby="portal-tecnica">
          {latestAnalysis && evaluable(latestAnalysis) && zonasCuerpo(latestAnalysis)
            ? <><p className="mh-block-note">Toca una zona para ver qué significa y qué hacer.</p><MapaCuerpo analysis={latestAnalysis} simple /></>
            : <p className="mh-empty-line">{!latestAnalysis ? 'Sube un video de tu carrera y aquí verás tu técnica.'
              : (latestAnalysis.recomendaciones?.mensaje || latestAnalysis.recomendaciones?.motivo_no_disponible
                || 'Tu último video no permitió medir tu técnica. Revisa la guía de grabación y vuelve a intentarlo.')}</p>}
        </motion.section>

        <details className="mh-home-mas">
          <summary><span>Más sobre tu técnica</span><small>Ritmo, qué explica tu IPT y plan sugerido</small></summary>
          <div className="mh-portal-plegado">
        {datosSprint(latestAnalysis) && (
          <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-ritmo">
            <div className="mh-block-head"><h2 id="mh-ritmo" className="mh-block-title">Tu ritmo en el último video</h2></div>
            <DatosSprint analysis={latestAnalysis} />
          </motion.section>
        )}

        {perfilDeAnalisis(latestAnalysis).length > 0 && (
          <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-perfil">
            <div className="mh-block-head">
              <h2 id="mh-perfil" className="mh-block-title">Qué explica tu IPT</h2>
              <Link to="/informe" className="mh-link">Informe PDF</Link>
            </div>
            <details className="vt-numeros"><summary>Ver los números de tu análisis</summary>
              <p className="mh-block-note">Cuánto se aleja cada variable de los velocistas de referencia, en desviaciones estándar (DE). Arriba, la que más pesa.</p>
              <PerfilIpt perfil={perfilDeAnalisis(latestAnalysis)} compacto />
            </details>
          </motion.section>
        )}

        <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-plan">
          <div className="mh-block-head">
            <h2 id="mh-plan" className="mh-block-title">Tu plan sugerido</h2>
            <Link to="/collaboration" className="mh-link">Seguimiento</Link>
          </div>
          <p className="mh-block-note">Sale de tu último análisis, igual que lo ve tu entrenador. Él te asigna los ejercicios en Seguimiento.</p>
          {seguimiento?.corregidas?.length > 0 && (
            <p className="mh-notice ok"><span><strong>¡Corregiste algo!</strong> {seguimiento.corregidas.map(c => c.titulo.replace(' fuera del rango de referencia', '')).join(' · ')}: ahora está dentro de la referencia.</span></p>
          )}
          {hallazgos.length > 0 && (
            <ul className="mh-findings">
              {hallazgos.map(h => <li key={h.id}><strong>{h.titulo}</strong>{h.interpretacion && <small>{h.interpretacion}</small>}
                {seguimiento?.porHallazgo?.[h.id]?.lectura && <small className={'mh-finding-trend is-' + seguimiento.porHallazgo[h.id].lectura.tono}>
                  <b>Desde tu sesión anterior:</b> {seguimiento.porHallazgo[h.id].lectura.texto.toLowerCase()}</small>}
                {h.correccion ? <small className="mh-finding-fix"><b>Qué corregir:</b> {h.correccion.que_corregir}</small>
                  : h.sin_correccion && <small>{h.sin_correccion}</small>}</li>)}
            </ul>
          )}
          {ejercicios.length ? (
            <ol className="mh-drills">
              {ejercicios.map(drill => (
                <li key={drill.id}>
                  <span className="mh-drill-phase">{drill.category}</span>
                  <strong>{drill.name}</strong>
                  <span className="mh-drill-dose">{dosisPara(drill, banda)}</span>
                  {drill.cues && <small>{drill.cues}</small>}
                  <small className="mh-drill-origin"><b>Para:</b> {drill.respondeA.map(h => h.titulo).join(' · ')}</small>
                </li>
              ))}
            </ol>
          ) : <p className="mh-empty-line">{!ultimo ? 'Aún no tienes un análisis.'
            : sinCorreccionPorSentido(hallazgos) ? 'Tu último análisis es de una versión anterior. Pídele a tu entrenador que lo vuelva a analizar.'
            : ultimo.recomendaciones && !ultimo.recomendaciones.disponible
              ? (ultimo.recomendaciones.motivo_no_disponible || 'Tu último análisis no permite sugerir ejercicios.')
              : (ultimo.recomendaciones?.mensaje || 'Tu último análisis no encontró variables fuera de la referencia.')}</p>}
        </motion.section>

          </div>
        </details>
        <h2 id="portal-progreso" className="mh-portal-titulo">Tu progreso</h2>
        <details className="mh-home-mas">
          <summary><span>Tu progreso y tus sesiones</span><small>Evolución, historia técnica, sesiones y medallas</small></summary>
          <div className="mh-portal-plegado">
        {serieEvolucion(sessions).puntos.length > 1 && (
          <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-evo">
            <div className="mh-block-head">
              <h2 id="mh-evo" className="mh-block-title">Tu evolución</h2>
              <Link to="/evolution" className="mh-link">Ver más</Link>
            </div>
            <EvolucionIpt {...serieEvolucion(sessions)} />
          </motion.section>
        )}

        {portalData?.baselineSession && latestAnalysis && (
          <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-base">
            <div className="mh-block-head"><h2 id="mh-base" className="mh-block-title">Desde tu primera evaluación</h2></div>
            <LineaBase simple sessions={[portalData.baselineSession,
              { id: (sessions.find(x => x.analizada) || {}).id ?? 'actual', sessionDate: (sessions.find(x => x.analizada) || {}).sessionDate || new Date().toISOString(), analysis: latestAnalysis }]} />
          </motion.section>
        )}

        {sessions.some(s => s.historia) && (
          <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-historia">
            <div className="mh-block-head"><h2 id="mh-historia" className="mh-block-title">Tu historia técnica</h2></div>
            <HistoriaTecnica simple sessions={sessions.filter(s => s.historia).map(s => ({ id: s.id, sessionDate: s.sessionDate, analysis: s.historia }))} />
          </motion.section>
        )}

        <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-sesiones">
          <div className="mh-block-head">
            <h2 id="mh-sesiones" className="mh-block-title">Tus sesiones</h2>
            <Link to="/reviews" className="mh-link">Revisiones</Link>
          </div>
          {sessions.length ? (
            <ul className="mh-list">
              {sessions.map((s, idx) => (
                <li key={s.id || idx}>
                  <Link to={'/reviews?sessionId=' + s.id}>
                    <span className="mh-list-text">
                      <strong>{fecha(s.sessionDate)}</strong>
                      <small>{s.sectorPrioritario ? 'A trabajar: ' + s.sectorPrioritario.replace(/^Sector \d+:\s*/, '')
                        : s.analizada && s.iptScore == null ? 'Sin IPT: revisa el motivo'
                        : s.analizada ? 'Sesión #' + (sessions.length - idx)
                        : s.estadoVideo === 'failed' ? 'El análisis del video falló: vuelve a grabar'
                        : s.estadoVideo === 'queued' || s.estadoVideo === 'processing' ? 'En análisis' : 'Sin video'}</small>
                    </span>
                    <ChipCarga carga={s.carga} />
                    <span className={'mh-list-score' + (idx > 0 ? ' is-past' : '')}>{s.iptScore != null ? s.iptScore : '—'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mh-empty-line">Aún no tienes sesiones registradas.</p>}
        </motion.section>

        {allMedals.length > 0 && (
          <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-medallas">
            <div className="mh-block-head">
              <h2 id="mh-medallas" className="mh-block-title">Medallas</h2>
              <span className="mh-block-count">{earnedMedals.length} de {allMedals.length}</span>
            </div>
            {xpPct != null && (
              <div className="mh-xp" role="progressbar" aria-label={'Avance hacia ' + (progress.nextLabel || 'el siguiente nivel')}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={xpPct}>
                <span className="mh-xp-fill" style={{ transform: `scaleX(${xpPct / 100})` }} />
              </div>
            )}
            {progress?.nextLabel && <p className="mh-block-note">{progress.xp || 0} de {progress.xpNext} XP para {progress.nextLabel}</p>}
            <ul className="mh-medals">
              {allMedals.map(medal => {
                const Icon = MEDAL_ICONS[medal.id] || Medal;
                return (
                  <li key={medal.id} className={medal.earned ? 'is-earned' : ''}>
                    <span className="mh-medal-icon" aria-hidden="true"><Icon size={20} /></span>
                    <strong>{medal.title}</strong>
                    <small>{medal.earned ? medal.detail : 'Pendiente · ' + medal.detail}</small>
                  </li>
                );
              })}
            </ul>
          </motion.section>
        )}

        <div className="mh-note">
          <strong>Cómo se calcula tu IPT</strong>
          <p>
            Cada paso de tu video se compara con velocistas de referencia (Miyashiro et al., 2019) en el contacto, el
            despegue y el recobro. 100 es igual a la referencia y cada 10 puntos menos equivalen a 1 desviación
            estándar de diferencia (la misma escala que el Gait Deviation Index). Si eres escolar, es normal estar
            por debajo: lo importante es tu avance. Tu entrenador decide qué trabajar.
          </p>
        </div>
          </div>
        </details>
      </div>
    </Layout>
  );
}
