import { Suspense } from "react";
import { ParityTerminal } from "@/components/ParityTerminal";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#121214] text-[#9B9BA6] flex items-center justify-center text-sm">
          Loading RWA Parity...
        </div>
      }
    >
      <ParityTerminal />
    </Suspense>
  );
}
