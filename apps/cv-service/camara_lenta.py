"""
Factor de cámara lenta: lectura desde el archivo y verificación (ADR-037).

Un error en el factor cambia todos los tiempos del análisis (ADR-023). Hasta ahora dependía solo de lo que el
entrenador elegía al subir. Ahora:
  1. Si el MP4 trae la velocidad de captura (Android guarda "com.android.capture.fps" al grabar en cámara lenta), el
     factor se calcula del archivo: captura / cuadros por segundo del archivo. Si el entrenador no indicó factor, se
     aplica solo; si indicó otro, prevalece el del archivo y se informa.
  2. Sin ese dato se usa el factor indicado. Si la combinación es imposible para un celular (más de 1000 c/s reales,
     por ejemplo ×8 sobre un archivo que ya está a 240), se usa ×1 y se informa.
  3. Después del análisis, la frecuencia de paso en tiempo real indica si el factor calza: más de 7 pasos/s es
     imposible en humanos; menos de 1,6 con factor ×1 sugiere un video en cámara lenta sin factor.
Los videos reenviados por WhatsApp u otras apps pierden estos metadatos; entonces solo aplica 2 y 3.
"""
import struct

CLAVE_ANDROID = b"com.android.capture.fps"
MAX_FPS_REAL_CELULAR = 1000.0
FRECUENCIA_MAX_HUMANA_HZ = 7.0
FRECUENCIA_MIN_CARRERA_HZ = 1.6
TOLERANCIA_FACTOR = 0.15
_LEER_BYTES = 8 * 1024 * 1024


def _atomos(buf, ini, fin):
    i = ini
    while i + 8 <= fin:
        tam, tipo = struct.unpack(">I4s", buf[i:i + 8])
        cab = 8
        if tam == 1 and i + 16 <= fin:
            tam = struct.unpack(">Q", buf[i + 8:i + 16])[0]
            cab = 16
        elif tam == 0:
            tam = fin - i
        if tam < cab or i + tam > fin:
            return
        yield tipo, i + cab, i + tam
        i += tam


def _buscar(buf, ini, fin, ruta):
    """Primer átomo que sigue la ruta (p. ej. [b'moov', b'meta']); 'meta' tiene 4 bytes de versión y banderas."""
    if not ruta:
        return ini, fin
    for tipo, a, b in _atomos(buf, ini, fin):
        if tipo == ruta[0]:
            # 'meta' de QuickTime empieza directo con sus hijos; el de ISO (dentro de 'udta') trae antes 4 bytes de
            # versión y banderas. Se distingue mirando si en a+4 ya está el tipo de un hijo conocido.
            inicio_hijos = a + 4 if tipo == b"meta" and buf[a + 4:a + 8] not in (b"hdlr", b"keys", b"ilst") else a
            r = _buscar(buf, inicio_hijos, b, ruta[1:])
            if r:
                return r
    return None


def _capture_fps_en(buf):
    for ruta in ([b"moov", b"meta"], [b"moov", b"udta", b"meta"]):
        meta = _buscar(buf, 0, len(buf), ruta)
        if not meta:
            continue
        claves, valores = None, None
        for tipo, a, b in _atomos(buf, *meta):
            if tipo == b"keys":
                claves = (a, b)
            elif tipo == b"ilst":
                valores = (a, b)
        if not claves or not valores:
            continue
        a, b = claves
        n = struct.unpack(">I", buf[a + 4:a + 8])[0]
        i, indice = a + 8, None
        for k in range(1, n + 1):
            if i + 8 > b:
                break
            tam = struct.unpack(">I", buf[i:i + 4])[0]
            if buf[i + 8:i + tam] == CLAVE_ANDROID:
                indice = k
                break
            i += max(tam, 8)
        if indice is None:
            continue
        for tipo, va, vb in _atomos(buf, *valores):
            if struct.unpack(">I", tipo)[0] != indice:
                continue
            for t2, da, db in _atomos(buf, va, vb):
                if t2 != b"data":
                    continue
                clase = struct.unpack(">I", buf[da:da + 4])[0] & 0xFFFFFF
                dato = buf[da + 8:db]
                if clase == 23 and len(dato) == 4:
                    return struct.unpack(">f", dato)[0]
                if clase == 24 and len(dato) == 8:
                    return struct.unpack(">d", dato)[0]
                if clase == 1:
                    try:
                        return float(dato.decode("utf-8").strip())
                    except ValueError:
                        return None
                if clase in (21, 22) and 1 <= len(dato) <= 8:
                    return float(int.from_bytes(dato, "big", signed=clase == 21))
    return None


def leer_capture_fps(ruta):
    """Velocidad de captura guardada por el celular (cuadros/s) o None. Lee el inicio y el final del archivo."""
    try:
        with open(ruta, "rb") as fh:
            inicio = fh.read(_LEER_BYTES)
            fh.seek(0, 2)
            total = fh.tell()
            if CLAVE_ANDROID in inicio or total <= _LEER_BYTES:
                return _capture_fps_en(inicio)
            # El átomo moov suele ir al final: se busca su comienzo y se lee desde ahí.
            fh.seek(max(0, total - _LEER_BYTES))
            cola = fh.read()
            i = cola.find(b"moov")
            if i < 4 or CLAVE_ANDROID not in cola:
                return None
            return _capture_fps_en(cola[i - 4:])
    except (OSError, struct.error, IndexError):
        return None


def decidir_factor(fps_archivo, factor_indicado, capture_fps):
    """Devuelve (factor a usar, informe)."""
    info = {"factor_indicado": factor_indicado, "fps_archivo": round(fps_archivo, 2) if fps_archivo else None,
            "capture_fps_metadato": round(capture_fps, 2) if capture_fps else None,
            "origen": "indicado", "advertencias": []}
    factor = factor_indicado
    if capture_fps and fps_archivo and capture_fps > fps_archivo * 1.5:
        del_archivo = round(capture_fps / fps_archivo, 2)
        if factor_indicado == 1.0:
            factor, info["origen"] = del_archivo, "metadato"
            info["advertencias"].append(
                f"El archivo indica que se grabó a {capture_fps:.0f} cuadros/s: se aplicó la cámara lenta ×{del_archivo:g} automáticamente.")
        elif abs(factor_indicado - del_archivo) / del_archivo > TOLERANCIA_FACTOR:
            factor, info["origen"] = del_archivo, "metadato"
            info["advertencias"].append(
                f"Se indicó ×{factor_indicado:g}, pero el archivo indica que se grabó a {capture_fps:.0f} cuadros/s "
                f"(×{del_archivo:g}). Se usó el valor del archivo.")
        else:
            info["origen"] = "indicado_y_metadato"
    elif fps_archivo and fps_archivo * factor_indicado > MAX_FPS_REAL_CELULAR:
        factor, info["origen"] = 1.0, "corregido"
        info["advertencias"].append(
            f"El archivo ya está a {fps_archivo:.0f} cuadros/s; con ×{factor_indicado:g} serían "
            f"{fps_archivo * factor_indicado:.0f} reales, más de lo que graba un celular. Se analizó como ×1.")
    info["factor_usado"] = factor
    info["fps_reales"] = round(fps_archivo * factor, 1) if fps_archivo else None
    return factor, info


def revisar_con_frecuencia(info, frecuencia_hz, factor, pasos):
    """Agrega advertencias si la frecuencia de paso en tiempo real no calza con el factor usado."""
    if frecuencia_hz is None:
        info["consistente"] = None
        return info
    ok = True
    if frecuencia_hz > FRECUENCIA_MAX_HUMANA_HZ:
        ok = False
        info["advertencias"].append(
            f"Frecuencia de {frecuencia_hz:.1f} pasos/s, imposible en una persona: el factor de cámara lenta (×{factor:g}) "
            "parece demasiado alto. Revisa el factor al subir el video.")
    elif factor == 1.0 and frecuencia_hz < FRECUENCIA_MIN_CARRERA_HZ and (pasos or 0) >= 3:
        ok = False
        info["advertencias"].append(
            f"Frecuencia de {frecuencia_hz:.1f} pasos/s, demasiado baja para correr: el video parece estar en cámara "
            "lenta. Súbelo de nuevo indicando el factor (×4 si se grabó a 120 c/s, ×8 si fue a 240 c/s).")
    info["consistente"] = ok
    return info
