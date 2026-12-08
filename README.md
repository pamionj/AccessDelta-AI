# 🛡️ AccessDelta-AI — Plataforma de Trazabilidad en Puntos de Control

[![English](https://img.shields.io/badge/Language-English-blue?style=flat-square)](./README.en.md)

![Estado](https://img.shields.io/badge/Estado-Prototipo%20Funcional-28d7e5?style=for-the-badge)
![Plataforma Web](https://img.shields.io/badge/Frontend-HTML5%20%7C%20CSS3%20%7C%20JS-42f5a1?style=for-the-badge)
![IA en Navegador](https://img.shields.io/badge/TensorFlow.js-COCO--SSD%20%2B%20MobileNet%20v2-ffbf5b?style=for-the-badge)
![ML Experimental](https://img.shields.io/badge/Python-Scikit--Learn%20%7C%20OpenCV-5ca8ff?style=for-the-badge)
![Enfoque](https://img.shields.io/badge/Decisi%C3%B3n-Human--in--the--Loop-b77bff?style=for-the-badge)

**AccessDelta-AI** es una plataforma de apoyo a la vigilancia y control de accesos (esclusas) diseñada para verificar que **quien entra y quien sale es la misma persona**, reduciendo la fatiga de la supervisión humana continua.

La visión integral del proyecto combina **reconocimiento facial** (para validar la identidad entre el ingreso y el egreso) con la detección de **vestimenta, accesorios y elementos extra** (color de prenda superior e inferior, gorros o accesorios en la cabeza, mochilas/bultos y conteo de personas). Cuando el sistema detecta una anomalía o posible suplantación, **la IA propone una alerta y el funcionario toma la decisión final** (*Human-in-the-Loop*).

> ℹ️ **Alcance de este prototipo:** Esta versión web funcional implementa en tiempo real el análisis de vestimenta, gorros, bultos, conteo de personas, control de calidad de luz (CLAHE) y auditoría HITL en el navegador; la verificación biométrica mediante reconocimiento facial (ej. InsightFace / embeddings faciales) forma parte de la arquitectura objetivo del sistema completo.

---

## ✨ Características principales

- **Detección multimodal en el navegador:** Combina **COCO-SSD** (detección de personas, mochilas, bolsos y maletas) con **MobileNet v2** (detección de gorros, jockeys, sombreros y cascos en la zona superior de la cabeza).
- **Control de iluminación y calidad de imagen:** Incluye un **filtro de calidad en vivo** (brillo y contraste) y preprocesamiento **CLAHE** (*Contrast Limited Adaptive Histogram Equalization*) con ajuste gamma adaptativo para mejorar capturas en condiciones de poca luz.
- **Colorimetría perceptual (CIELAB $\Delta E$):** Evalúa cambios de vestimenta midiendo diferencias perceptuales de color junto con probabilidades calibradas.
- **Sensibilidad configurable ($\theta$):** Permite ajustar el umbral de alerta entre cuatro perfiles operativos (`0.50` Conservadora, `0.20` Equilibrada, `0.10` Estricta y `0.05` Máxima).
- **Auditoría y *Human-in-the-Loop* (HITL):** Guarda evidencia visual en miniaturas (ingreso vs. egreso), permite confirmar discrepancias o descartar falsos positivos en tiempo real, y genera un registro técnico en **JSON** y exportación a **CSV**.
- **Gestión de usuarios y alertas de bloqueo:** Permite administrar visitantes, funcionarios y administradores, generando advertencias inmediatas cuando una persona figura como bloqueada.

---

## 🧠 ¿Cómo funciona?

El flujo operativo de la plataforma en cada paso por esclusa sigue 5 etapas ejecutadas localmente en el navegador:

```text
1. Captura de INGRESO (cámara en vivo o imagen subida)
        │
        ▼
2. Filtro de Calidad + CLAHE (evalúa brillo/contraste y mejora zonas oscuras)
        │
        ▼
3. Extracción de Atributos IA (COCO-SSD + MobileNet v2 + Colorimetría CIELAB ΔE)
   ├── Conteo de personas y nivel de confianza
   ├── Presencia de mochilas, bolsos o maletas
   ├── Detección de gorro / sombrero / casco en zona superior
   └── Color dominante en prenda superior e inferior
        │
        ▼
4. Captura de EGRESO (repite el análisis y compara contra el Ingreso)
        │
        ▼
5. Motor de Deltas y Decisión (umbral de sensibilidad θ)
   ├── Similitud global (%) y riesgo por categoría
   ├── Alerta automática si algún riesgo ≥ θ, hay gorro o usuario bloqueado
   └── Guardado en Registro + Evidencia visual + Revisión Human-in-the-Loop
```

### Vistas de la plataforma
1. **◎ Control en vivo:** Cámara web o carga de fotografías para capturar ingreso y egreso, visualizar detecciones sobre el video en tiempo real, ajustar sensibilidad $\theta$ y activar CLAHE.
2. **▤ Registro de interacciones:** Historial filtrable (por texto, tipo, resultado y rango de fechas), miniaturas de evidencia al expandir cada evento, gestión de alertas pendientes y exportación a **CSV**.
3. **▦ Gráficos y métricas:** Panel analítico con KPIs (movimientos, personas dentro, porcentaje de alertas, falsos positivos, permanencia media, latencia) y gráficos SVG dinámicos.
4. **♙ Usuarios:** CRUD de visitantes, funcionarios y administradores con control de estado (`Activo` / `Bloqueado`).

---

## 📁 Estructura del repositorio

```text
AccessDelta-AI/
├── README.md                                                          # Documentación del proyecto (Español)
├── README.en.md                                                       # Documentación del proyecto (English)
├── index.html                                                         # Interfaz y estructura de vistas
├── css/
│   ├── theme.css                                                      # Tema oscuro, tarjetas, cabecera y modales
│   ├── control.css                                                    # Vista de cámara, HUD de calidad y resultados
│   └── tables-charts.css                                              # Tablas, miniaturas de evidencia y gráficos SVG
├── js/
│   ├── storage.js                                                     # Persistencia en localStorage, cuota y datos demo
│   ├── vision.js                                                      # COCO-SSD, MobileNet v2, CLAHE, calidad y CIELAB
│   ├── router-users.js                                                # Navegación, registro, CSV, gráficos SVG y usuarios
│   └── main.js                                                        # Flujo de cámara, comparación ingreso/egreso y HITL
└── access-delta-ai-notebook.ipynb                                   # Notebook de entrenamiento, pruebas y MLOps
```

---

## 🚀 Cómo ejecutar la plataforma

No requiere backend ni pasos de compilación: toda la inferencia de visión por computadora corre localmente en el navegador con **TensorFlow.js**.

### Opción 1: Servidor local (recomendada)
Ejecuta un servidor estático simple desde la raíz del proyecto:

```powershell
python -m http.server 8000
```

Luego abre en tu navegador (**Chrome** o **Edge**):
`http://localhost:8000` (o `http://localhost:8000/index.html`)

### Opción 2: Apertura directa
También puedes abrir el archivo `index.html` haciendo doble clic directamente. Si el navegador restringe el acceso a la webcam bajo `file://`, utiliza la Opción 1 o prueba el flujo subiendo fotos con los botones **Subir ingreso** y **Subir egreso**.

> 🌐 **Nota sobre modelos:** Al cargar la página por primera vez se requiere conexión a internet para descargar `TensorFlow.js`, `COCO-SSD` y `MobileNet` desde CDN (`jsdelivr.net`). Si no hay conexión, el sistema continúa funcionando en modo de análisis colorimétrico.

---

## 📊 Respaldo experimental y métricas

El notebook [`access-delta-ai-notebook.ipynb`](./access-delta-ai-notebook.ipynb) documenta la evaluación experimental sobre un dataset sintético controlado de **5.000 imágenes** (`128×80 px`, semilla `42`) con variaciones de iluminación (`0.5–1.35×`), ruido, desenfoque y oclusiones:

| Indicador | Meta / Esperado | Resultado Obtenido | Estado |
| :--- | :---: | :---: | :---: |
| **Exactitud de color (Random Forest)** | $\ge 95.0\%$ | **98.9%** (vs. 79.6% línea base HSL) | ✅ Cumple |
| **F1 / Recall de bulto (Gradient Boosting)** | Recall $\ge 98.5\%$ | F1 **0.958** · Recall **93.5%** · AUC **0.992** | ⚠️ Por mejorar |
| **Recall en pares con umbral $\theta = 0.20$** | $> 98.5\%$ | **97.0%** | ⚠️ Trade-off operativo |
| **Falsas alarmas en pares sin cambio ($\theta = 0.20$)** | $\le 20.0\%$ | **16.3%** | ✅ Cumple |
| **Latencia de inferencia por persona** | $< 1\,200\text{ ms}$ | **~44 ms** (modelo Python) | ✅ Cumple |

### Hallazgos y limitaciones documentadas
- **Equilibrio sensibilidad vs. fatiga:** Reducir el umbral $\theta$ a `0.05` eleva el recall promedio a `98.6%`, pero dispara las falsas alarmas a `47.3%`. El umbral **`0.20` (Equilibrada)** mantiene las falsas alarmas bajo la capacidad operativa de revisión (`16.3%`).
- **Casos complejos:** Colores cercanos (`rojo` vs. `burdeo`, `negro` vs. `gris`) y mochilas del mismo tono que la prenda dificultan la separación visual.
- **Brecha sintético → real:** El notebook sirve como cota optimista y arquitectura MLOps simulada (`ServicioInferencia` + monitoreo de *data drift* por iluminación extrema). En un despliegue real en producción se proyecta entrenamiento con datos reales anonimizados y detectores dedicados (ej. YOLOv8 en servidor Edge).

---

## 🔒 Privacidad y criterio ético

- **Procesamiento local:** Las capturas de cámara en la plataforma web se analizan íntegramente en el navegador del cliente y se almacenan en `localStorage`, sin enviar imágenes a servidores externos.
- **Resguardo de datos biométricos:** Este prototipo opera únicamente con atributos visuales (vestimenta, accesorios y bultos); al incorporar el módulo de reconocimiento facial en la arquitectura completa, se contempla el manejo protegido y purgado de datos biométricos sensibles en cumplimiento con la Ley N° 19.628 sobre protección de la vida privada.
- **Supervisión humana obligatoria:** El sistema nunca bloquea ni sanciona de forma autónoma; cada alerta requiere verificación presencial del operador.
