import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { User, LogOut, Mail, Wallet } from "lucide-react";

interface UserProfileProps {
  email?: string;
  address?: string;
  authType: "email" | "wallet";
  onSignOut: () => void;
}

export default function UserProfile({ email, address, authType, onSignOut }: UserProfileProps) {
  const [open, setOpen] = useState(false);

  const displayText = authType === "email" 
    ? email 
    : address 
      ? `${address.slice(0, 6)}...${address.slice(-4)}`
      : "";

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          {authType === "email" ? (
            <Mail className="h-4 w-4" />
          ) : (
            <Wallet className="h-4 w-4" />
          )}
          <span className="max-w-[120px] truncate">{displayText}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          {authType === "email" ? "My Account" : "My Wallet"}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        
        {authType === "email" && email && (
          <DropdownMenuItem disabled>
            <Mail className="mr-2 h-4 w-4" />
            <span className="truncate">{email}</span>
          </DropdownMenuItem>
        )}
        
        {authType === "wallet" && address && (
          <DropdownMenuItem disabled>
            <Wallet className="mr-2 h-4 w-4" />
            <span className="truncate text-xs">{address}</span>
          </DropdownMenuItem>
        )}
        
        <DropdownMenuSeparator />
        
        <DropdownMenuItem
          onClick={() => {
            onSignOut();
            setOpen(false);
          }}
          className="text-red-600 focus:text-red-600"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
