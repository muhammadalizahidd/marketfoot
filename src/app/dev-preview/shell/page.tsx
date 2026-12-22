import { notFound } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";

/** Development-only visual harness: renders the shell with fixture data so it can be compared with Figma. */
export default function ShellPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AppShell
      username="APE931301987"
      budget={2_100_000}
      lockedAccount={0}
      squadValue={108_530_000}
      leaderboard={[
        { gamerId: "00000000-0000-0000-0000-000000000001", rank: 1, delta: 3, username: "Petarmouillé", wealth: 123_580_000, isMe: false },
        { gamerId: "00000000-0000-0000-0000-000000000002", rank: 1, delta: 88, username: "Trutlejdkks9…", wealth: 122_880_000, isMe: false },
        { gamerId: "00000000-0000-0000-0000-000000000003", rank: 1, delta: -1, username: "Jilou89", wealth: 122_460_000, isMe: false },
        { gamerId: "00000000-0000-0000-0000-000000000004", rank: 4, delta: 2, username: "APE931301987", wealth: 123_170_000, isMe: true },
        { gamerId: "00000000-0000-0000-0000-000000000005", rank: 5, delta: 3, username: "Oscarrrito", wealth: 120_870_000, isMe: false },
        { gamerId: "00000000-0000-0000-0000-000000000006", rank: 6, delta: -2, username: "Francas67", wealth: 120_120_000, isMe: false },
      ]}
    >
      <main className="app-page" style={{ minHeight: 700 }} />
    </AppShell>
  );
}
