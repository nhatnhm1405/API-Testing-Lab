import { motion } from "motion/react";
import { Boxes, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { DatabaseState, ServerResponse } from "./types";

interface VisualDatabaseProps {
  database: DatabaseState;
  highlightKind?: ServerResponse["highlightKind"];
}

export function VisualDatabase({ database, highlightKind }: VisualDatabaseProps) {
  return (
    <div
      style={{
        borderRadius: 18,
        border: "1.5px solid #E6E1D8",
        background: "#FFFFFF",
        boxShadow: "0 10px 24px rgba(28,27,42,.06)",
        padding: 14,
        display: "grid",
        gap: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          color: "#6B6A7B",
          fontFamily: "var(--atl-font-body)",
          fontSize: 11,
          fontWeight: 900,
          letterSpacing: ".08em",
          textTransform: "uppercase",
        }}
      >
        <Boxes size={16} strokeWidth={2.5} />
        Visual database
      </div>

      <Table
        title="users"
        icon={<Users size={15} />}
        active={highlightKind === "users"}
        rows={database.users.map(user => ({ id: user.id, label: user.name, fresh: user.fresh }))}
      />
      <Table
        title="products"
        icon={<Boxes size={15} />}
        active={highlightKind === "products"}
        rows={database.products.map(product => ({ id: product.id, label: product.name, fresh: product.fresh }))}
      />
    </div>
  );
}

function Table({
  title,
  icon,
  active,
  rows,
}: {
  title: string;
  icon: ReactNode;
  active: boolean;
  rows: Array<{ id: number; label: string; fresh?: boolean }>;
}) {
  return (
    <div
      style={{
        borderRadius: 14,
        border: `1.5px solid ${active ? "#86EFAC" : "#ECE8E1"}`,
        background: active ? "#ECFDF5" : "#FAFAF9",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "8px 10px",
          display: "flex",
          alignItems: "center",
          gap: 7,
          color: active ? "#047857" : "#8D8792",
          fontFamily: "monospace",
          fontSize: 12,
          fontWeight: 850,
          borderBottom: "1px solid rgba(28,27,42,.06)",
        }}
      >
        {icon}
        {title}
      </div>
      <div style={{ display: "grid" }}>
        {rows.map(row => (
          <motion.div
            key={row.id}
            layout
            initial={row.fresh ? { opacity: 0, x: -8, backgroundColor: "#DCFCE7" } : false}
            animate={{ opacity: 1, x: 0, backgroundColor: row.fresh ? ["#DCFCE7", "#FFFFFF"] : "#FFFFFF" }}
            transition={{ duration: row.fresh ? 0.72 : 0.16, ease: "easeOut" }}
            style={{
              display: "grid",
              gridTemplateColumns: "48px minmax(0,1fr)",
              gap: 8,
              padding: "7px 10px",
              borderTop: "1px solid #F2EFEA",
              fontFamily: "var(--atl-font-body)",
              fontSize: 12,
              fontWeight: 750,
              color: "#1C1B2A",
            }}
          >
            <span style={{ color: "#9A958F", fontFamily: "monospace" }}>#{row.id}</span>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.label}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
