import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Ticket, LogIn, Scan, LayoutDashboard } from "lucide-react";
import { motion } from "framer-motion";
import React, { useState, useEffect } from "react";
import { AuthModal } from "./AuthModal";
import UserProfile from "./UserProfile";

export const Navigation = () => {
  const location = useLocation();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [authType, setAuthType] = useState<"email" | "wallet" | null>(null);

  // Initialize from localStorage
  useEffect(() => {
    try {
      const storedAuthType = localStorage.getItem('authType');
      if (storedAuthType === 'email') {
        const email = localStorage.getItem('userEmail');
        if (email) {
          setUserEmail(email);
          setAuthType('email');
        }
      } else if (storedAuthType === 'wallet') {
        const address = localStorage.getItem('walletAddress');
        if (address) {
          setWalletAddress(address);
          setAuthType('wallet');
        }
      }
    } catch (e) {
      console.error('Error loading auth state:', e);
    }
  }, []);

  // Listen for authentication events
  useEffect(() => {
    const onAuthenticated = (e: any) => {
      const detail = e?.detail;
      if (detail?.type === 'email' && detail?.email) {
        setUserEmail(detail.email);
        setWalletAddress(null);
        setAuthType('email');
      } else if (detail?.type === 'wallet' && detail?.address) {
        setWalletAddress(detail.address);
        setUserEmail(null);
        setAuthType('wallet');
      }
    };

    const onSignOut = () => {
      setUserEmail(null);
      setWalletAddress(null);
      setAuthType(null);
    };

    window.addEventListener('user:authenticated', onAuthenticated as EventListener);
    window.addEventListener('user:signout', onSignOut as EventListener);

    return () => {
      window.removeEventListener('user:authenticated', onAuthenticated as EventListener);
      window.removeEventListener('user:signout', onSignOut as EventListener);
    };
  }, []);

  const handleSignOut = () => {
    try {
      localStorage.removeItem('authToken');
      localStorage.removeItem('userEmail');
      localStorage.removeItem('userId');
      localStorage.removeItem('walletAddress');
      localStorage.removeItem('authType');
    } catch (e) {
      console.error('Error clearing auth state:', e);
    }
    window.dispatchEvent(new CustomEvent('user:signout'));
    setUserEmail(null);
    setWalletAddress(null);
    setAuthType(null);
  };

  const isAuthenticated = authType !== null;
  
  return (
    <>
      <motion.nav 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="fixed top-0 left-0 right-0 z-50 glass-card border-b"
      >
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 group">
            <div className="relative">
              <Ticket className="h-8 w-8 text-neon group-hover:rotate-12 transition-transform" />
              <div className="absolute inset-0 bg-neon blur-xl opacity-50 group-hover:opacity-100 transition-opacity" />
            </div>
            <span className="text-2xl font-bold gradient-text">W3T</span>
          </Link>
          
          <div className="flex items-center gap-6">
            <Link 
              to="/events" 
              className={`text-sm font-medium transition-colors ${
                location.pathname.includes('/events') 
                  ? 'text-neon' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Explore Events
            </Link>
            
            <Link 
              to="/organizer" 
              className={`text-sm font-medium transition-colors ${
                location.pathname.includes('/organizer') 
                  ? 'text-neon' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              For Organizers
            </Link>
            
            <Link 
              to="/scanner" 
              className={`text-sm font-medium transition-colors ${
                location.pathname === '/scanner'
                  ? 'text-neon' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2">
                <Scan className="h-4 w-4" />
                Scan Tickets
              </div>
            </Link>
            
            <Link 
              to="/tickets-dashboard" 
              className={`text-sm font-medium transition-colors ${
                location.pathname === '/tickets-dashboard'
                  ? 'text-neon' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2">
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </div>
            </Link>
            
            {!isAuthenticated ? (
              <Button 
                variant="hero" 
                size="sm" 
                className="gap-2"
                onClick={() => setAuthModalOpen(true)}
              >
                <LogIn className="h-4 w-4" />
                Login / Sign Up
              </Button>
            ) : (
              <UserProfile 
                email={userEmail || undefined}
                address={walletAddress || undefined}
                authType={authType as "email" | "wallet"}
                onSignOut={handleSignOut}
              />
            )}
          </div>
        </div>
      </motion.nav>
      
      <AuthModal open={authModalOpen} onOpenChange={setAuthModalOpen} />
    </>
  );
};