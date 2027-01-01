"use client";

import { useState } from "react";
import {
  useDetectedOs,
  type Os,
} from "@/app/claude-code-statusline-generator/_components/output-os";
import { OutputOsTabs } from "@/app/claude-code-statusline-generator/_components/output-os-tabs";
import { FIX_WAYS } from "./fix-data";
import FixWayCard from "./fix-way";

export default function FixWays() {
  const detected = useDetectedOs();
  const [picked, setPicked] = useState<Os | null>(null);
  const os = picked ?? detected;

  return (
    <>
      <div className="mb-7 flex justify-center noscript:hidden">
        <OutputOsTabs value={os} onChange={setPicked} />
      </div>
      <div className="grid gap-6">
        {FIX_WAYS.map((way) => (
          <div
            key={way.name}
            className={`min-w-0 ${way.systems.includes(os) ? "" : "hidden noscript:block"}`}
          >
            <FixWayCard {...way} />
          </div>
        ))}
      </div>
    </>
  );
}
