import { StudentControllerClient } from "@/components/StudentControllerClient";

export function generateStaticParams() {
  return [{ pin: "000000" }];
}

interface StudentJoinPageProps {
  params: Promise<{ pin: string }>;
}

export default async function StudentJoinPage({ params }: StudentJoinPageProps) {
  const { pin } = await params;
  return <StudentControllerClient pin={pin} />;
}
