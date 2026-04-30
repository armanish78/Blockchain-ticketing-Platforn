require('dotenv').config();
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

async function deployContract() {
    try {
        console.log('🚀 Starting contract deployment...\n');

        // Read contract source
        const contractPath = path.join(__dirname, 'contracts', 'TicketNFT.sol');
        const contractSource = fs.readFileSync(contractPath, 'utf8');
        
        console.log('📄 Contract loaded from:', contractPath);
        console.log('----------------------------------------');
        console.log(contractSource);
        console.log('----------------------------------------\n');

        // You need to compile this contract first
        console.log('⚠️  CONTRACT COMPILATION REQUIRED');
        console.log('\nPlease compile the contract using one of these methods:\n');
        console.log('Option 1 - Using Remix IDE (Recommended):');
        console.log('  1. Go to https://remix.ethereum.org/');
        console.log('  2. Create a new file: TicketNFT.sol');
        console.log('  3. Paste the contract code from contracts/TicketNFT.sol');
        console.log('  4. Compile it (Ctrl+S or click Compile)');
        console.log('  5. Go to Deploy & Run Transactions');
        console.log('  6. Select "Injected Provider - MetaMask"');
        console.log('  7. Connect with the wallet that has address: 0xCe5840d43cfAaB9019d3104602871a2133b9aADA');
        console.log('  8. Constructor parameters:');
        console.log('     - name_: "Web3Tickets"');
        console.log('     - symbol_: "W3T"');
        console.log('  9. Click Deploy');
        console.log('  10. After deployment, copy the contract address');
        console.log('  11. Call addMinter() with address: 0x4785aB1dfc2D74971470f89cBD9b9B9d038c751D');
        console.log('  12. Update CONTRACT_ADDRESS in your .env file\n');

        console.log('Option 2 - Using Hardhat:');
        console.log('  1. npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox');
        console.log('  2. npx hardhat init');
        console.log('  3. Move TicketNFT.sol to contracts/ folder');
        console.log('  4. Create deployment script');
        console.log('  5. npx hardhat run scripts/deploy.js --network sepolia\n');

        console.log('\n📋 IMPORTANT INFORMATION:');
        console.log('Contract Owner (deployer): 0xCe5840d43cfAaB9019d3104602871a2133b9aADA');
        console.log('Platform Wallet (minter):  0x4785aB1dfc2D74971470f89cBD9b9B9d038c751D');
        console.log('\nAfter deployment, you MUST call addMinter() to authorize the platform wallet!');

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

deployContract();
