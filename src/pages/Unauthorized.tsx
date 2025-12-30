import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { ShieldX } from 'lucide-react';

export default function Unauthorized() {
  const { signOut } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-danger/10">
          <ShieldX className="h-10 w-10 text-danger" />
        </div>
        <h1 className="mb-2 text-3xl font-bold">Unauthorized Access</h1>
        <p className="mb-6 text-muted-foreground">
          You don't have permission to access this page.
        </p>
        <Button onClick={() => signOut()}>
          Sign Out
        </Button>
      </div>
    </div>
  );
}
