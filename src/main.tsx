import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { registerServiceWorker } from "./app-install";
import { reloadWhenOutdated, switchToNewVersionAtOpening } from "./app-version";
import { startTheme } from "./theme";
import { startVisitCount } from "./visits";

// Prima di React, che può cambiare l'indirizzo della pagina.
startVisitCount();
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
registerServiceWorker();
switchToNewVersionAtOpening();
reloadWhenOutdated();
startTheme();
