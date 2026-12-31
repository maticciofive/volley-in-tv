import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { registerServiceWorker } from "./app-install";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
registerServiceWorker();
