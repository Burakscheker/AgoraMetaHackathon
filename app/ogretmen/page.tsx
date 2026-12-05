import type { Metadata } from "next";
import { TeacherPortal } from "@/components/ClientOnly";

export const metadata: Metadata = { title: "Rabit · Öğretmen paneli" };

export default function TeacherPage() {
  return <TeacherPortal />;
}
