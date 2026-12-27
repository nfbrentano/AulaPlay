"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  onIdTokenChanged,
  signOut,
  type User,
} from "firebase/auth";
import {
  getFirebaseAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase-client";
import { shouldUseClientSideIngest } from "@/lib/client-ingest";
import {
  isProtectedTeacherPage,
  sanitizeNextPath,
} from "@/lib/firebase-auth-shared";
import { checkTeacherAccountActive } from "@/lib/teacher-firestore";
import { flushPendingAiUsage } from "@/lib/ai-usage-firestore";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  syncServerSession: (user: User) => Promise<boolean>;
  signOutTeacher: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  isConfigured: false,
  syncServerSession: async () => false,
  signOutTeacher: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const isStudentPath = pathname === "/j" || pathname.startsWith("/j/");
  const isConfigured = isFirebaseClientConfigured();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(
    isConfigured && !isStudentPath,
  );
  const lastSyncedTokenRef = useRef<string | null>(null);

  const syncServerSession = useCallback(async (firebaseUser: User) => {
    try {
      const idToken = await firebaseUser.getIdToken();
      if (!idToken) return false;
      if (shouldUseClientSideIngest()) {
        lastSyncedTokenRef.current = idToken;
        return true;
      }
      if (lastSyncedTokenRef.current === idToken) {
        return true;
      }
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (res.ok) {
        lastSyncedTokenRef.current = idToken;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    // Student routes (/j and /j/[pin]) never initialize Firebase Auth (LGPD & lightweight bundle)
    if (!isConfigured || isStudentPath) {
      setLoading(false);
      return;
    }

    const auth = getFirebaseAuth();
    const unsubscribe = onIdTokenChanged(auth, async (nextUser) => {
      if (nextUser) {
        const isActive = await checkTeacherAccountActive(nextUser.uid);
        if (!isActive) {
          lastSyncedTokenRef.current = null;
          await signOut(auth).catch(() => {});
          if (!shouldUseClientSideIngest()) {
            await fetch("/api/auth/session", { method: "DELETE" }).catch(
              () => {},
            );
          }
          setUser(null);
          setLoading(false);
          router.replace("/login?disabled=1");
          return;
        }
        setUser(nextUser);
        await syncServerSession(nextUser);
      } else {
        setUser(null);
        if (lastSyncedTokenRef.current) {
          lastSyncedTokenRef.current = null;
          if (!shouldUseClientSideIngest()) {
            await fetch("/api/auth/session", { method: "DELETE" }).catch(
              () => {},
            );
          }
        }
      }
      setLoading(false);

      if (!nextUser && isProtectedTeacherPage(pathname)) {
        const currentSearch =
          typeof window !== "undefined" ? window.location.search : "";
        const safeCurrent = sanitizeNextPath(`${pathname}${currentSearch}`);
        const encodedNext = encodeURIComponent(safeCurrent);
        router.replace(`/login?next=${encodedNext}`);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [isConfigured, isStudentPath, pathname, router, syncServerSession]);

  useEffect(() => {
    if (!isConfigured || !user?.uid) return;
    const uid = user.uid;
    void flushPendingAiUsage(uid);
    const onOnline = () => {
      void flushPendingAiUsage(uid);
    };
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
    };
  }, [isConfigured, user?.uid]);

  const signOutTeacher = useCallback(async () => {
    lastSyncedTokenRef.current = null;
    try {
      if (isConfigured) {
        await signOut(getFirebaseAuth());
      }
    } finally {
      if (!shouldUseClientSideIngest()) {
        await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
      }
      setUser(null);
      router.replace("/login");
    }
  }, [isConfigured, router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isConfigured,
        syncServerSession,
        signOutTeacher,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
