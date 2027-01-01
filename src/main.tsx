import React from "react";
import ReactDOM from "react-dom/client";
import { useWorkspace } from "./store/workspace-store";
import { ReactFlowProvider } from "@xyflow/react";
import App from "./components/workspace/App";
import "@xyflow/react/dist/style.css";
import "./styles/styles.css";
import "./styles/workspace.css";

import "./styles/diagram.css";

void useWorkspace.getState().loadPricing();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ReactFlowProvider>
      <App />
    </ReactFlowProvider>
  </React.StrictMode>,
);
