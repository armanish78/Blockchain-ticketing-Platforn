require('dotenv').config();
const { ethers } = require('ethers');

async function checkWallet() {
    console.log('\n🔍 Checking Platform Wallet Configuration...\n');
    
    const RPC_URL = process.env.RPC_URL;
    const PRIVATE_KEY = process.env.PRIVATE_KEY;
    const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
    
    // Check environment variables
    console.log('📋 Environment Variables:');
    console.log('  ✓ RPC_URL:', RPC_URL ? '✓ Set' : '❌ NOT SET');
    console.log('  ✓ PRIVATE_KEY:', PRIVATE_KEY ? '✓ Set' : '❌ NOT SET');
    console.log('  ✓ CONTRACT_ADDRESS:', CONTRACT_ADDRESS ? '✓ Set' : '❌ NOT SET');
    console.log();
    
    if (!RPC_URL || !PRIVATE_KEY || !CONTRACT_ADDRESS) {
        console.log('❌ Missing required environment variables!\n');
        return;
    }
    
    try {
        // Connect to network
        console.log('🔌 Connecting to blockchain...');
        const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
        const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
        
        // Get network info
        const network = await provider.getNetwork();
        console.log('✓ Network:', network.name);
        console.log('✓ Chain ID:', network.chainId);
        console.log();
        
        // Get wallet info
        console.log('👛 Platform Wallet:');
        console.log('  Address:', wallet.address);
        
        // Get balance
        const balance = await provider.getBalance(wallet.address);
        const balanceEth = ethers.utils.formatEther(balance);
        console.log('  Balance:', balanceEth, 'ETH');
        
        if (balance.isZero()) {
            console.log('\n❌ WALLET HAS NO ETH!');
            console.log('Please fund this wallet with Sepolia ETH:');
            console.log('  1. Go to: https://sepoliafaucet.com/');
            console.log('  2. Enter wallet address:', wallet.address);
            console.log('  3. Request testnet ETH\n');
        } else if (parseFloat(balanceEth) < 0.01) {
            console.log('\n⚠️  LOW BALANCE! Wallet may not have enough ETH for multiple transactions.');
            console.log('Consider adding more from: https://sepoliafaucet.com/\n');
        } else {
            console.log('\n✅ Wallet has sufficient balance for transactions!\n');
        }
        
        // Check contract
        console.log('📜 Smart Contract:');
        console.log('  Address:', CONTRACT_ADDRESS);
        
        const code = await provider.getCode(CONTRACT_ADDRESS);
        if (code === '0x') {
            console.log('  Status: ❌ NO CONTRACT AT THIS ADDRESS!');
            console.log('  The contract address may be incorrect or not deployed.\n');
        } else {
            console.log('  Status: ✓ Contract deployed');
            console.log('  Code size:', code.length, 'bytes\n');
        }
        
    } catch (error) {
        console.error('\n❌ Error:', error.message);
        if (error.message.includes('could not detect network')) {
            console.log('\n💡 Tip: Check your RPC_URL is correct and accessible.\n');
        }
    }
}

checkWallet();
