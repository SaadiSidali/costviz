import React from "react";
import ReactDOM from "react-dom/client";
import { useWorkspace } from "./workspace-store";
import { ReactFlowProvider } from "@xyflow/react";
import App from "./App";
import "@xyflow/react/dist/style.css";
import "./styles.css";
import "./workspace.css";

void useWorkspace.getState().loadPricing();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ReactFlowProvider>
      <App />
    </ReactFlowProvider>
  </React.StrictMode>,
);
