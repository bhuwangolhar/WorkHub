import { Link, NavLink, Outlet } from 'react-router';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { useSession, useSessionStore } from '@/features/auth/session';
import { OrgSwitcher } from '@/features/organizations/components/OrgSwitcher';
import { useOrganization, useOrgId } from '@/features/organizations/hooks';
import { NAV_ITEMS } from '../navigation';

export function AppShell() {
  const orgId = useOrgId();
  const session = useSession();
  const store = useSessionStore();
  const { data: organization, error, isPending, refetch } = useOrganization(orgId);

  async function signOut() {
    try {
      await store.logout();
    } catch {
      toast.add({ title: 'Could not sign out. Try again.', type: 'error' });
    }
  }

  const visible = NAV_ITEMS.filter(
    (item) => !item.permission || organization?.permissions.includes(item.permission),
  );

  return (
    <div className="grid min-h-svh grid-cols-[12rem_1fr] bg-background text-foreground lg:grid-cols-[15rem_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:bg-background focus:p-2"
      >
        Skip to content
      </a>
      <aside className="border-r p-3">
        <p className="mb-4 px-2 font-semibold">WorkHub</p>
        <nav aria-label="Workspace" className="flex flex-col gap-1">
          {visible.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={label}
              to={to ? `/app/${orgId}/${to}` : `/app/${orgId}`}
              end
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:font-medium"
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3">
          <OrgSwitcher />
          <div className="flex items-center gap-3 text-sm">
            {session.status === 'authenticated' && <span>{session.user.fullName}</span>}
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </header>
        <main id="main" className="p-6">
          {isPending && <p role="status">Loading...</p>}
          {error && (
            <div className="space-y-3">
              <p role="alert" className="text-destructive">
                {error.message}
              </p>
              <div className="flex items-center gap-3">
                <Button onClick={() => void refetch()}>Try again</Button>
                <Link to="/app" className="underline">
                  Go to your organizations
                </Link>
              </div>
            </div>
          )}
          {organization && <Outlet />}
        </main>
      </div>
    </div>
  );
}
