import type { Metadata } from "next";
import { StudentPortal } from "@/components/ClientOnly";

export const metadata: Metadata = { title: "Rabit · Öğrenci" };

export default function StudentPage() {
  return <StudentPortal />;
}
