import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActivityCategory,
  ActivityLocation,
  ActivityLog,
  LegacyLocalSummary,
  PageRoute,
  ToastNotice,
  UploadableDraftPhoto,
  UserProfile,
  UserRole,
} from './types';
import { isSupabaseConfigured } from './lib/supabase';
import {
  fetchOrBuildProfile,
  getActiveSession,
  signOutUser,
  subscribeToAuthChanges,
} from './services/authService';
import {
  activityService,
  detectLegacyLocalLogs,
  dismissLegacyLocalLogs,
  migrateLegacyLogsToCloud,
} from './services/activityService';
import { AppShell } from './components/AppShell';
import { MasterKegiatanModal } from './components/MasterKegiatanModal';
import { DeveloperAccountsModal } from './components/DeveloperAccountsModal';
import { ToastBanner } from './components/ToastBanner';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CatatKegiatanPage } from './pages/CatatKegiatanPage';
import { RekapPdfPage } from './pages/RekapPdfPage';

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [activeRoute, setActiveRoute] = useState<PageRoute>('dashboard');
  const [categories, setCategories] = useState<ActivityCategory[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);

  const [isMasterOpen, setIsMasterOpen] = useState(false);
  const [isAccountsOpen, setIsAccountsOpen] = useState(false);

  const [legacySummary, setLegacySummary] = useState<LegacyLocalSummary | null>(null);
  const [isMigratingLegacy, setIsMigratingLegacy] = useState(false);

  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: ToastNotice['type'], message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({
      id: `${Date.now()}`,
      type,
      message,
    });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  const loadWorkspaceData = useCallback(
    async (activeProfile: UserProfile) => {
      setIsLoadingData(true);
      try {
        const [loadedCategories, loadedLogs] = await Promise.all([
          activityService.getCategories(),
          activityService.getLogs(),
        ]);
        setCategories(loadedCategories);
        setLogs(loadedLogs);

        if (activeProfile.role === 'developer') {
          try {
            const loadedProfiles = await activityService.listProfiles();
            setProfiles(loadedProfiles);
          } catch {
            setProfiles([activeProfile]);
          }
        } else {
          setProfiles([activeProfile]);
        }

        const detectedLegacy = detectLegacyLocalLogs();
        setLegacySummary(detectedLegacy);
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Gagal memuat data dari Supabase.'
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    [showToast]
  );

  // Restore session on boot and stay synced across tabs / refresh
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;

    async function bootAuth() {
      try {
        const session = await getActiveSession();
        if (!mounted) return;
        if (session?.user) {
          const loadedProfile = await fetchOrBuildProfile(
            session.user.id,
            session.user.email ?? ''
          );
          if (!mounted) return;
          setProfile(loadedProfile);
          await loadWorkspaceData(loadedProfile);
        }
      } catch {
        if (mounted) {
          setProfile(null);
        }
      } finally {
        if (mounted) {
          setAuthChecking(false);
        }
      }
    }

    void bootAuth();

    const unsubscribe = subscribeToAuthChanges((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setProfile(null);
        setLogs([]);
        setCategories([]);
        setProfiles([]);
        setActiveRoute('dashboard');
      } else if (event === 'SIGNED_IN') {
        void (async () => {
          try {
            const loadedProfile = await fetchOrBuildProfile(
              session.user.id,
              session.user.email ?? ''
            );
            if (!mounted) return;
            setProfile(loadedProfile);
            await loadWorkspaceData(loadedProfile);
          } catch {
            // Keep existing state if silent refresh fails
          }
        })();
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [loadWorkspaceData]);

  const handleLoginSuccess = useCallback(
    async (loggedInProfile: UserProfile) => {
      setProfile(loggedInProfile);
      setActiveRoute('dashboard');
      await loadWorkspaceData(loggedInProfile);
      showToast('success', `Selamat datang, ${loggedInProfile.fullName}.`);
    },
    [loadWorkspaceData, showToast]
  );

  const handleLogout = useCallback(async () => {
    try {
      await signOutUser();
      setProfile(null);
      setLogs([]);
      setCategories([]);
      setProfiles([]);
      setIsMasterOpen(false);
      setIsAccountsOpen(false);
      setActiveRoute('dashboard');
      showToast('info', 'Anda telah keluar dari akun.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal logout.');
    }
  }, [showToast]);

  const handleAddCategory = useCallback(
    async (name: string): Promise<ActivityCategory> => {
      const created = await activityService.addCategory(name, profile?.id);
      const refreshed = await activityService.getCategories();
      setCategories(refreshed);
      showToast('success', `Kegiatan "${created.name}" ditambahkan ke Master.`);
      return created;
    },
    [profile?.id, showToast]
  );

  const handleUpdateCategory = useCallback(
    async (id: string, name: string): Promise<void> => {
      await activityService.updateCategory(id, name);
      const [refreshedCategories, refreshedLogs] = await Promise.all([
        activityService.getCategories(),
        activityService.getLogs(),
      ]);
      setCategories(refreshedCategories);
      setLogs(refreshedLogs);
      showToast('success', 'Nama kegiatan berhasil diperbarui.');
    },
    [showToast]
  );

  const handleDeleteCategory = useCallback(
    async (id: string): Promise<void> => {
      await activityService.deleteCategory(id);
      const refreshed = await activityService.getCategories();
      setCategories(refreshed);
      showToast('info', 'Kegiatan dihapus dari Master.');
    },
    [showToast]
  );

  const handleChangeUserRole = useCallback(
    async (userId: string, role: UserRole): Promise<void> => {
      await activityService.updateProfileRole(userId, role);
      const refreshedProfiles = await activityService.listProfiles();
      setProfiles(refreshedProfiles);
      showToast('success', 'Role pengguna berhasil diperbarui.');
    },
    [showToast]
  );

  const handleCreateLog = useCallback(
    async (payload: {
      categoryId: string | null;
      activityName: string;
      description: string;
      photos: UploadableDraftPhoto[];
      location: ActivityLocation;
    }): Promise<void> => {
      if (!profile) {
        throw new Error('Sesi berakhir. Silakan login kembali.');
      }

      const created = await activityService.createLog({
        userId: profile.id,
        categoryId: payload.categoryId,
        activityName: payload.activityName,
        description: payload.description,
        photos: payload.photos,
        location: payload.location,
        createdAt: new Date().toISOString(),
      });
      const refreshed = await activityService.getLogs();
      setLogs(refreshed);
      showToast('success', `Laporan "${created.activityName}" berhasil disimpan ke cloud.`);
      setActiveRoute('dashboard');
      window.scrollTo({ top: 0 });
    },
    [profile, showToast]
  );

  const handleUpdateDescription = useCallback(
    async (id: string, description: string): Promise<void> => {
      await activityService.updateLogDescription(id, description);
      const refreshed = await activityService.getLogs();
      setLogs(refreshed);
      showToast('success', 'Deskripsi laporan berhasil diperbarui.');
    },
    [showToast]
  );

  const handleDeleteLog = useCallback(
    async (log: ActivityLog): Promise<void> => {
      await activityService.deleteLog(log);
      const refreshed = await activityService.getLogs();
      setLogs(refreshed);
      showToast('info', 'Laporan kegiatan dan foto cloud telah dihapus.');
    },
    [showToast]
  );

  const handleMigrateLegacy = useCallback(async () => {
    if (!profile || !legacySummary || isMigratingLegacy) return;
    setIsMigratingLegacy(true);
    try {
      const migratedCount = await migrateLegacyLogsToCloud(
        profile.id,
        legacySummary.logs
      );
      setLegacySummary(null);
      await loadWorkspaceData(profile);
      showToast(
        'success',
        `${migratedCount} laporan lama berhasil dimigrasikan ke cloud.`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal memigrasikan data lama.'
      );
    } finally {
      setIsMigratingLegacy(false);
    }
  }, [profile, legacySummary, isMigratingLegacy, loadWorkspaceData, showToast]);

  const handleDismissLegacy = useCallback(() => {
    dismissLegacyLocalLogs();
    setLegacySummary(null);
  }, []);

  const handleNavigate = (route: PageRoute) => {
    setActiveRoute(route);
    window.scrollTo({ top: 0 });
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <p className="text-sm text-slate-600">Memeriksa sesi akun...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <>
        <LoginPage onLoginSuccess={(p) => void handleLoginSuccess(p)} />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const isDeveloper = profile.role === 'developer';

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        profile={profile}
        onNavigate={handleNavigate}
        onOpenMaster={() => setIsMasterOpen(true)}
        onOpenAccounts={() => setIsAccountsOpen(true)}
        onLogout={() => void handleLogout()}
        masterCount={categories.length}
        accountsCount={profiles.length}
      >
        {isLoadingData ? (
          <div className="space-y-4">
            <div className="h-8 w-48 bg-slate-200 rounded animate-pulse" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="h-24 bg-white border border-slate-200 rounded-md" />
              <div className="h-24 bg-white border border-slate-200 rounded-md" />
              <div className="h-24 bg-white border border-slate-200 rounded-md" />
              <div className="h-24 bg-white border border-slate-200 rounded-md" />
            </div>
            <div className="h-64 bg-white border border-slate-200 rounded-md" />
          </div>
        ) : activeRoute === 'dashboard' ? (
          <DashboardPage
            logs={logs}
            isDeveloper={isDeveloper}
            legacySummary={legacySummary}
            isMigratingLegacy={isMigratingLegacy}
            onMigrateLegacy={handleMigrateLegacy}
            onDismissLegacy={handleDismissLegacy}
            onGoToCreate={() => handleNavigate('catat')}
            onUpdateDescription={handleUpdateDescription}
            onDeleteLog={handleDeleteLog}
          />
        ) : activeRoute === 'catat' ? (
          <CatatKegiatanPage
            categories={categories}
            onCreateCategory={handleAddCategory}
            onSubmitLog={handleCreateLog}
            onError={(msg) => showToast('error', msg)}
          />
        ) : (
          <RekapPdfPage
            logs={logs}
            categories={categories}
            isDeveloper={isDeveloper}
            profiles={profiles}
          />
        )}
      </AppShell>

      <MasterKegiatanModal
        isOpen={isMasterOpen}
        isDeveloper={isDeveloper}
        categories={categories}
        onClose={() => setIsMasterOpen(false)}
        onAdd={async (name) => {
          await handleAddCategory(name);
        }}
        onUpdate={handleUpdateCategory}
        onDelete={handleDeleteCategory}
      />

      {isDeveloper && (
        <DeveloperAccountsModal
          isOpen={isAccountsOpen}
          currentUserId={profile.id}
          profiles={profiles}
          onClose={() => setIsAccountsOpen(false)}
          onChangeRole={handleChangeUserRole}
        />
      )}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
