import type { RequestBuilderBlock, RequestBuilderSlot } from "../../data/courseData";

export type WorkbenchState = {
  method: string | null;
  endpoint: string | null;
  headers: string[];
  body: string | null;
};

export type DragState = {
  blockId: string;
  x: number;
  y: number;
};

export type ServerResponse = {
  status: number;
  statusText: string;
  title: string;
  message: string;
  bodyLines: string[];
  tone: "success" | "warning" | "error";
  createdUser?: string;
  createdProductId?: number;
  highlightKind?: "users" | "products" | "path" | "header" | "body";
};

export type DatabaseState = {
  users: Array<{ id: number; name: string; fresh?: boolean }>;
  products: Array<{ id: number; name: string; fresh?: boolean }>;
};

export type SlotDropHandler = (slot: RequestBuilderSlot, block: RequestBuilderBlock) => boolean;

export const EMPTY_WORKBENCH: WorkbenchState = {
  method: null,
  endpoint: null,
  headers: [],
  body: null,
};

