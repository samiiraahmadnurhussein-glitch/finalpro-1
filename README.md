# 📡 ExamSync - Centralized Exam Management System

ExamSync waa nidaam loogu talagalay in lagu maareeyo waqtiga imtixaannada si toos ah (Real-time). Nidaamkan wuxuu hubinayaa in dhammaan hoolalka imtixaanka ay ka socoto hal saacad oo qumman (Master Clock), taas oo ka baajinaysa machadka khaladaadka bini-aadamka iyo is-daba-marinta waqtiga.

## 🚀 Tilmaamaha Muhiimka ah (Features)
- **Centralized Control:** Admin-ka ayaa hal meel ka xukuma bilaabista iyo joojinta imtixaanka.
- **Real-Time Sync:** Waxaa loo isticmaalay WebSockets (Socket.io) si dhammaan qalabka kuxiran ay isku mar u helaan macluumaadka.
- **Sound Alerts:** Digniino maqal ah marka imtixaanku bilaabmo, marka 5 daqiiqo u hartay, iyo marka uu dhamaado.
- **Master Clock:** Dhammaan hoolalka waxay ku xiran yihiin saacadda Server-ka, iyadoo laga gudbayo saacadaha qallocan ee taleefannada ama PC-yada gaarka ah.

## 📁 Qaab-dhismeedka Folder-ka
```text
exam-sync-system/
├── backend/                # Node.js Server (Automated Time & Logic)
│   ├── server.js           # Main Entry Point
│   ├── routes/             # API Endpoints
│   └── utils/              # Sync Utilities
├── frontend-admin/         # Dashboard-ka Maamulaha (Start/Stop Control)
└── frontend-invigilator/    # Dashbaord-ka Kormeeraha (Live Countdown & Alerts)
```

## 🛠️ Sida loo rakibo (Installation)

### 1. Rakib Node.js
Soo deji oo rakib [Node.js (LTS)](https://nodejs.org/).

### 2. Rakib Dependencies
Fur terminal-ka (CMD ama PowerShell), u gudub folder-ka backend-ka, ka dibna qor:
```bash
cd exam-sync-system/backend
npm install
```

### 3. Kici Server-ka
Marka rakibaaddu dhamaato, kici server-ka adiga oo qoraya:
```bash
node server.js
```

## 🖥️ Sida loo isticmaalo
1.  **Server:** Hubi in Server-ku uu ka ordayo `http://localhost:3000`.
2.  **Admin Portal:** Furo `frontend-admin/index.html`. Geli magaca imtixaanka iyo waqtiga, ka dibna guji "Biloow".
3.  **Kormeeraha (Invigilator):** Furo `frontend-invigilator/index.html` dhammaan qalabka hoolalka yaala. Waxay si toos ah u heli doonaan tirinta waqtiga.

---

**Developed with ❤️ for Academic Excellence.**
