import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type UserProfile = {
  id: string;
  company_id: string;
  full_name: string;
  email: string | null;
  is_active: boolean;
  roles?: { name: string } | null;
  companies?: { name: string } | null;
};

interface AuthContextType {
  session: Session | null;
  profile: UserProfile | null;
  isLoading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  profile: null,
  isLoading: true,
  error: null,
  signOut: async () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  const loadProfile = useCallback(async (currentSession: Session) => {
    try {
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select(`
          id,
          company_id,
          full_name,
          email,
          is_active,
          roles ( name ),
          companies ( name )
        `)
        .eq('auth_user_id', currentSession.user.id)
        .single();

      if (profileError) {
        console.error('Erreur lors de la récupération du profil:', profileError);
        setError("Impossible de charger le profil utilisateur.");
        await signOut();
        return;
      }

      if (!data) {
        setError("Profil utilisateur introuvable.");
        await signOut();
        return;
      }

      if (data.is_active === false) {
        setError("Votre compte a été désactivé. Veuillez contacter l'administrateur.");
        await signOut();
        return;
      }

      // Supabase fetch returns roles and companies either as arrays or single objects depending on relationship.
      // In the schema, role_id and company_id are single references, so it should be objects.
      // But let's safely cast it.
      const userProfile: UserProfile = {
        id: data.id,
        company_id: data.company_id,
        full_name: data.full_name,
        email: data.email,
        is_active: data.is_active,
        roles: Array.isArray(data.roles) ? data.roles[0] : data.roles,
        companies: Array.isArray(data.companies) ? data.companies[0] : data.companies,
      };

      setProfile(userProfile);
      setError(null);
    } catch (err) {
      console.error('Erreur inattendue:', err);
      setError("Une erreur est survenue lors de la connexion.");
      await signOut();
    } finally {
      setIsLoading(false);
    }
  }, [signOut]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      if (currentSession) {
        loadProfile(currentSession);
      } else {
        setIsLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      if (currentSession) {
        loadProfile(currentSession);
      } else {
        setProfile(null);
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [loadProfile]);

  return (
    <AuthContext.Provider value={{ session, profile, isLoading, error, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth doit être utilisé à l\'intérieur d\'un AuthProvider');
  }
  return context;
};
