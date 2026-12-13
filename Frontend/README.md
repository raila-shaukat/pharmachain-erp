*PharmaChain - Frontend*

React + TypeScript + Vite + Tailwind CSS user interface for the PharmaChain pharmacy ERP. It talks to the Express + MySQL API in the Backend folder.

*Run locally*
Start the backend first (see ../Backend/README.md), it runs on http://localhost:3000.
In this folder:
bash
npm install
npm run dev
Open the link shown in the terminal. In development, API calls are forwarded to the backend automatically (see vite.config.ts).
Optional settings

Copy .env.example to .env only if your backend runs on a different address, and set VITE_API_BASE_URL.

Build for production
bash
npm run build

The output is created in the dist folder.
