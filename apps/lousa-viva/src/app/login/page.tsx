import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  return (
    <div className="min-h-screen bg-slate-50">
      <LoginClient rawNext={params.next} />
    </div>
  );
}
