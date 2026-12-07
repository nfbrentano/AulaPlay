import { StudentControllerClient } from "@/components/StudentControllerClient";
import { lookupRealtimeRoom } from "@/lib/room-provisioning";
import { getRealtimeWsUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

interface StudentJoinPageProps {
  params: Promise<{ pin: string }>;
}

export default async function StudentJoinPage({
  params,
}: StudentJoinPageProps) {
  const { pin } = await params;
  const room = await lookupRealtimeRoom(pin);

  return (
    <StudentControllerClient
      pin={pin}
      roomExists={room !== null}
      realtimeWsUrl={room?.realtimeWsUrl ?? getRealtimeWsUrl()}
    />
  );
}
