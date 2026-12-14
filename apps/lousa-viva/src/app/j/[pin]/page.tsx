import { StudentControllerClient } from "@/components/StudentControllerClient";
import { lookupRealtimeRoom } from "@/lib/room-provisioning";
import { getRealtimeWsUrl } from "@/lib/env";

export function generateStaticParams() {
  return [{ pin: "000000" }];
}

interface StudentJoinPageProps {
  params: Promise<{ pin: string }>;
}

export default async function StudentJoinPage({
  params,
}: StudentJoinPageProps) {
  const { pin } = await params;
  const isStaticBuild = process.env.NEXT_STATIC_EXPORT === "true";
  const room = isStaticBuild ? null : await lookupRealtimeRoom(pin);

  return (
    <StudentControllerClient
      pin={pin}
      roomExists={room !== null}
      realtimeWsUrl={room?.realtimeWsUrl ?? getRealtimeWsUrl()}
    />
  );
}
