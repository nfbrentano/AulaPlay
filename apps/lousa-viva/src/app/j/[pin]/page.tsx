import { StudentModeDisabledNotice } from "@/components/StudentModeDisabledNotice";

export function generateStaticParams() {
  return [{ pin: "000000" }];
}

export default function StudentJoinPage() {
  return <StudentModeDisabledNotice />;
}
