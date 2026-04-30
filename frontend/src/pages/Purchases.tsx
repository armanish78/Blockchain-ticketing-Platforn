import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Navigation } from '@/components/Navigation';

const Purchases = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [purchases, setPurchases] = useState<any[]>([]);

  const fetchPurchases = async () => {
    if (!email) return;
    setLoading(true);
    try {
      const baseApi = import.meta.env.VITE_API_URL || 'http://localhost:4000';
      const resp = await fetch(`${baseApi}/purchases?email=${encodeURIComponent(email)}`);
      if (!resp.ok) throw new Error('failed to fetch purchases');
      const j = await resp.json();
      setPurchases(j.purchases || []);
    } catch (err) {
      console.error('fetch purchases error', err);
    } finally {
      setLoading(false);
    }
  };

  const explorerBase = import.meta.env.VITE_EXPLORER_BASE_URL || 'https://sepolia.etherscan.io/tx';

  return (
    <div className="min-h-screen gradient-hero">
      <Navigation />
      <div className="container mx-auto px-4 pt-32 pb-16">
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>My Purchases</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input placeholder="your@email.com" value={email} onChange={(e:any)=>setEmail(e.target.value)} />
            <Button onClick={fetchPurchases} disabled={loading}>{loading ? 'Loading...' : 'Fetch'}</Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {purchases.map(p => (
          <Card key={p.id}>
            <CardContent>
              <div className="flex justify-between items-center">
                <div>
                  <div className="font-semibold">{p.eventId} — {p.tierName}</div>
                  <div className="text-sm text-muted-foreground">Token ID: {p.tokenId}</div>
                  <div className="text-sm text-muted-foreground">Minted: {p.status === 'minted' ? 'Yes' : p.status}</div>
                </div>
                <div className="text-right">
                  {p.txHash ? (
                    <a href={`${explorerBase}/${p.txHash}`} target="_blank" rel="noreferrer" className="text-neon underline">View on Etherscan</a>
                  ) : (
                    <div className="text-sm text-muted-foreground">Pending</div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      </div>
    </div>
  );
};

export default Purchases;
