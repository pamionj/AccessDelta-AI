# 🛡️ AccessDelta-AI — Checkpoint Traceability & Access Control Platform

[![Español](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-blue?style=flat-square)](./README.md)

![Status](https://img.shields.io/badge/Status-Functional%20Prototype-28d7e5?style=for-the-badge)
![Web Platform](https://img.shields.io/badge/Frontend-HTML5%20%7C%20CSS3%20%7C%20JS-42f5a1?style=for-the-badge)
![In-Browser AI](https://img.shields.io/badge/TensorFlow.js-COCO--SSD%20%2B%20MobileNet%20v2-ffbf5b?style=for-the-badge)
![Experimental ML](https://img.shields.io/badge/Python-Scikit--Learn%20%7C%20OpenCV-5ca8ff?style=for-the-badge)
![Approach](https://img.shields.io/badge/Decision-Human--in--the--Loop-b77bff?style=for-the-badge)

**AccessDelta-AI** is an access-control and checkpoint (airlock/mantrap) surveillance support platform designed to verify that **the person entering and the person exiting are the same individual**, reducing operator fatigue from continuous manual supervision.

The full project vision combines **facial recognition** (to validate identity between entry and exit) with **clothing, accessory, and carried-item detection** (upper and lower garment color, headwear, backpacks/bags, and person count). Whenever the system detects an anomaly or potential impersonation, **the AI raises an alert and the security officer makes the final decision** (*Human-in-the-Loop*).

> ℹ️ **Prototype Scope:** This functional web version performs real-time in-browser analysis of clothing, headwear, bags, person count, lighting quality control (CLAHE), and HITL auditing; biometric verification via facial recognition (e.g., InsightFace / facial embeddings) is part of the target end-to-end system architecture.

---

## ✨ Key Features

- **In-Browser Multimodal Detection:** Combines **COCO-SSD** (detection of people, backpacks, handbags, and suitcases) with **MobileNet v2** (detection of beanies, caps, hats, and helmets in the upper head region).
- **Lighting & Image Quality Control:** Includes a **live quality filter** (brightness and contrast) and **CLAHE** (*Contrast Limited Adaptive Histogram Equalization*) preprocessing with adaptive gamma correction to enhance captures under low-light conditions.
- **Perceptual Colorimetry (CIELAB $\Delta E$):** Evaluates clothing changes by measuring perceptual color differences alongside calibrated probabilities.
- **Configurable Sensitivity ($\theta$):** Lets operators adjust the alert threshold across four operational profiles (`0.50` Conservative, `0.20` Balanced, `0.10` Strict, and `0.05` Maximum).
- **Auditing & *Human-in-the-Loop* (HITL):** Stores visual thumbnail evidence (entry vs. exit), allows operators to confirm discrepancies or dismiss false positives in real time, and produces structured **JSON** logs with **CSV** export.
- **User Management & Blocklist Alerts:** Enables management of visitors, staff, and administrators, triggering immediate warnings whenever a person is flagged as blocked.

---

## 🧠 How It Works

At each checkpoint transit, the platform executes a 5-stage operational pipeline locally in the browser:

```text
1. ENTRY Capture (live webcam or uploaded image)
        │
        ▼
2. Quality Filter + CLAHE (evaluates brightness/contrast and enhances dark regions)
        │
        ▼
3. AI Attribute Extraction (COCO-SSD + MobileNet v2 + CIELAB ΔE Colorimetry)
   ├── Person count and confidence score
   ├── Presence of backpacks, handbags, or suitcases
   ├── Headwear detection (beanie / hat / helmet) in upper region
   └── Dominant color of upper and lower garments
        │
        ▼
4. EXIT Capture (repeats analysis and compares against Entry)
        │
        ▼
5. Delta & Decision Engine (sensitivity threshold θ)
   ├── Global similarity (%) and per-category risk score
   ├── Automatic alert if any risk ≥ θ, headwear is detected, or user is blocked
   └── Saved to Log + Visual Evidence + Human-in-the-Loop Review
```

### Platform Views
1. **◎ Live Control:** Webcam feed or image upload to capture entry and exit, overlay real-time detections on video, adjust sensitivity $\theta$, and toggle CLAHE.
2. **▤ Interaction Log:** Filterable history (by text, type, outcome, and date range), expandable event rows with visual evidence thumbnails, pending-alert resolution, and **CSV** export.
3. **▦ Charts & Metrics:** Analytics dashboard displaying KPIs (total movements, people currently inside, alert rate, false positives, average dwell time, latency) and dynamic SVG charts.
4. **♙ Users:** Full CRUD management for visitors, staff, and administrators with status control (`Active` / `Blocked`).

---

## 📁 Repository Structure

```text
AccessDelta-AI/
├── README.md                                                          # Spanish documentation
├── README.en.md                                                       # English documentation
├── index.html                                                         # Main UI and view structure
├── css/
│   ├── theme.css                                                      # Dark theme, cards, header, and modals
│   ├── control.css                                                    # Camera view, quality HUD, and results panel
│   └── tables-charts.css                                              # Tables, evidence thumbnails, and SVG charts
├── js/
│   ├── storage.js                                                     # localStorage persistence, quota handling, and demo data
│   ├── vision.js                                                      # COCO-SSD, MobileNet v2, CLAHE, quality check, and CIELAB
│   ├── router-users.js                                                # Navigation, log view, CSV export, SVG charts, and users
│   └── main.js                                                        # Camera workflow, entry/exit comparison, and HITL logic
└── access-delta-ai-notebook.ipynb                                   # Training, evaluation, and MLOps simulation notebook
```

---

## 🚀 Getting Started

No backend or build step is required: all computer vision inference runs locally in the browser via **TensorFlow.js**.

### Option 1: Local Server (Recommended)
Start a simple static HTTP server from the project root:

```powershell
python -m http.server 8000
```

Then open **Chrome** or **Edge** at:
`http://localhost:8000` (or `http://localhost:8000/index.html`)

### Option 2: Direct File Open
You can also open `index.html` directly by double-clicking it. If the browser restricts webcam access under the `file://` protocol, use Option 1 or test the workflow by uploading photos via the **Upload entry** and **Upload exit** buttons.

> 🌐 **Note on Models:** An internet connection is required on first load to download `TensorFlow.js`, `COCO-SSD`, and `MobileNet` from CDN (`jsdelivr.net`). When offline, the system continues operating in colorimetric analysis mode.

---

## 📊 Experimental Benchmark & Metrics

The notebook [`access-delta-ai-notebook.ipynb`](./access-delta-ai-notebook.ipynb) documents experimental evaluation on a controlled synthetic dataset of **5,000 images** (`128×80 px`, seed `42`) with lighting variations (`0.5–1.35×`), noise, blur, and occlusions:

| Metric | Target / Expected | Achieved Result | Status |
| :--- | :---: | :---: | :---: |
| **Color Accuracy (Random Forest)** | $\ge 95.0\%$ | **98.9%** (vs. 79.6% HSL baseline) | ✅ Meets target |
| **Bag F1 / Recall (Gradient Boosting)** | Recall $\ge 98.5\%$ | F1 **0.958** · Recall **93.5%** · AUC **0.992** | ⚠️ Needs improvement |
| **Pair Recall at threshold $\theta = 0.20$** | $> 98.5\%$ | **97.0%** | ⚠️ Operational trade-off |
| **False Alarms on Unchanged Pairs ($\theta = 0.20$)** | $\le 20.0\%$ | **16.3%** | ✅ Meets target |
| **Inference Latency per Person** | $< 1\,200\text{ ms}$ | **~44 ms** (Python model) | ✅ Meets target |

### Key Findings & Documented Limitations
- **Sensitivity vs. Operator Fatigue:** Lowering $\theta$ to `0.05` increases average recall to `98.6%`, but drives false alarms up to `47.3%`. The **`0.20` (Balanced)** threshold keeps false alarms within manageable operational review capacity (`16.3%`).
- **Challenging Edge Cases:** Visually similar colors (`red` vs. `burgundy`, `black` vs. `gray`) and backpacks matching the garment color hinder visual separation.
- **Synthetic-to-Real Gap:** The notebook serves as an optimistic upper bound and simulated MLOps architecture (`ServicioInferencia` + extreme-lighting *data drift* monitoring). Production deployment envisions training on anonymized real-world datasets and dedicated detectors (e.g., YOLOv8 on an Edge server).

---

## 🔒 Privacy & Ethical Principles

- **Local Processing:** Camera captures on the web platform are analyzed entirely inside the client browser and stored in `localStorage`, without transmitting images to external servers.
- **Biometric Data Protection:** This prototype operates exclusively on visual attributes (clothing, accessories, and bags). When integrating the facial recognition module in the full architecture, protected handling and purging of sensitive biometric data are planned in compliance with Chilean Law No. 19.628 on the Protection of Private Life.
- **Mandatory Human Oversight:** The system never blocks or sanctions autonomously; every alert requires on-site verification by a human operator.
