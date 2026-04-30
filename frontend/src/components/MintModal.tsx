import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2, Users } from "lucide-react";
import { useState, useEffect } from "react";
import { BrowserProvider, Contract, parseEther, keccak256, toUtf8Bytes } from 'ethers';
import { useToast } from "@/hooks/use-toast";

interface MintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticketTier: {
    name: string;
    price: string; // e.g. "0.05 ETH" or "0.05"
    usd: string;
    maxParticipants?: number;
  };
  eventId?: string | number;
  eventData?: any;
}

export const MintModal = ({ open, onOpenChange, ticketTier, eventId, eventData }: MintModalProps) => {
  const [minting, setMinting] = useState(false);
  const [minted, setMinted] = useState(false);
  const [participantCount, setParticipantCount] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<'wallet'|'card'>('wallet');
  const [purchaserEmail, setPurchaserEmail] = useState('');
  const [purchaserEthAddress, setPurchaserEthAddress] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);
  const [ethToInrRate, setEthToInrRate] = useState<number | null>(null);
  const [usdToInrRate, setUsdToInrRate] = useState<number>(83); // Default USD to INR rate
  const { toast } = useToast();

  // Auto-populate email if user is logged in with email
  useEffect(() => {
    if (open) {
      const authType = localStorage.getItem('authType');
      if (authType === 'email') {
        const email = localStorage.getItem('userEmail');
        if (email) {
          setPurchaserEmail(email);
        }
      }
    }
  }, [open]);

  // Fetch ETH to INR and USD to INR rates when modal opens
  useEffect(() => {
    if (open) {
      // Fetch USD to INR rate
      fetch('https://api.coingecko.com/api/v3/simple/price?ids=usd&vs_currencies=inr')
        .then(r => r.json())
        .then(data => {
          const rate = data?.usd?.inr;
          if (rate) setUsdToInrRate(rate);
        })
        .catch(() => setUsdToInrRate(83)); // fallback
      
      // Fetch ETH to INR rate
      fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=inr')
        .then(r => r.json())
        .then(data => {
          const rate = data?.ethereum?.inr;
          if (rate) setEthToInrRate(rate);
          else setEthToInrRate(150000); // fallback
        })
        .catch(() => setEthToInrRate(150000)); // fallback
    }
  }, [open]);
  
  const handleMint = async () => {
    console.log('\n🚀 handleMint called');
    console.log('💳 Payment method:', paymentMethod);
    console.log('👥 Participant count:', participantCount);
    console.log('📧 Email:', purchaserEmail);
    console.log('🎫 Ticket tier:', ticketTier.name);
    
    // Validate participant count
    if (!participantCount || participantCount < 1) {
      console.error('❌ Invalid participant count');
      toast({ 
        title: 'Invalid participant count', 
        description: 'Please enter at least 1 participant',
        variant: 'destructive'
      });
      return;
    }
    
    console.log('✅ Validation passed, starting minting process...');
    setMinting(true);
    try {
      // If paying by card, skip metadata creation and go directly to payment processing
      if (paymentMethod === 'card') {
        console.log('🎫 Card payment flow started');
        const baseApi = (import.meta.env.VITE_API_URL || 'http://localhost:4000');
        console.log('📡 API URL:', baseApi);
        setProcessingPayment(true);
        
        try {
          // Validate card payment fields (no ETH address needed)
          console.log('✅ Validating card payment fields...');
          if (!purchaserEmail || !cardNumber || !cardExpiry || !cardCvv || !cardHolder) {
            throw new Error('Please fill in all payment details');
          }

          // Strip spaces from card number
          const cleanCardNumber = cardNumber.replace(/\s/g, '');
          console.log('💳 Card validated, preparing request...');

          // Check if user is logged in with wallet (from localStorage)
          const userWalletAddress = localStorage.getItem('walletAddress');
          const userEmail = localStorage.getItem('userEmail');
          
          // Use email from localStorage if available, otherwise use the form email
          const emailToUse = userEmail || purchaserEmail;
          
          if (!emailToUse) {
            throw new Error('Please enter your email address');
          }

          const requestBody = {
            eventId: eventId || (eventData && eventData.id),
            tierName: ticketTier.name,
            participantCount: participantCount,
            purchaserEmail: emailToUse,
            cardNumber: cleanCardNumber,
            cardExpiry,
            cardCvv,
            cardHolder,
            organizerAddress: eventData?.organizerAddress || eventData?.organizer || eventData?.owner,
            purchaserWalletAddress: userWalletAddress || null
          };
          
          console.log('📤 Sending payment request to:', `${baseApi}/mock-payment/process`);
          console.log('📦 Request body:', {
            ...requestBody,
            cardNumber: '****' + cleanCardNumber.slice(-4),
            cardCvv: '***'
          });

          // Process mock payment (backend handles everything including minting)
          const paymentResp = await fetch(`${baseApi}/mock-payment/process`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
          });

          console.log('📥 Response received:', paymentResp.status, paymentResp.statusText);

          if (!paymentResp.ok) {
            console.error('❌ Response not OK:', paymentResp.status);
            const errJson = await paymentResp.json();
            console.error('❌ Error response:', errJson);
            throw new Error(errJson.error || 'Payment failed');
          }

          const paymentResult = await paymentResp.json();
          console.log('✅ Payment result:', paymentResult);

          if (!paymentResult.success) {
            console.error('❌ Payment not successful:', paymentResult.error);
            throw new Error(paymentResult.error || 'Payment declined');
          }

          // Payment successful and NFT minted
          console.log('🎉 Payment successful! Minted NFT');
          setMinted(true);
          toast({ 
            title: 'Payment Successful!', 
            description: `NFT minted successfully. Transaction: ${paymentResult.txHash?.slice(0, 10)}...` 
          });

          // Dispatch custom event to refresh dashboard
          window.dispatchEvent(new Event('ticket:purchased'));

          setTimeout(() => {
            setMinted(false);
            onOpenChange(false);
            window.location.reload();
          }, 3000);
          
        } catch (err: any) {
          console.error('💥 Card payment error caught:', err);
          console.error('Error type:', err.constructor?.name);
          console.error('Error message:', err.message);
          console.error('Full error:', err);
          
          let errorMessage = 'Payment failed';
          if (err?.message) {
            errorMessage = err.message;
          } else if (err.toString().includes('Failed to fetch')) {
            errorMessage = 'Cannot connect to server. Please ensure the backend is running on http://localhost:4000';
          }
          
          console.error('🚨 Showing error to user:', errorMessage);
          
          toast({ 
            title: 'Payment Failed', 
            description: errorMessage,
            variant: 'destructive'
          });
        } finally {
          setProcessingPayment(false);
          setMinting(false);
        }

        return; // Exit early for card payments
      }

      // For wallet payments, create metadata first
      const baseApi = (import.meta.env.VITE_API_URL || 'http://localhost:4000');
      const metaResp = await fetch(baseApi + '/metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: eventId || (eventData && eventData.id),
          eventName: eventData?.name || 'Event',
          tierName: ticketTier.name,
          time: eventData?.date,
          location: eventData?.venue,
          attendees: eventData?.attendees || 0,
          imageUrl: eventData?.image || '',
          participantCount: participantCount
        })
      });
      if (!metaResp.ok) throw new Error('failed to create metadata');
      const meta = await metaResp.json();

      // Wallet payment: call marketplace contract to buy and mint
      const eth = (window as any).ethereum;
      if (!eth) throw new Error('wallet not available');
      const provider = new BrowserProvider(eth);
      const signer = await provider.getSigner();

      const marketplaceAddress = import.meta.env.VITE_MARKETPLACE_ADDRESS;
      if (!marketplaceAddress) throw new Error('MARKETPLACE_ADDRESS not configured');

      // Updated ABI to include royaltyBps parameter
      const abi = ["function buyAndMint(address organizer,uint256 tokenId,string tokenURI,string metadataHash,uint256 royaltyBps) payable"];
      const contract = new Contract(marketplaceAddress, abi, signer);

      // price parsing: allow strings like "0.05 ETH" or "0.05"
      let priceStr = String(ticketTier.price || '0');
      priceStr = priceStr.replace(/\s*ETH\s*/i, '').trim();
      const basePriceWei = parseEther(priceStr || '0');
      
      // Multiply price by participant count
      const priceWei = basePriceWei * BigInt(participantCount);

      // choose a tokenId — use timestamp to avoid collisions (for production use sequential id or let contract assign)
      const tokenId = BigInt(Date.now()).toString();

      // organizer address must be present on eventData
      const organizer = eventData?.organizerAddress || eventData?.organizer || eventData?.owner;
      if (!organizer) throw new Error('organizer address not found for event');

      // Convert royalty percentage to basis points (5% = 500, 10% = 1000, etc.)
      const royaltyBps = Math.floor((eventData?.royaltyPercentage || 5.0) * 100);

      const tx = await contract.buyAndMint(organizer, tokenId, meta.tokenURI, meta.metadataHash, royaltyBps, { value: priceWei });
      const receipt = await tx.wait();

      // Get buyer address
      const buyerAddress = await signer.getAddress();

      // Update ticket availability after successful mint
      try {
        const updateResp = await fetch(baseApi + '/tickets/purchase', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: eventId || (eventData && eventData.id),
            tierName: ticketTier.name,
            participantCount: participantCount,
            tokenId: tokenId,
            buyerAddress: buyerAddress,
            txHash: receipt.hash
          })
        });
        
        if (!updateResp.ok) {
          console.warn('Failed to update ticket availability, but NFT was minted');
        }
      } catch (updateErr) {
        console.warn('Error updating ticket availability:', updateErr);
        // Don't fail the whole transaction if ticket update fails
      }

      setMinted(true);
      toast({ title: 'Minted', description: 'Your NFT was minted successfully.' });
      
      // Dispatch custom event to refresh dashboard
      window.dispatchEvent(new Event('ticket:purchased'));
      
      setTimeout(() => {
        setMinted(false);
        onOpenChange(false);
        // Refresh the page to show updated ticket count
        window.location.reload();
      }, 2000);
    } catch (err: any) {
      console.error('buy+mint error', err);
      toast({ title: 'Mint failed', description: err?.message || String(err) });
    } finally {
      setMinting(false);
    }
  };
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-card border-border sm:max-w-md max-h-[90vh] overflow-y-auto">
        {!minted ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-2xl gradient-text">Mint NFT Ticket</DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Confirm your purchase to mint your NFT ticket
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-6 mt-4">
              <div className="glass-card p-6 rounded-xl space-y-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ticket Tier</span>
                  <span className="font-semibold">{ticketTier.name}</span>
                </div>

                {/* Payment method selector */}
                <div className="flex gap-2">
                  <Button variant={paymentMethod === 'wallet' ? 'hero' : 'outline'} size="sm" onClick={() => setPaymentMethod('wallet')}>Pay with Wallet</Button>
                  <Button variant={paymentMethod === 'card' ? 'hero' : 'outline'} size="sm" onClick={() => setPaymentMethod('card')}>Pay with Card</Button>
                </div>

                {paymentMethod === 'card' && (
                  <div className="space-y-3">
                    <div className="border border-neon/30 rounded-lg p-4 bg-neon/5">
                      <div className="text-sm font-semibold mb-2 text-neon">💳 Test Card Numbers</div>
                      <div className="text-xs space-y-1 text-muted-foreground">
                        <div>✅ Success: <span className="font-mono">4111 1111 1111 1111</span></div>
                        <div>✅ Success: <span className="font-mono">5555 5555 5555 4444</span></div>
                        <div>❌ Decline: <span className="font-mono">4000 0000 0000 0002</span></div>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-sm">Email *</Label>
                      <Input 
                        value={purchaserEmail} 
                        onChange={(e) => setPurchaserEmail(e.target.value)} 
                        placeholder="you@example.com"
                        required 
                      />
                      <p className="text-xs text-muted-foreground">
                        We'll send your ticket details to this email
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm">Card Number *</Label>
                      <Input 
                        value={cardNumber} 
                        onChange={(e) => {
                          const val = e.target.value.replace(/\s/g, '');
                          const formatted = val.match(/.{1,4}/g)?.join(' ') || val;
                          setCardNumber(formatted);
                        }} 
                        placeholder="4111 1111 1111 1111"
                        maxLength={19}
                        required 
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2 space-y-2">
                        <Label className="text-sm">Expiry *</Label>
                        <Input 
                          value={cardExpiry} 
                          onChange={(e) => {
                            let val = e.target.value.replace(/\D/g, '');
                            if (val.length >= 2) {
                              val = val.slice(0, 2) + '/' + val.slice(2, 4);
                            }
                            setCardExpiry(val);
                          }} 
                          placeholder="MM/YY"
                          maxLength={5}
                          required 
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm">CVV *</Label>
                        <Input 
                          value={cardCvv} 
                          onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))} 
                          placeholder="123"
                          maxLength={4}
                          type="password"
                          required 
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm">Cardholder Name *</Label>
                      <Input 
                        value={cardHolder} 
                        onChange={(e) => setCardHolder(e.target.value)} 
                        placeholder="JOHN DOE"
                        required 
                      />
                    </div>
                  </div>
                )}
                
                {/* Participant Count Input - No limit */}
                <div className="space-y-2 border-2 border-neon/30 rounded-lg p-4 bg-neon/5">
                  <Label htmlFor="participantCount" className="flex items-center gap-2 text-base font-semibold">
                    <Users className="h-5 w-5 text-neon" />
                    How many participants? *
                  </Label>
                  <Input
                    id="participantCount"
                    type="number"
                    min="1"
                    value={participantCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 1;
                      setParticipantCount(Math.max(1, val));
                    }}
                    className="glass-card border-border text-lg font-bold text-center"
                    placeholder="Enter number of people"
                  />
                  <p className="text-xs text-muted-foreground text-center">
                    💡 Total price = {ticketTier.price} × {participantCount} = <span className="font-bold text-neon">{(parseFloat(ticketTier.price.replace(/\s*ETH\s*/i, '')) * participantCount).toFixed(4)} ETH</span>
                  </p>
                </div>
                
                <div className="border-t border-border pt-4"></div>
                
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Base Price (per person)</span>
                  <div className="text-right">
                    <div className="font-semibold">{ticketTier.price}</div>
                  </div>
                </div>
                
                <div className="flex justify-between items-center bg-gradient-to-r from-ether/20 to-neon/20 rounded-lg p-4 border-2 border-ether/30">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-ether" />
                    <span className="font-semibold">× {participantCount} participant{participantCount > 1 ? 's' : ''}</span>
                  </div>
                  <span className="font-bold text-xl text-ether">
                    {(parseFloat(ticketTier.price.replace(/\s*ETH\s*/i, '')) * participantCount).toFixed(4)} ETH
                  </span>
                </div>
                
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Gas Fee (est.)</span>
                  <div className="text-right">
                    <div className="font-semibold">~$5</div>
                    <div className="text-xs text-muted-foreground">
                      (≈ ₹{(5 * usdToInrRate).toFixed(0)})
                    </div>
                  </div>
                </div>
                
                <div className="border-t-2 border-border pt-4 space-y-2">
                  <div className="flex justify-between text-xl">
                    <span className="font-bold">Total Payment</span>
                    <span className="font-bold gradient-text text-2xl">
                      {(parseFloat(ticketTier.price.replace(/\s*ETH\s*/i, '')) * participantCount).toFixed(4)} ETH
                    </span>
                  </div>
                  {ethToInrRate && (
                    <div className="flex justify-between text-sm text-muted-foreground">
                      <span>Equivalent in INR</span>
                      <span className="font-semibold text-base text-neon">
                        ≈ ₹{((parseFloat(ticketTier.price.replace(/\s*ETH\s*/i, '')) * participantCount) * ethToInrRate).toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              
              <Button
                variant="hero"
                className="w-full"
                size="lg"
                onClick={handleMint}
                disabled={minting || processingPayment}
              >
                {(minting || processingPayment) ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    {paymentMethod === 'card' ? 'Processing Payment...' : 'Minting NFT...'}
                  </>
                ) : (
                  <>
                    {paymentMethod === 'card' ? (
                      <>Pay with Card & Mint NFT</>
                    ) : (
                      <>Pay {(parseFloat(ticketTier.price.replace(/\s*ETH\s*/i, '')) * participantCount).toFixed(4)} ETH & Mint</>
                    )}
                  </>
                )}
              </Button>
              
              <p className="text-xs text-center text-muted-foreground">
                Your NFT ticket for {participantCount} participant{participantCount > 1 ? 's' : ''} will be minted to your wallet
              </p>
            </div>
          </>
        ) : (
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="text-center py-8 space-y-6"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: "spring" }}
            >
              <CheckCircle2 className="h-20 w-20 text-neon mx-auto" />
            </motion.div>
            <div className="space-y-2">
              <h3 className="text-2xl font-bold gradient-text">Success!</h3>
              <p className="text-muted-foreground">
                Your NFT ticket has been minted successfully
              </p>
            </div>
          </motion.div>
        )}
      </DialogContent>
    </Dialog>
  );
};