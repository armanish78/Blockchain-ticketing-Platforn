import { motion } from "framer-motion";
import { Navigation } from "@/components/Navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Plus, 
  TrendingUp, 
  Users, 
  Ticket, 
  DollarSign,
  Calendar,
  Eye,
  Edit,
  BarChart3
} from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { BrowserProvider, Contract, formatEther } from 'ethers';
import { useToast } from "@/hooks/use-toast";

const OrganizerDashboard = () => {
  const { toast } = useToast();
  const [organizerEvents, setOrganizerEvents] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [organizerAddress, setOrganizerAddress] = useState<string | null>(null);
  const [pendingWithdrawal, setPendingWithdrawal] = useState<string | null>(null);
  const [withdrawHistory, setWithdrawHistory] = useState<Array<any>>([]);

  useEffect(() => {
    async function loadOrganizerData() {
      setLoading(true);
      try {
        // Get connected wallet address
        let address = localStorage.getItem('walletAddress');
        
        // Fallback: try parsing from 'wallet' key (if stored as JSON)
        if (!address) {
          const walletData = localStorage.getItem('wallet');
          if (walletData) {
            try {
              const wallet = JSON.parse(walletData);
              address = wallet.address;
            } catch (e) {
              console.error('parse wallet error', e);
            }
          }
        }
        
        if (!address) {
          toast({ title: 'Not connected', description: 'Please connect your wallet to view your dashboard.' });
          setLoading(false);
          return;
        }

        setOrganizerAddress(address);

        // Fetch organizer's events and stats
        const baseApi = import.meta.env.VITE_API_URL || 'http://localhost:4000';
        const resp = await fetch(`${baseApi}/events/organizer/${address}`);
        if (!resp.ok) throw new Error('failed to fetch organizer data');
        
        const data = await resp.json();
        setOrganizerEvents(data.events || []);
        setStats(data.stats || {});
      } catch (err: any) {
        console.error('load organizer data error', err);
        toast({ title: 'Load failed', description: err?.message || String(err) });
      } finally {
        setLoading(false);
      }
    }
    loadOrganizerData();
  }, [toast]);

  // fetch on-chain balances (pending in marketplace + EOA balance)
  useEffect(() => {
    async function loadBalances() {
      try {
        const address = organizerAddress;
        if (!address) return;

        const eth = (window as any).ethereum;
        if (!eth) return;

        const provider = new BrowserProvider(eth);

        const marketplaceAddress = import.meta.env.VITE_MARKETPLACE_ADDRESS;
        if (!marketplaceAddress) return;

        const abi = [
          'function getPendingWithdrawal(address) view returns (uint256)',
          'function pendingWithdrawals(address) view returns (uint256)',
        ];

        const contract = new Contract(marketplaceAddress, abi, provider);

        // Prefer explicit getter if available
        let pendingWei: any = 0n;
        try {
          // try getPendingWithdrawal first (resale contract)
          pendingWei = await contract.getPendingWithdrawal(address);
        } catch (e) {
          // fallback to public mapping getter
          try {
            pendingWei = await contract.pendingWithdrawals(address);
          } catch (e2) {
            pendingWei = 0n;
          }
        }

  setPendingWithdrawal(pendingWei ? String(formatEther(pendingWei)) : '0');
      } catch (err) {
        console.warn('loadBalances error', err);
      }
    }

    loadBalances();
  }, [organizerAddress]);

  // load withdraw history (events) for organizer from the marketplace contract
  useEffect(() => {
    async function loadWithdrawHistory() {
      try {
        const address = organizerAddress;
        if (!address) return;

        const eth = (window as any).ethereum;
        if (!eth) return;

        const provider = new BrowserProvider(eth);
        const marketplaceAddress = import.meta.env.VITE_MARKETPLACE_ADDRESS;
        if (!marketplaceAddress) return;

        const abi = [
          'event Withdrawn(address indexed organizer, uint256 amount)',
          'event Withdrawal(address indexed recipient, uint256 amount)'
        ];

        const contract = new Contract(marketplaceAddress, abi, provider);

        // Create filters for both possible event names
        const filt1 = contract.filters.Withdrawn ? contract.filters.Withdrawn(address) : null;
        const filt2 = contract.filters.Withdrawal ? contract.filters.Withdrawal(address) : null;

        const promises: Promise<any[]>[] = [];
        if (filt1) promises.push(contract.queryFilter(filt1, 0, 'latest'));
        if (filt2) promises.push(contract.queryFilter(filt2, 0, 'latest'));

        const results = await Promise.all(promises);
        // flatten and map
        const events: Array<any> = [];
        for (const res of results) {
          for (const ev of res) {
            const args = ev.args as any;
            const amount = args?.amount ?? args?._amount ?? null;
            events.push({
              amount: amount?.toString ? amount.toString() : String(amount),
              txHash: ev.transactionHash,
              blockNumber: ev.blockNumber,
            });
          }
        }

        // fetch timestamps and format
        const enriched = await Promise.all(events.map(async (e) => {
          try {
            const b = await provider.getBlock(e.blockNumber);
            return { ...e, timestamp: b ? b.timestamp * 1000 : null };
          } catch (err) {
            return { ...e, timestamp: null };
          }
        }));

        // sort desc by blockNumber
        enriched.sort((a, b) => b.blockNumber - a.blockNumber);
        setWithdrawHistory(enriched.slice(0, 20));
      } catch (err) {
        console.warn('loadWithdrawHistory error', err);
      }
    }

    loadWithdrawHistory();
  }, [organizerAddress]);

  const statsCards = [
    {
      title: "Total Revenue",
      value: stats?.totalRevenue || "0 ETH",
      change: "+0%",
      icon: DollarSign,
      trend: "up"
    },
    {
      title: "Active Events",
      value: String(stats?.activeEvents || 0),
      change: `${stats?.totalEvents || 0} total`,
      icon: Calendar,
      trend: "up"
    },
    {
      title: "Tickets Sold",
      value: String(stats?.totalTicketsSold || 0),
      change: `/${stats?.totalTickets || 0} total`,
      icon: Ticket,
      trend: "up"
    },
    {
      title: "Total Events",
      value: String(stats?.totalEvents || 0),
      change: "",
      icon: Users,
      trend: "up"
    }
  ];

  return (
    <div className="min-h-screen gradient-hero">
      <Navigation />
      
      <div className="container mx-auto px-4 pt-32 pb-16">
        {/* Header */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="flex justify-between items-center mb-12"
        >
          <div>
            <h1 className="text-5xl font-bold mb-2">
              Organizer <span className="gradient-text">Dashboard</span>
            </h1>
            <p className="text-xl text-muted-foreground">
              Manage your events and track performance
            </p>
          </div>
          
          <Link to="/organizer/create">
            <Button variant="hero" size="lg" className="gap-2">
              <Plus className="h-5 w-5" />
              Create Event
            </Button>
          </Link>
        </motion.div>
        {/* Withdraw panel */}
        <div className="flex items-center justify-end gap-4 mb-6">
          <div className="text-right">
            <div className="text-sm text-muted-foreground">Pending earnings</div>
            <div className="font-semibold gradient-text text-lg">{pendingWithdrawal ?? '—'} ETH</div>
          </div>
          <WithdrawButton organizerAddress={organizerAddress} setPendingWithdrawal={setPendingWithdrawal} />
        </div>
        {/* Withdraw history */}
        <div className="mb-8">
          <Card className="glass-card border-border">
            <CardHeader>
              <CardTitle className="text-lg gradient-text">Recent Withdrawals</CardTitle>
              <CardDescription>Last withdrawals from the marketplace (most recent first)</CardDescription>
            </CardHeader>
            <CardContent>
              {withdrawHistory.length === 0 ? (
                <div className="text-sm text-muted-foreground">No withdrawals found</div>
              ) : (
                <div className="space-y-3">
                  {withdrawHistory.map((w, idx) => {
                    let ethDisplay = '0';
                    try {
                      ethDisplay = w.amount ? String(formatEther(BigInt(w.amount))) : '0';
                    } catch (e) {
                      // fallback to raw amount
                      ethDisplay = w.amount ? String(w.amount) : '0';
                    }

                    return (
                      <div key={w.txHash + idx} className="flex items-center justify-between">
                        <div>
                          <div className="text-sm text-muted-foreground">{new Date(w.timestamp || 0).toLocaleString()}</div>
                          <div className="font-medium">{ethDisplay} ETH</div>
                        </div>
                        <div className="text-right text-xs text-muted-foreground font-mono">{String(w.txHash).slice(0,8)}...{String(w.txHash).slice(-6)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        {/* Stats Grid */}
        <div className="grid md:grid-cols-4 gap-6 mb-12">
          {statsCards.map((stat, index) => (
            <motion.div
              key={stat.title}
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: index * 0.1 }}
            >
              <Card className="glass-card border-border">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className={`p-3 rounded-xl bg-gradient-to-br ${
                      stat.trend === 'up' ? 'from-neon/20 to-ether/20' : 'from-destructive/20 to-destructive/10'
                    }`}>
                      <stat.icon className="h-6 w-6 text-neon" />
                    </div>
                    <span className="text-sm text-validation-green font-semibold">
                      {stat.change}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">{stat.title}</p>
                    <p className="text-3xl font-bold gradient-text">{stat.value}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Main Content */}
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          <Tabs defaultValue="events" className="space-y-8">
            <TabsList className="glass-card border-border h-auto p-1">
              <TabsTrigger value="events" className="data-[state=active]:bg-neon/20">
                <Calendar className="h-4 w-4 mr-2" />
                My Events
              </TabsTrigger>
              <TabsTrigger 
                value="analytics" 
                className="data-[state=active]:bg-neon/20"
                onClick={() => toast({ title: 'Coming Soon', description: 'Analytics dashboard will be available soon!' })}
              >
                <BarChart3 className="h-4 w-4 mr-2" />
                Analytics
              </TabsTrigger>
              <TabsTrigger 
                value="revenue" 
                className="data-[state=active]:bg-neon/20"
                onClick={() => toast({ title: 'Coming Soon', description: 'Revenue dashboard will be available soon!' })}
              >
                <TrendingUp className="h-4 w-4 mr-2" />
                Revenue
              </TabsTrigger>
            </TabsList>

            <TabsContent value="events" className="space-y-6">
              {loading ? (
                <Card className="glass-card border-border">
                  <CardContent className="p-12 text-center">
                    <p className="text-muted-foreground">Loading your events...</p>
                  </CardContent>
                </Card>
              ) : organizerEvents.length === 0 ? (
                <Card className="glass-card border-border">
                  <CardContent className="p-12 text-center">
                    <Calendar className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-xl font-semibold mb-2">No events yet</h3>
                    <p className="text-muted-foreground mb-6">Create your first event to get started</p>
                    <Link to="/organizer/create">
                      <Button variant="hero" className="gap-2">
                        <Plus className="h-5 w-5" />
                        Create Event
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              ) : (
                organizerEvents.map((event, index) => {
                  const totalTickets = event.ticketTiers?.reduce((sum: number, t: any) => sum + (t.total || 0), 0) || 0;
                  const soldTickets = event.ticketTiers?.reduce((sum: number, t: any) => sum + ((t.total || 0) - (t.available || 0)), 0) || 0;
                  const eventRevenue = event.ticketTiers?.reduce((sum: number, t: any) => {
                    const priceStr = String(t.price || '0').replace(/\s*ETH\s*/i, '').trim();
                    const price = parseFloat(priceStr) || 0;
                    const sold = (t.total || 0) - (t.available || 0);
                    return sum + (price * sold);
                  }, 0) || 0;
                  const isActive = new Date(event.date) > new Date();
                  
                  return (
                    <motion.div
                      key={event.id}
                      initial={{ x: -30, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ delay: index * 0.1 }}
                    >
                      <Card className="glass-card-hover border-border">
                        <CardContent className="p-6">
                          <div className="flex items-center justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-4 mb-4">
                                <h3 className="text-2xl font-bold">{event.name}</h3>
                                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                  isActive ? 'bg-neon/20 text-neon' : 'bg-muted text-muted-foreground'
                                }`}>
                                  {isActive ? 'ACTIVE' : 'PAST'}
                                </span>
                              </div>
                              
                              <div className="grid md:grid-cols-4 gap-6">
                                <div>
                                  <p className="text-sm text-muted-foreground mb-1">Date</p>
                                  <p className="font-semibold">{new Date(event.date).toLocaleDateString()}</p>
                                </div>
                                <div>
                                  <p className="text-sm text-muted-foreground mb-1">Tickets Sold</p>
                                  <p className="font-semibold">
                                    {soldTickets} / {totalTickets}
                                  </p>
                                  <div className="h-2 bg-secondary rounded-full mt-2 overflow-hidden">
                                    <div 
                                      className="h-full bg-gradient-to-r from-neon to-ether"
                                      style={{ width: `${totalTickets > 0 ? (soldTickets / totalTickets) * 100 : 0}%` }}
                                    />
                                  </div>
                                </div>
                                <div>
                                  <p className="text-sm text-muted-foreground mb-1">Revenue</p>
                                  <p className="font-bold gradient-text text-lg">{eventRevenue.toFixed(4)} ETH</p>
                                </div>
                                <div className="flex items-end gap-2">
                                  <Link to={`/events/${event.id}`}>
                                    <Button variant="outline" size="sm" className="gap-2">
                                      <Eye className="h-4 w-4" />
                                      View
                                    </Button>
                                  </Link>
                                </div>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })
              )}
            </TabsContent>

            <TabsContent value="analytics" className="space-y-6">
              <Card className="glass-card border-border">
                <CardHeader>
                  <CardTitle className="text-2xl gradient-text">Performance Analytics</CardTitle>
                  <CardDescription>Track your events' performance metrics</CardDescription>
                </CardHeader>
                <CardContent className="p-12 text-center">
                  <BarChart3 className="h-24 w-24 text-neon mx-auto mb-6 opacity-50" />
                  <h3 className="text-3xl font-bold mb-4 gradient-text">Coming Soon</h3>
                  <p className="text-lg text-muted-foreground max-w-md mx-auto">
                    Advanced analytics and performance metrics will be available soon. Track conversion rates, audience insights, and detailed event statistics.
                  </p>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="revenue" className="space-y-6">
              <Card className="glass-card border-border">
                <CardHeader>
                  <CardTitle className="text-2xl gradient-text">Revenue Overview</CardTitle>
                  <CardDescription>Track your earnings and payouts</CardDescription>
                </CardHeader>
                <CardContent className="p-12 text-center">
                  <TrendingUp className="h-24 w-24 text-neon mx-auto mb-6 opacity-50" />
                  <h3 className="text-3xl font-bold mb-4 gradient-text">Coming Soon</h3>
                  <p className="text-lg text-muted-foreground max-w-md mx-auto">
                    Revenue tracking and payout management will be available soon. Monitor your earnings, view transaction history, and manage withdrawals from your events.
                  </p>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </motion.div>
      </div>
    </div>
  );
};

export default OrganizerDashboard;

// WithdrawButton component - small helper to invoke contract.withdraw() and refresh balances
function WithdrawButton({
  organizerAddress,
  setPendingWithdrawal,
}: {
  organizerAddress: string | null;
  setPendingWithdrawal: (v: string | null) => void;
}) {
  const { toast } = useToast();
  const [withdrawing, setWithdrawing] = useState(false);

  const handleWithdraw = async () => {
    try {
      if (!organizerAddress) return toast({ title: 'No wallet', description: 'Connect your wallet to withdraw.' });
      const eth = (window as any).ethereum;
      if (!eth) return toast({ title: 'No wallet', description: 'No injected wallet found.' });

      const provider = new BrowserProvider(eth);
      const signer = await provider.getSigner();

      const marketplaceAddress = import.meta.env.VITE_MARKETPLACE_ADDRESS;
      if (!marketplaceAddress) throw new Error('MARKETPLACE_ADDRESS not configured');

      const abi = ['function withdraw()'];
      const contract = new Contract(marketplaceAddress, abi, signer);

      setWithdrawing(true);
      const tx = await contract.withdraw();
      await tx.wait();

      toast({ title: 'Withdrawn', description: 'Funds withdrawn to your wallet.' });

      // Refresh balances
      try {
        const readAbi = ['function getPendingWithdrawal(address) view returns (uint256)', 'function pendingWithdrawals(address) view returns (uint256)'];
        const readContract = new Contract(marketplaceAddress, readAbi, provider);
        let pendingWei: any = 0n;
        try {
          pendingWei = await readContract.getPendingWithdrawal(organizerAddress);
        } catch (e) {
          try {
            pendingWei = await readContract.pendingWithdrawals(organizerAddress);
          } catch (e2) {
            pendingWei = 0n;
          }
        }
        setPendingWithdrawal(pendingWei ? String(formatEther(pendingWei)) : '0');
      } catch (e) {
        console.warn('refresh after withdraw failed', e);
      }
    } catch (err: any) {
      console.error('withdraw error', err);
      toast({ title: 'Withdraw failed', description: err?.message || String(err), variant: 'destructive' });
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={handleWithdraw} disabled={withdrawing}>
      {withdrawing ? 'Withdrawing...' : 'Withdraw'}
    </Button>
  );
}