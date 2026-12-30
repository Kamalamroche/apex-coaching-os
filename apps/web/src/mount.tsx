import "@apex/ui/styles.css";
import "@apex/ui/motion.css";
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { listenForNotificationTaps } from "./app/native";

export function mount(app: ReactElement) {
  const el = document.getElementById("root");
  if (!el) throw new Error("#root missing");
  listenForNotificationTaps();
  createRoot(el).render(<StrictMode>{app}</StrictMode>);
}
