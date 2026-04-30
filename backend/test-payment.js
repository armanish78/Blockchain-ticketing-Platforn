require('dotenv').config();
const fetch = require('node-fetch');

async function testMockPayment() {
    const API_URL = process.env.BASE_URL || 'http://localhost:4000';
    
    console.log('🧪 Testing Mock Payment Endpoint');
    console.log('API URL:', API_URL);
    console.log('Endpoint:', `${API_URL}/mock-payment/process`);
    console.log('\n' + '='.repeat(60));
    
    const testData = {
        eventId: "test_123",
        tierName: "General",
        participantCount: 1,
        purchaserEmail: "test@example.com",
        cardNumber: "4111111111111111",
        cardExpiry: "12/25",
        cardCvv: "123",
        cardHolder: "Test User",
        organizerAddress: "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb"
    };
    
    console.log('📤 Sending test request...');
    console.log('Request data:', JSON.stringify(testData, null, 2));
    console.log('='.repeat(60) + '\n');
    
    try {
        const startTime = Date.now();
        const response = await fetch(`${API_URL}/mock-payment/process`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(testData)
        });
        
        const duration = Date.now() - startTime;
        
        console.log('\n📥 Response received in', duration, 'ms');
        console.log('Status:', response.status, response.statusText);
        console.log('Headers:', JSON.stringify([...response.headers], null, 2));
        
        const text = await response.text();
        console.log('\nRaw response:', text);
        
        try {
            const json = JSON.parse(text);
            console.log('\nParsed JSON:', JSON.stringify(json, null, 2));
            
            if (json.success) {
                console.log('\n✅ TEST PASSED - Payment processed successfully!');
            } else {
                console.log('\n⚠️ TEST WARNING - Payment failed:', json.error);
            }
        } catch (parseErr) {
            console.log('\n❌ Failed to parse JSON response');
        }
        
    } catch (error) {
        console.error('\n❌ REQUEST FAILED');
        console.error('Error type:', error.constructor.name);
        console.error('Error message:', error.message);
        console.error('Error code:', error.code);
        
        if (error.code === 'ECONNREFUSED') {
            console.log('\n💡 Backend server is not running!');
            console.log('Start it with: node server.js');
        } else if (error.message.includes('Failed to fetch')) {
            console.log('\n💡 Cannot reach backend server');
            console.log('Make sure server.js is running on port 4000');
        }
    }
}

testMockPayment();
