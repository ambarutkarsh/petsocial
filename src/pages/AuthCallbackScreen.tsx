import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { isAdminEmail } from "@/lib/admin";
import { supabase } from "@/integrations/supabase/client";
import { consumeReturnPath, sanitizeReturnPath, setReturnPath } from "@/lib/returnPath";

const AuthCallbackScreen = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading, isNewGoogleUser } = useAuth();

  useEffect(() => {
    const next = sanitizeReturnPath(searchParams.get("next"));
    if (next) setReturnPath(next);
  }, [searchParams]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate("/auth", { replace: true });
      return;
    }
    if (isAdminEmail(user.email)) {
      navigate("/admin", { replace: true });
      return;
    }
    if (isNewGoogleUser) {
      navigate("/complete-registration", { replace: true });
      return;
    }

    let cancelled = false;
    (supabase as any).rpc("get_my_profile").then(({ data: rpcData }: any) => {
      if (cancelled) return;
      const profile = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (!profile?.full_name || profile.full_name === "PawSocial User") {
        navigate("/complete-registration", { replace: true });
      } else {
        navigate(consumeReturnPath("/"), { replace: true });
      }
    });
    return () => { cancelled = true; };
  }, [user, loading, isNewGoogleUser, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center animate-pulse">
        <span className="text-2xl">🐾</span>
      </div>
    </div>
  );
};

export default AuthCallbackScreen;