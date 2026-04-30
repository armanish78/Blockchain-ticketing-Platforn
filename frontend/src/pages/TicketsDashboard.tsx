import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink, Ticket, Calendar, Users, CreditCard } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Navigation } from "@/components/Navigation";
import { BrowserProvider, Contract } from "ethers";

interface Purchase {
  id: string;
  orderId: string;
  purchaserEmail: string;
  purchaserWalletAddress?: string;
  platformOwner: string;
  organizerAddress?: string;
  eventId: string;
  eventName: string;
  eventImage?: string;
  eventDate?: string;
  tierName: string;
  tokenId: string;
  tokenURI: string;
  txHash: string;
  amountEth: string;
  amountInr: string;
  participants: number;
  paymentMethod: string;
  cardLast4?: string;
  status: string;
  createdAt: string;
}

export default function TicketsDashboard() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchPurchases();
    
    // Listen for new purchases
    const handlePurchase = () => {
      fetchPurchases();
    };
    
    window.addEventListener('ticket:purchased', handlePurchase);
    return () => window.removeEventListener('ticket:purchased', handlePurchase);
  }, []);

  const fetchPurchases = async () => {
    try {
      // Get logged-in user's email or wallet address
      const userEmail = localStorage.getItem('userEmail');
      const walletAddress = localStorage.getItem('walletAddress');
      
      // If no user is logged in, don't fetch
      if (!userEmail && !walletAddress) {
        setPurchases([]);
        setLoading(false);
        return;
      }

      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";
      const response = await fetch(`${API_URL}/all-purchases`);
      const data = await response.json();
      
      if (data.ok) {
        // Filter purchases for current user - show all purchases made by this user
        const userPurchases = data.purchases.filter((p: Purchase) => {
          // Show if user purchased it with email
          if (userEmail && p.purchaserEmail === userEmail) return true;
          
          // Show if user purchased it with wallet
          if (walletAddress && p.purchaserWalletAddress?.toLowerCase() === walletAddress.toLowerCase()) return true;
          
          // Show if NFT was minted to user's wallet
          if (walletAddress && p.mintedTo?.toLowerCase() === walletAddress.toLowerCase()) return true;
          
          return false;
        });
        
        setPurchases(userPurchases);
      } else {
        toast({
          title: "Error",
          description: "Failed to load purchases",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error fetching purchases:", error);
      toast({
        title: "Error",
        description: "Failed to load purchases",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const viewOnEtherscan = (txHash: string) => {
    window.open(`https://sepolia.etherscan.io/tx/${txHash}`, "_blank");
  };

  const viewTokenOnEtherscan = (tokenId: string) => {
    const contractAddress = import.meta.env.VITE_CONTRACT_ADDRESS;
    if (contractAddress) {
      window.open(`https://sepolia.etherscan.io/token/${contractAddress}?a=${tokenId}`, "_blank");
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen gradient-hero">
        <Navigation />
        <div className="container mx-auto px-4 pt-32">
          <div className="flex justify-center items-center min-h-[400px]">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-muted-foreground">Loading tickets...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen gradient-hero">
      <Navigation />
      <div className="container mx-auto px-4 pt-32 pb-16">
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2">Tickets Dashboard</h1>
        <p className="text-muted-foreground">
          View all purchased tickets and their blockchain transactions
        </p>
      </div>

      {purchases.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Ticket className="h-16 w-16 text-muted-foreground mb-4" />
            <h3 className="text-xl font-semibold mb-2">No Tickets Yet</h3>
            <p className="text-muted-foreground">
              Purchased tickets will appear here
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {purchases.map((purchase) => (
            <Card key={purchase.id} className="overflow-hidden hover:shadow-lg transition-shadow">
              <CardContent className="p-0">
                <div className="flex flex-col md:flex-row">
                  {/* Event Image */}
                  {purchase.eventImage && (
                    <div className="relative w-full md:w-48 h-48 flex-shrink-0 overflow-hidden bg-muted">
                      <img
                        src={purchase.eventImage}
                        alt={purchase.eventName}
                        className="absolute inset-0 w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                  
                  {/* Content */}
                  <div className="flex-1 p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-xl font-bold">{purchase.eventName}</h3>
                          <Badge variant={purchase.status === 'minted' ? 'default' : 'secondary'}>
                            {purchase.status}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground flex items-center gap-1">
                          <Ticket className="h-4 w-4" />
                          {purchase.tierName}
                        </p>
                      </div>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-4">
                      <div>
                        <span className="text-muted-foreground flex items-center gap-1 mb-1">
                          <Users className="h-3 w-3" />
                          Participants
                        </span>
                        <span className="font-medium">{purchase.participants}</span>
                      </div>
                      
                      {purchase.eventDate && (
                        <div>
                          <span className="text-muted-foreground flex items-center gap-1 mb-1">
                            <Calendar className="h-3 w-3" />
                            Event Date
                          </span>
                          <span className="font-medium text-xs">
                            {new Date(purchase.eventDate).toLocaleDateString()}
                          </span>
                        </div>
                      )}
                      
                      <div>
                        <span className="text-muted-foreground mb-1 block">Amount</span>
                        <div>
                          <div className="font-medium">{purchase.amountEth} ETH</div>
                          <div className="text-xs text-muted-foreground">₹{purchase.amountInr}</div>
                        </div>
                      </div>
                      
                      <div>
                        <span className="text-muted-foreground flex items-center gap-1 mb-1">
                          <CreditCard className="h-3 w-3" />
                          Payment
                        </span>
                        <div>
                          {purchase.paymentMethod === 'mock_card' && purchase.cardLast4 ? (
                            <span className="font-medium">Card •••• {purchase.cardLast4}</span>
                          ) : (
                            <span className="font-medium">Wallet</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Token ID - Highlighted */}
                    <div className="mb-4">
                      <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border-2 border-primary/20 rounded-lg">
                        <Ticket className="h-5 w-5 text-primary" />
                        <div>
                          <div className="text-xs text-muted-foreground mb-0.5">Token ID</div>
                          <div className="font-mono text-lg font-bold text-primary">
                            {purchase.tokenId}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Additional Info */}
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground mb-4">
                      <div>
                        <span className="font-semibold">Purchased:</span>{' '}
                        {formatDate(purchase.createdAt)}
                      </div>
                      <div>
                        <span className="font-semibold">Email:</span>{' '}
                        <span className="font-mono">{purchase.purchaserEmail}</span>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => viewOnEtherscan(purchase.txHash)}
                      >
                        <ExternalLink className="h-4 w-4 mr-2" />
                        View Transaction
                      </Button>
                      
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => viewTokenOnEtherscan(purchase.tokenId)}
                      >
                        <ExternalLink className="h-4 w-4 mr-2" />
                        View NFT
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      
      <div className="mt-8 text-center text-sm text-muted-foreground">
        Total Tickets: {purchases.length} | Total Participants: {purchases.reduce((sum, p) => sum + p.participants, 0)}
      </div>
      </div>
    </div>
  );
}
