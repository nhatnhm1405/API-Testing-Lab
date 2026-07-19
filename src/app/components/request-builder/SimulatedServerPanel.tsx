import { AnimatePresence, motion } from "motion/react";
import { Database, Send, Server, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { ServerResponse } from "./types";

interface SimulatedServerPanelProps {
  sending: boolean;
  response: ServerResponse | null;
}

function statusStyle(tone: ServerResponse["tone"] | "empty") {
  if (tone === "success") return { bg: "#ECFDF3", border: "#BBF7D0", text: "#15803D", dot: "#22C55E" };
  if (tone === "error") return { bg: "#FFF1F2", border: "#FECDD3", text: "#9F1239", dot: "#F43F5E" };
  if (tone === "warning") return { bg: "#FFF7ED", border: "#FED7AA", text: "#92400E", dot: "#F97316" };
  return { bg: "#F8F7F4", border: "#E6E1D8", text: "#8D8792", dot: "#C7BFB6" };
}

export function SimulatedServerPanel({ sending, response }: SimulatedServerPanelProps) {
  const colors = statusStyle(response?.tone ?? "empty");

  return (
    <div
      style={{
        borderRadius: 18,
        border: `1.5px solid ${colors.border}`,
        background: response ? colors.bg : "#FFFFFF",
        boxShadow: response ? `0 14px 30px ${colors.dot}1F` : "0 10px 24px rgba(28,27,42,.06)",
        overflow: "hidden",
        minHeight: 292,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          padding: "13px 15px",
          borderBottom: "1px solid rgba(28,27,42,.07)",
          display: "flex",
          alignItems: "center",
          gap: 9,
          color: colors.text,
        }}
      >
        <Server size={17} strokeWidth={2.5} />
        <span
          style={{
            fontFamily: "var(--atl-font-body)",
            fontSize: 11,
            fontWeight: 900,
            letterSpacing: ".08em",
            textTransform: "uppercase",
          }}
        >
          Simulated server
        </span>
      </div>

      <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
        <AnimatePresence mode="wait">
          {sending ? (
            <motion.div
              key="sending"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              style={{ flex: 1, display: "grid", placeItems: "center" }}
            >
              <div style={{ width: "100%", maxWidth: 360 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <EndpointBox label="Client" icon={<Send size={20} />} />
                  <div style={{ flex: 1, height: 3, borderRadius: 999, background: "#E6E1D8", position: "relative" }}>
                    <motion.div
                      initial={{ left: 0, scale: 0.7 }}
                      animate={{ left: "calc(100% - 18px)", scale: [0.7, 1.15, 1] }}
                      transition={{ duration: 0.56, ease: [0.16, 1, 0.3, 1] }}
                      style={{
                        position: "absolute",
                        top: -8,
                        width: 18,
                        height: 18,
                        borderRadius: 999,
                        background: "linear-gradient(135deg,#2E5BFF,#EC4899)",
                        boxShadow: "0 0 18px rgba(236,72,153,.42)",
                      }}
                    />
                  </div>
                  <EndpointBox label="Server" icon={<Database size={20} />} />
                </div>
                <p
                  style={{
                    margin: "18px 0 0",
                    textAlign: "center",
                    fontFamily: "var(--atl-font-body)",
                    fontSize: 13,
                    fontWeight: 750,
                    color: "#6B6A7B",
                  }}
                >
                  Server is reading method, path, headers and body...
                </p>
              </div>
            </motion.div>
          ) : response ? (
            <motion.div
              key={`${response.status}-${response.title}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    borderRadius: 999,
                    border: `2px solid ${colors.border}`,
                    background: "#FFFFFF",
                    padding: "7px 13px",
                    color: colors.text,
                    fontFamily: "var(--atl-font-body)",
                    fontSize: 14,
                    fontWeight: 900,
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: "50%", background: colors.dot }} />
                  {response.status} {response.statusText}
                </div>
                <span style={{ fontFamily: "monospace", fontSize: 12, color: "#9A958F" }}>127 ms</span>
              </div>

              <div>
                <div
                  style={{
                    fontFamily: "var(--atl-font-display)",
                    fontSize: 17,
                    fontWeight: 850,
                    color: colors.text,
                    marginBottom: 4,
                    lineHeight: 1.2,
                  }}
                >
                  {response.title}
                </div>
                <p
                  style={{
                    margin: 0,
                    fontFamily: "var(--atl-font-body)",
                    fontSize: 13,
                    fontWeight: 650,
                    color: colors.text,
                    lineHeight: 1.45,
                  }}
                >
                  {response.message}
                </p>
              </div>

              <pre
                style={{
                  margin: 0,
                  borderRadius: 14,
                  background: "#1C1B2A",
                  color: "#D1D5DB",
                  padding: 14,
                  minHeight: 112,
                  overflow: "auto",
                  fontFamily: "monospace",
                  fontSize: 12,
                  lineHeight: 1.7,
                }}
              >
                {response.bodyLines.map((line, index) => (
                  <motion.div
                    key={`${line}-${index}`}
                    initial={{ opacity: 0, x: -5 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.14, delay: index * 0.04 }}
                  >
                    {line}
                  </motion.div>
                ))}
              </pre>
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                flex: 1,
                border: "2px dashed #E6E1D8",
                borderRadius: 16,
                display: "grid",
                placeItems: "center",
                padding: 24,
                textAlign: "center",
                color: "#A7A3AD",
              }}
            >
              <div>
                <TriangleAlert size={30} strokeWidth={2.2} />
                <p style={{ margin: "10px 0 0", fontFamily: "var(--atl-font-body)", fontSize: 13, fontWeight: 750 }}>
                  Build the request, then press Send.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function EndpointBox({ label, icon }: { label: string; icon: ReactNode }) {
  return (
    <div
      style={{
        width: 72,
        minHeight: 62,
        borderRadius: 16,
        border: "1.5px solid #E6E1D8",
        background: "#FFFFFF",
        display: "grid",
        placeItems: "center",
        gap: 5,
        color: "#6B6A7B",
        boxShadow: "0 7px 18px rgba(28,27,42,.08)",
      }}
    >
      {icon}
      <span style={{ fontFamily: "var(--atl-font-body)", fontSize: 11, fontWeight: 850 }}>{label}</span>
    </div>
  );
}
