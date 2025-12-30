import { ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Building2, LogOut, KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface DashboardLayoutProps {
  children: ReactNode;
  title: string;
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-card shadow-sm">
        <div className="container mx-auto flex h-14 sm:h-16 items-center justify-between px-3 sm:px-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-primary shrink-0">
              <Building2 className="h-4 w-4 sm:h-5 sm:w-5 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-bold leading-none truncate">NxtWave</h1>
              <p className="text-[10px] sm:text-xs text-muted-foreground truncate hidden sm:block">Hostel Inspection</p>
            </div>
          </div>
          
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="hidden lg:block text-right mr-2">
              <p className="text-sm font-medium truncate max-w-[200px]">{user?.email}</p>
              <p className="text-xs text-muted-foreground capitalize">{title}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/change-password')}
              className="gap-2 text-xs sm:text-sm h-8 sm:h-9"
            >
              <KeyRound className="h-3 w-3 sm:h-4 sm:w-4" />
              <span className="hidden lg:inline">Change Password</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => signOut()}
              className="gap-2 text-xs sm:text-sm h-8 sm:h-9"
            >
              <LogOut className="h-3 w-3 sm:h-4 sm:w-4" />
              <span className="hidden md:inline">Sign Out</span>
              <span className="md:hidden">Out</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-2 sm:px-4 py-3 sm:py-4 md:py-6 lg:py-8">
        {children}
      </main>
    </div>
  );
}
