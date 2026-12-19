import type { Metadata } from "next";
import { Specimen } from "@/components/system/specimen";

// Design-system specimen for reviewers and screenshots. Not linked from the app.
export const metadata: Metadata = {
  title: "Design system - StudySprint AI",
  robots: { index: false, follow: false },
};

export default function DesignPage() {
  return <Specimen />;
}
