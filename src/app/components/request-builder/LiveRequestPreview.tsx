import type { RequestBuilderBlock } from "../../data/courseData";
import type { WorkbenchState } from "./types";

interface LiveRequestPreviewProps {
  workbench: WorkbenchState;
  getBlock: (id: string | null) => RequestBuilderBlock | undefined;
}

export function LiveRequestPreview({ workbench, getBlock }: LiveRequestPreviewProps) {
  const method = getBlock(workbench.method)?.value;
  const endpoint = getBlock(workbench.endpoint)?.value;
  const headers = workbench.headers.map(id => getBlock(id)).filter(Boolean) as RequestBuilderBlock[];
  const body = getBlock(workbench.body)?.value;

  return (
    <div
      style={{
        borderRadius: 18,
        border: "1.5px solid #E6E1D8",
        background: "#1C1B2A",
        color: "#E5E7EB",
        overflow: "hidden",
        boxShadow: "0 12px 28px rgba(28,27,42,.12)",
      }}
    >
      <div
        style={{
          padding: "12px 14px",
          borderBottom: "1px solid rgba(255,255,255,.08)",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: "#F87171",
          }}
        />
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#FBBF24" }} />
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#34D399" }} />
        <span
          style={{
            marginLeft: 6,
            fontFamily: "var(--atl-font-body)",
            fontSize: 11,
            fontWeight: 850,
            color: "#A7B0C0",
            textTransform: "uppercase",
            letterSpacing: ".08em",
          }}
        >
          Live request
        </span>
      </div>

      <pre
        aria-label="Generated request preview"
        style={{
          margin: 0,
          padding: 16,
          minHeight: 170,
          fontFamily: "monospace",
          fontSize: 13,
          lineHeight: 1.75,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
        }}
      >
        <span style={{ color: method ? "#93C5FD" : "#6B7280" }}>{method ?? "[METHOD]"}</span>
        <span style={{ color: "#9CA3AF" }}> </span>
        <span style={{ color: endpoint ? "#FCD34D" : "#6B7280" }}>{endpoint ?? "[ENDPOINT]"}</span>
        {"\n"}
        {headers.length > 0 ? (
          headers.map(header => (
            <span key={header.id}>
              <span style={{ color: "#6EE7B7" }}>{header.value}</span>
              {"\n"}
            </span>
          ))
        ) : (
          <span style={{ color: "#6B7280" }}>[HEADERS]</span>
        )}
        {"\n"}
        {body ? (
          <span style={{ color: "#F9A8D4" }}>{body}</span>
        ) : (
          <span style={{ color: "#6B7280" }}>[BODY]</span>
        )}
      </pre>
    </div>
  );
}

