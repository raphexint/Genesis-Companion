import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { BookOpen, Users, TrendingUp, Crown, RefreshCw, Shield, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { apiUrl } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

interface UserRow {
  id: number;
  name: string;
  username: string;
  phone: string | null;
  email: string;
  plan: string;
  isAdmin: boolean;
  paystackReference: string | null;
  createdAt: string;
}

interface Stats {
  totalUsers: number;
  freeUsers: number;
  proUsers: number;
  premiumUsers: number;
  monthlyRevenue: number;
}

const planColors: Record<string, string> = {
  free: "bg-muted text-muted-foreground",
  pro: "bg-primary/10 text-primary border border-primary/20",
  premium: "bg-secondary/30 text-secondary-foreground border border-secondary/40",
};

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(apiUrl(path), {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Request failed");
  return data;
}

export default function Admin() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [users, setUsers] = useState<UserRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  useEffect(() => {
    if (!loading && (!user || !user.isAdmin)) {
      setLocation("/");
    }
  }, [user, loading, setLocation]);

  const fetchData = async () => {
    setLoadingData(true);
    try {
      const [usersData, statsData] = await Promise.all([
        apiFetch("/admin/users"),
        apiFetch("/admin/stats"),
      ]);
      setUsers(usersData as UserRow[]);
      setStats(statsData as Stats);
    } catch {
      toast({ title: "Failed to load data", variant: "destructive" });
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (user?.isAdmin) fetchData();
  }, [user]);

  const changePlan = async (id: number, plan: string) => {
    setUpdatingId(id);
    try {
      await apiFetch(`/admin/users/${id}/plan`, {
        method: "PATCH",
        body: JSON.stringify({ plan }),
      });
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, plan } : u)));
      toast({ title: "Plan updated successfully" });
    } catch {
      toast({ title: "Failed to update plan", variant: "destructive" });
    } finally {
      setUpdatingId(null);
    }
  };

  const toggleAdmin = async (id: number) => {
    setUpdatingId(id);
    try {
      const result = await apiFetch(`/admin/users/${id}/toggle-admin`, { method: "PATCH" }) as { isAdmin: boolean };
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, isAdmin: result.isAdmin } : u)));
      toast({ title: result.isAdmin ? "Admin access granted" : "Admin access removed" });
    } catch {
      toast({ title: "Failed to update admin status", variant: "destructive" });
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading || !user?.isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border/50 px-6 py-4 flex items-center justify-between bg-background/95 backdrop-blur sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <BookOpen className="w-5 h-5 text-primary" />
          <span className="font-serif font-semibold text-lg">Genesis Companion</span>
          <span className="text-muted-foreground text-sm">/ Admin</span>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={fetchData} disabled={loadingData}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loadingData ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => setLocation("/")}>
            ← Back to Site
          </Button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-serif font-semibold mb-1">Admin Dashboard</h1>
          <p className="text-muted-foreground text-sm">Manage users and subscriptions</p>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
            <div className="bg-card border border-border rounded-2xl p-5">
              <div className="flex items-center gap-2 text-muted-foreground text-sm mb-2">
                <Users className="w-4 h-4" /> Total Users
              </div>
              <p className="text-3xl font-serif font-semibold">{stats.totalUsers}</p>
            </div>
            <div className="bg-card border border-border rounded-2xl p-5">
              <div className="flex items-center gap-2 text-muted-foreground text-sm mb-2">
                <Crown className="w-4 h-4 text-primary" /> Pro
              </div>
              <p className="text-3xl font-serif font-semibold text-primary">{stats.proUsers}</p>
            </div>
            <div className="bg-card border border-border rounded-2xl p-5">
              <div className="flex items-center gap-2 text-muted-foreground text-sm mb-2">
                <Crown className="w-4 h-4 text-secondary-foreground" /> Premium
              </div>
              <p className="text-3xl font-serif font-semibold">{stats.premiumUsers}</p>
            </div>
            <div className="bg-card border border-border rounded-2xl p-5">
              <div className="flex items-center gap-2 text-muted-foreground text-sm mb-2">
                <TrendingUp className="w-4 h-4 text-green-600" /> Est. Revenue
              </div>
              <p className="text-3xl font-serif font-semibold text-green-600">
                ₦{stats.monthlyRevenue.toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground mt-1">/month</p>
            </div>
          </div>
        )}

        {/* Users Table */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-base">All Users</h2>
            <span className="text-sm text-muted-foreground">{users.length} total</span>
          </div>

          {loadingData ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>No users yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="text-left px-6 py-3 font-medium text-muted-foreground">User</th>
                    <th className="text-left px-6 py-3 font-medium text-muted-foreground">Plan</th>
                    <th className="text-left px-6 py-3 font-medium text-muted-foreground hidden md:table-cell">Joined</th>
                    <th className="text-left px-6 py-3 font-medium text-muted-foreground hidden lg:table-cell">Payment Ref</th>
                    <th className="text-right px-6 py-3 font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-xs flex-shrink-0">
                            {u.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium">{u.name}</p>
                              {u.isAdmin && (
                                <span className="text-[10px] bg-amber-100 text-amber-700 border border-amber-200 rounded px-1 py-0.5 font-semibold uppercase tracking-wide">
                                  Admin
                                </span>
                              )}
                            </div>
                            <p className="text-muted-foreground text-xs">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${planColors[u.plan] ?? "bg-muted"}`}>
                          {u.plan}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-muted-foreground text-xs hidden md:table-cell">
                        {new Date(u.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                      </td>
                      <td className="px-6 py-4 hidden lg:table-cell">
                        {u.paystackReference ? (
                          <code className="text-xs bg-muted px-2 py-0.5 rounded font-mono">{u.paystackReference}</code>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <select
                            value={u.plan}
                            onChange={(e) => changePlan(u.id, e.target.value)}
                            disabled={updatingId === u.id}
                            className="text-xs border border-border rounded-lg px-2 py-1.5 bg-background text-foreground disabled:opacity-50 cursor-pointer"
                          >
                            <option value="free">Free</option>
                            <option value="pro">Pro</option>
                            <option value="premium">Premium</option>
                          </select>
                          <button
                            onClick={() => toggleAdmin(u.id)}
                            disabled={updatingId === u.id}
                            title={u.isAdmin ? "Remove admin" : "Grant admin"}
                            className="p-1.5 rounded-lg hover:bg-muted transition-colors disabled:opacity-50"
                          >
                            {u.isAdmin ? (
                              <ShieldOff className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <Shield className="w-3.5 h-3.5 text-muted-foreground" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
