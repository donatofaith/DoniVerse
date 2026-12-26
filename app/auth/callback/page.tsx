import { Suspense } from "react";
import AuthCallbackClient from "./AuthCallbackClient";

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<main className="flex min-h-[100dvh] items-center justify-center bg-[#08110c] text-white">Confirming your account…</main>}>
      <AuthCallbackClient />
    </Suspense>
  );
}
