"use client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
const url = process.env.NEXT_PUBLIC_CONVEX_URL;
const client = url ? new ConvexReactClient(url) : null;
export default function Provider({ children }: { children: React.ReactNode }) {
  return client ? (
    <ConvexProvider client={client}>{children}</ConvexProvider>
  ) : (
    children
  );
}
