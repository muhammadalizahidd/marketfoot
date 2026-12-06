import type { ReactNode } from "react";

/** Each auth page renders its own header and <main> (src/app/(auth)/connexion/page.tsx). */
export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <>{children}</>;
}
