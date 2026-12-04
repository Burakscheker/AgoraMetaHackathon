"use client";

import { useApp } from "@/lib/store";
import { BUNNY_NAME, MAX_AGE, MIN_AGE } from "@/lib/types";
import { Card } from "./Card";

const AGES = Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => MIN_AGE + i);

export function ProfileForm() {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);

  return (
    <Card title="Çocuk profili" subtitle={`${BUNNY_NAME} konuşmasını bu bilgilere göre ayarlar`}>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-[#666]">Ad</span>
          <input
            value={profile.name}
            maxLength={40}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            placeholder="ör. Ela"
            className="w-full rounded-lg border border-black/15 px-3 py-2 text-[#191919] outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[#666]">Yaş</span>
          <select
            value={profile.age}
            onChange={(e) => setProfile({ ...profile, age: Number(e.target.value) })}
            className="rounded-lg border border-black/15 bg-white px-3 py-2 text-[#191919] outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          >
            {AGES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Card>
  );
}
