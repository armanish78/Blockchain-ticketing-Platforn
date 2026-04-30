require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const { ethers } = require('ethers');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const fetch = require('node-fetch');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
// Restrict CORS to one or more frontend origins during development.
// Set FRONTEND_ORIGIN as a single origin or comma-separated list (e.g. http://localhost:8080,http://localhost:8081)
// By default allow common local dev ports including Vite's default 5173
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:8080,http://localhost:8081,http://localhost:5173';
const FRONTEND_ORIGINS = FRONTEND_ORIGIN.split(',').map(s => s.trim());

app.use(
	cors({
		origin: function(origin, callback) {
			// Allow non-browser requests (e.g. curl, server-to-server) when origin is undefined
			if (!origin) return callback(null, true);
			if (FRONTEND_ORIGINS.includes(origin)) return callback(null, true);
			return callback(new Error('CORS policy: Origin not allowed'), false);
		},
		methods: ['GET', 'POST', 'OPTIONS'],
		allowedHeaders: ['Content-Type', 'Authorization'],
		credentials: false,
	})
);

// Parse JSON bodies - MUST come before request logging that uses req.body
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Define PORT early so it can be used in route handlers
const PORT = process.env.PORT || 4000;

// Request logging middleware - NOW req.body is parsed
app.use((req, res, next) => {
    const timestamp = new Date().toISOString();
    console.log(`\n[${timestamp}] ${req.method} ${req.path}`);
    if (req.method === 'POST' || req.method === 'PUT') {
        console.log('Body keys:', Object.keys(req.body || {}));
        console.log('Body preview:', JSON.stringify(req.body || {}).substring(0, 200));
    }
    next();
});

// Error handling for uncaught exceptions
process.on('uncaughtException', (err) => {
    console.error('💥 UNCAUGHT EXCEPTION:', err);
    console.error('Stack:', err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('💥 UNHANDLED REJECTION at:', promise);
    console.error('Reason:', reason);
});

// In-memory nonce store (for demo). For production, persist nonces per address in DB.
const nonces = new Map();

function generateNonce() {
	return Math.floor(Math.random() * 1000000).toString();
}
// Serve static client helper from / (public folder)
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

// Configure multer for image uploads
const storage = multer.diskStorage({
	destination: function (req, file, cb) {
		const uploadsDir = path.join(publicDir, 'uploads');
		if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
		cb(null, uploadsDir);
	},
	filename: function (req, file, cb) {
		const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
		cb(null, uniqueSuffix + path.extname(file.originalname));
	}
});

const upload = multer({ 
	storage: storage,
	limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
	fileFilter: function (req, file, cb) {
		const allowedTypes = /jpeg|jpg|png|gif|webp/;
		const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
		const mimetype = allowedTypes.test(file.mimetype);
		if (mimetype && extname) {
			return cb(null, true);
		}
		cb(new Error('Only image files (jpeg, jpg, png, gif, webp) are allowed!'));
	}
});

// Helper function to create composite NFT image with QR code
async function createNFTTicketImage(eventImageUrl, tokenId, eventName, tierName, participantCount = 1) {
	try {
		const nftDir = path.join(publicDir, 'nft-images');
		if (!fs.existsSync(nftDir)) fs.mkdirSync(nftDir, { recursive: true });
		
		const outputFilename = `nft-${tokenId}-${Date.now()}.png`;
		const outputPath = path.join(nftDir, outputFilename);
		
		// Determine if eventImageUrl is local or remote
		let eventImageBuffer;
		if (eventImageUrl.startsWith('http://') || eventImageUrl.startsWith('https://')) {
			// Fetch remote image
			const response = await fetch(eventImageUrl);
			if (!response.ok) throw new Error('Failed to fetch event image');
			eventImageBuffer = Buffer.from(await response.arrayBuffer());
		} else {
			// Local file path - extract filename from URL
			const filename = eventImageUrl.split('/uploads/').pop();
			const localPath = path.join(publicDir, 'uploads', filename);
			if (!fs.existsSync(localPath)) throw new Error('Event image not found locally');
			eventImageBuffer = fs.readFileSync(localPath);
		}
		
		// Create composite image: event image on top, info bar at bottom
		const eventImage = sharp(eventImageBuffer);
		const metadata = await eventImage.metadata();
		
		// Standardize dimensions for NFT (1200x800 recommended)
		const standardWidth = 1200;
		const standardHeight = 800;
		const imageWidth = standardWidth;
		const imageHeight = standardHeight;
		
		// Info section dimensions for ticket details
		const infoSectionHeight = 250;
		const totalHeight = imageHeight + infoSectionHeight;
		
		// Create white background section with ticket information
		const infoSection = Buffer.from(
			`<svg width="${imageWidth}" height="${infoSectionHeight}">
				<rect width="${imageWidth}" height="${infoSectionHeight}" fill="#ffffff"/>
				
				<!-- Token ID - Large and prominent -->
				<text x="${imageWidth / 2}" y="60" font-family="Arial, sans-serif" font-size="48" font-weight="bold" text-anchor="middle" fill="#000000">TOKEN ID: ${tokenId}</text>
				
				<!-- Tier and Participants info -->
				<text x="${imageWidth / 2}" y="110" font-family="Arial, sans-serif" font-size="22" text-anchor="middle" fill="#333333">Tier: ${tierName}</text>
				<text x="${imageWidth / 2}" y="145" font-family="Arial, sans-serif" font-size="22" text-anchor="middle" fill="#333333">Participants: ${participantCount}</text>
				
				<!-- Instructions -->
				<text x="${imageWidth / 2}" y="195" font-family="Arial, sans-serif" font-size="16" text-anchor="middle" fill="#666666">Show this Token ID at event entry for verification</text>
			</svg>`
		);
		
		// Resize event image to standard dimensions
		const resizedEventImage = await eventImage
			.resize(imageWidth, imageHeight, { fit: 'cover', position: 'center' })
			.toBuffer();
		
		// Composite everything together (no QR code needed)
		await sharp({
			create: {
				width: imageWidth,
				height: totalHeight,
				channels: 4,
				background: { r: 255, g: 255, b: 255, alpha: 1 }
			}
		})
		.composite([
			{ input: resizedEventImage, top: 0, left: 0 },
			{ input: infoSection, top: imageHeight, left: 0 }
		])
		.png()
		.toFile(outputPath);
		
		const BASE_URL = process.env.BASE_URL || 'http://localhost:4000';
		return `${BASE_URL}/nft-images/${outputFilename}`;
	} catch (err) {
		console.error('NFT image creation error:', err);
		// Fallback to original image if composite fails
		return eventImageUrl;
	}
}

// Upload image endpoint
app.post('/upload', upload.single('image'), (req, res) => {
	try {
		if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
		const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT || 4000}`;
		const imageUrl = `${BASE_URL}/uploads/${req.file.filename}`;
		return res.json({ ok: true, imageUrl, filename: req.file.filename });
	} catch (err) {
		console.error('upload error', err);
		return res.status(500).json({ error: 'upload failed', detail: String(err) });
	}
});

// Request a nonce for an address
app.post('/auth/nonce', (req, res) => {
	const { address } = req.body || {};
	if (!address) return res.status(400).json({ error: 'address required' });
	const addr = address.toLowerCase();
	const nonce = generateNonce();
	nonces.set(addr, nonce);
	return res.json({ nonce });
});

// Verify signature of the nonce
app.post('/auth/verify', (req, res) => {
	const { address, signature } = req.body || {};
	if (!address || !signature) return res.status(400).json({ error: 'address and signature required' });
	const addr = address.toLowerCase();
	const nonce = nonces.get(addr);
	if (!nonce) return res.status(400).json({ error: 'nonce not found for address' });
	const message = `Login nonce: ${nonce}`;
	try {
		const recovered = ethers.utils.verifyMessage(message, signature);
		if (recovered.toLowerCase() === addr) {
			// Authentication successful. For demo, we remove nonce so it can't be reused.
			nonces.delete(addr);
			return res.json({ ok: true, address: recovered });
		}
		return res.status(401).json({ ok: false, error: 'signature mismatch' });
	} catch (err) {
		console.error('verify error', err);
		return res.status(500).json({ error: 'verification failed' });
	}
});

// Mint NFT endpoint
// Expects body: { toAddress, eventName, time, location, tier, attendees, imageUrl }
app.post('/mint', async (req, res) => {
	const { toAddress, eventName, time, location, tier, attendees, imageUrl } = req.body || {};
	if (!toAddress || !eventName || !time || !location || !tier || !attendees || !imageUrl) {
		return res.status(400).json({ error: 'missing required fields' });
	}

	try {
		// Build metadata JSON following common NFT metadata schema
		const metadata = {
			name: `${eventName} - ${tier} Ticket`,
			description: `Ticket for ${eventName} (${tier})`,
			image: imageUrl,
			properties: {
				eventName,
				time,
				location,
				tier,
				attendees: Number(attendees)
			}
		};

		const metadataString = JSON.stringify(metadata, null, 2);

		// Prepare storage path (local fallback). In production, use IPFS / nft.storage and set NFT_STORAGE_KEY.
		const metadataDir = path.join(publicDir, 'metadata');
		if (!fs.existsSync(metadataDir)) fs.mkdirSync(metadataDir, { recursive: true });

		const id = Date.now().toString();
		const filename = `${id}.json`;
		const filepath = path.join(metadataDir, filename);
		fs.writeFileSync(filepath, metadataString, 'utf8');

		const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
		const tokenURI = `${BASE_URL}/metadata/${filename}`;

		// Compute a metadata hash to store on-chain for verification
		const metadataHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(metadataString));

		// Mint on-chain by calling the deployed contract
		const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
		const PRIVATE_KEY = process.env.PRIVATE_KEY;
		const RPC_URL = process.env.RPC_URL || 'http://localhost:8545';

		if (!CONTRACT_ADDRESS || !PRIVATE_KEY) {
			return res.status(500).json({ error: 'CONTRACT_ADDRESS and PRIVATE_KEY must be set in env to mint' });
		}

		// Minimal ABI for the mint function and tokenURI/metadataHash getters
		const ABI = [
			{
				"inputs": [
					{ "internalType": "address", "name": "to", "type": "address" },
					{ "internalType": "uint256", "name": "tokenId", "type": "uint256" },
					{ "internalType": "string", "name": "tokenURI", "type": "string" },
					{ "internalType": "string", "name": "metadataHash", "type": "string" }
				],
				"name": "mint",
				"outputs": [],
				"stateMutability": "nonpayable",
				"type": "function"
			},
			{ "inputs": [ { "internalType": "uint256", "name": "", "type": "uint256" } ], "name": "metadataHash", "outputs": [ { "internalType": "string", "name": "", "type": "string" } ], "stateMutability": "view", "type": "function" },
			{ "inputs": [ { "internalType": "uint256", "name": "tokenId", "type": "uint256" } ], "name": "tokenURI", "outputs": [ { "internalType": "string", "name": "", "type": "string" } ], "stateMutability": "view", "type": "function" }
		];

		const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
		const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
		const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, wallet);

		// Choose a tokenId (simple approach: timestamp). For production you might want a sequential counter.
		const tokenId = BigInt(Date.now());

		const tx = await contract.mint(toAddress, tokenId, tokenURI, metadataHash);
		const receipt = await tx.wait();

		return res.json({ ok: true, tokenId: tokenId.toString(), tokenURI, metadataHash, txHash: receipt.transactionHash });
	} catch (err) {
		console.error('mint error', err);
		return res.status(500).json({ error: 'mint failed', detail: String(err) });
	}
});

// Create and store metadata JSON (no on-chain mint) - used by frontend prior to atomic buy
// Expects: { eventId, eventName, tierName, time, location, attendees, imageUrl, participantCount }
app.post('/metadata', async (req, res) => {
	try {
		const { eventId, eventName, tierName, time, location, attendees, imageUrl, extra, participantCount } = req.body;
		if (!eventId || !eventName || !tierName || !imageUrl) return res.status(400).json({ error: 'missing required metadata fields' });

		// Generate unique tokenId for this metadata
		const tokenId = Date.now().toString();
		
		const actualParticipants = participantCount || 1;
		
		// Create composite NFT image with QR code at the bottom (includes participant count)
		const nftImageUrl = await createNFTTicketImage(imageUrl, tokenId, eventName, tierName, actualParticipants);
		
		const metadata = {
			name: `${eventName} - ${tierName} Ticket`,
			description: `Ticket for ${eventName} (${tierName}) - Valid for ${actualParticipants} participant${actualParticipants > 1 ? 's' : ''}`,
			image: nftImageUrl, // Use the composite image with QR code
			attributes: [
				{ trait_type: "Event", value: eventName },
				{ trait_type: "Tier", value: tierName },
				{ trait_type: "Date", value: time || "TBA" },
				{ trait_type: "Location", value: location || "TBA" },
				{ trait_type: "Token ID", value: tokenId },
				{ trait_type: "Participants", value: String(actualParticipants) }
			],
			properties: {
				eventId,
				eventName,
				tierName,
				time: time || null,
				location: location || null,
				attendees: attendees ? Number(attendees) : 0,
				tokenId,
				participantCount: actualParticipants,
				extra: extra || null
			}
		};

		const metadataString = JSON.stringify(metadata, null, 2);
		const metadataDir = path.join(publicDir, 'metadata');
		if (!fs.existsSync(metadataDir)) fs.mkdirSync(metadataDir, { recursive: true });
		const id = Date.now().toString();
		const filename = `${id}.json`;
		const filepath = path.join(metadataDir, filename);
		fs.writeFileSync(filepath, metadataString, 'utf8');

		const BASE_URL = process.env.BASE_URL || `http://localhost:4000`;
		const tokenURI = `${BASE_URL}/metadata/${filename}`;
		const metadataHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(metadataString));

		return res.json({ ok: true, tokenURI, metadataHash, filename, id, tokenId, nftImageUrl });
	} catch (err) {
		console.error('metadata create error', err);
		return res.status(500).json({ error: 'metadata creation failed', detail: String(err) });
	}
});

// PORT is defined at the top of the file
app.listen(PORT, () => {
	console.log(`Backend server listening on http://localhost:${PORT}`);
	console.log(`Serving static files from ${publicDir}`);
});

// Simple events storage (persist to disk under backend/data/events.json)
const dataDir = path.join(__dirname, 'data');
const eventsFile = path.join(dataDir, 'events.json');
const purchasesFile = path.join(dataDir, 'purchases.json');
const usersFile = path.join(dataDir, 'users.json');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
if (!fs.existsSync(eventsFile)) fs.writeFileSync(eventsFile, JSON.stringify([]), 'utf8');
if (!fs.existsSync(purchasesFile)) fs.writeFileSync(purchasesFile, JSON.stringify([]), 'utf8');
if (!fs.existsSync(usersFile)) fs.writeFileSync(usersFile, JSON.stringify([]), 'utf8');

function readEvents() {
	try {
		const raw = fs.readFileSync(eventsFile, 'utf8');
		return JSON.parse(raw);
	} catch (e) {
		return [];
	}
}

function writeEvents(events) {
	fs.writeFileSync(eventsFile, JSON.stringify(events, null, 2), 'utf8');
}

function readPurchases() {
	try {
		const raw = fs.readFileSync(purchasesFile, 'utf8');
		return JSON.parse(raw);
	} catch (e) {
		return [];
	}
}

function writePurchases(p) {
	fs.writeFileSync(purchasesFile, JSON.stringify(p, null, 2), 'utf8');
}

function readUsers() {
	try {
		const raw = fs.readFileSync(usersFile, 'utf8');
		return JSON.parse(raw);
	} catch (e) {
		return [];
	}
}

function writeUsers(u) {
	fs.writeFileSync(usersFile, JSON.stringify(u, null, 2), 'utf8');
}

// Helper: get ETH->INR rate (tries CoinGecko, falls back to env or default)
async function getEthToInrRate() {
    try {
        const resp = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=inr');
        if (resp.ok) {
            const j = await resp.json();
            const rate = j?.ethereum?.inr;
            if (rate) return Number(rate);
        }
    } catch (e) {
        console.warn('coingecko fetch failed', e);
    }
    const envRate = Number(process.env.ETH_INR_RATE || 0);
    if (envRate && envRate > 0) return envRate;
    // default fallback (approx) - update in env for accuracy
    return 150000; 
}

// Mock Payment Card Validation
function validateMockCard(cardNumber) {
    const cleaned = String(cardNumber).replace(/\s/g, '');
    
    // Test cards that succeed
    const successCards = [
        '4111111111111111', // Visa
        '5555555555554444', // Mastercard
        '378282246310005',  // Amex
        '6011111111111117'  // Discover
    ];
    
    // Test cards that fail
    const failCards = [
        '4000000000000002', // Generic decline
        '4000000000000069', // Expired card
        '4000000000000127'  // Incorrect CVC
    ];
    
    if (successCards.includes(cleaned)) {
        return { success: true, message: 'Payment successful' };
    }
    
    if (failCards.includes(cleaned)) {
        return { success: false, message: 'Payment declined' };
    }
    
    // Basic Luhn algorithm check for other cards
    if (cleaned.length >= 13 && cleaned.length <= 19 && /^\d+$/.test(cleaned)) {
        return { success: true, message: 'Payment successful' };
    }
    
    return { success: false, message: 'Invalid card number' };
}// GET list of events
app.get('/events', (req, res) => {
	const events = readEvents();
	res.json(events);
});

// POST create event
app.post('/events', (req, res) => {
	const { name, description, category, image, date, endDate, venue, location, ticketTiers, organizerAddress, royaltyPercentage } = req.body || {};
	if (!name || !date || !venue || !location) return res.status(400).json({ error: 'missing required fields' });
	if (!organizerAddress) return res.status(400).json({ error: 'organizerAddress required' });
	
	// Validate royalty percentage (0-20%)
	let royalty = parseFloat(royaltyPercentage) || 5.0; // Default 5%
	if (royalty < 0) royalty = 0;
	if (royalty > 20) royalty = 20; // Max 20%
	
	const events = readEvents();
	const id = Date.now().toString();
	const ev = {
		id,
		name,
		description: description || '',
		category: category || '',
		image: image || '',
		date,
		endDate: endDate || null,
		venue,
		location,
		ticketTiers: ticketTiers || [],
		attendees: 0,
		price: ticketTiers && ticketTiers[0] ? ticketTiers[0].price : 'TBA',
		organizerAddress: organizerAddress.toLowerCase(),
		royaltyPercentage: royalty, // Store organizer's custom royalty %
		createdAt: new Date().toISOString(),
	};
	events.unshift(ev);
	writeEvents(events);
	return res.json(ev);
});

// GET events by organizer address
app.get('/events/organizer/:address', (req, res) => {
	const address = req.params.address?.toLowerCase();
	if (!address) return res.status(400).json({ error: 'address required' });
	const events = readEvents();
	const organizerEvents = events.filter(e => e.organizerAddress?.toLowerCase() === address);
	
	// Calculate statistics
	const totalEvents = organizerEvents.length;
	const activeEvents = organizerEvents.filter(e => new Date(e.date) > new Date()).length;
	const totalTicketsSold = organizerEvents.reduce((sum, e) => sum + (e.attendees || 0), 0);
	const totalTickets = organizerEvents.reduce((sum, e) => {
		if (e.ticketTiers && Array.isArray(e.ticketTiers)) {
			return sum + e.ticketTiers.reduce((tierSum, t) => tierSum + (t.total || 0), 0);
		}
		return sum;
	}, 0);
	
	// Calculate revenue (sum of ticket prices * attendees per event)
	let totalRevenue = 0;
	organizerEvents.forEach(e => {
		if (e.ticketTiers && Array.isArray(e.ticketTiers)) {
			e.ticketTiers.forEach(tier => {
				const priceStr = String(tier.price || '0').replace(/\s*ETH\s*/i, '').trim();
				const price = parseFloat(priceStr) || 0;
				const sold = (tier.total || 0) - (tier.available || 0);
				totalRevenue += price * sold;
			});
		}
	});

	return res.json({
		events: organizerEvents,
		stats: {
			totalEvents,
			activeEvents,
			totalTicketsSold,
			totalTickets,
			totalRevenue: totalRevenue.toFixed(4) + ' ETH'
		}
	});
});

// POST endpoint to reduce ticket availability after purchase
app.post('/tickets/purchase', (req, res) => {
	try {
		const { eventId, tierName, participantCount, tokenId, buyerAddress, txHash } = req.body;
		if (!eventId || !tierName) {
			return res.status(400).json({ error: 'eventId and tierName required' });
		}

		const actualParticipants = participantCount || 1;
		const events = readEvents();
		const eventIndex = events.findIndex(e => e.id === eventId);
		
		if (eventIndex === -1) {
			return res.status(404).json({ error: 'event not found' });
		}

		const event = events[eventIndex];
		const tierIndex = event.ticketTiers?.findIndex(t => t.name === tierName);
		
		if (tierIndex === -1 || tierIndex === undefined) {
			return res.status(404).json({ error: 'ticket tier not found' });
		}

		const tier = event.ticketTiers[tierIndex];
		
		if (tier.available <= 0) {
			return res.status(400).json({ error: 'no tickets available' });
		}

		// Reduce available count (1 NFT sold regardless of participant count)
		tier.available -= 1;
		// Increment attendees by actual participant count
		event.attendees = (event.attendees || 0) + actualParticipants;
		
		// Store ticket information for verification if tokenId provided
		if (tokenId) {
			if (!event.tickets) {
				event.tickets = [];
			}
			event.tickets.push({
				tokenId: String(tokenId),
				tier: tierName,
				owner: buyerAddress || 'unknown',
				participants: actualParticipants,
				purchaseDate: new Date().toISOString(),
				txHash: txHash || null
			});
		}
		
		// Save updated events
		events[eventIndex] = event;
		writeEvents(events);

		return res.json({ 
			success: true, 
			event, 
			tier: {
				name: tier.name,
				available: tier.available,
				total: tier.total
			},
			participantCount: actualParticipants
		});
	} catch (err) {
		console.error('ticket purchase update error:', err);
		return res.status(500).json({ error: 'failed to update ticket availability' });
	}
});

// Mock Payment Gateway - Process Card Payment (Test Mode Only)
app.post('/mock-payment/process', async (req, res) => {
    const startTime = Date.now();
    console.log('\n' + '='.repeat(60));
    console.log('=== MOCK PAYMENT PROCESS STARTED ===');
    console.log('='.repeat(60));
    console.log('Time:', new Date().toISOString());
    console.log('Request body:', JSON.stringify(req.body, null, 2));
    
    // Ensure we always send a response
    let responseSent = false;
    const sendResponse = (statusCode, data) => {
        if (!responseSent) {
            responseSent = true;
            const duration = Date.now() - startTime;
            console.log(`\n📊 Response sent (${statusCode}) in ${duration}ms`);
            res.status(statusCode).json(data);
        }
    };
    
    try {
        const { eventId, tierName, participantCount, purchaserEmail, cardNumber, cardExpiry, cardCvv, cardHolder, organizerAddress, purchaserWalletAddress } = req.body || {};
        
        console.log('\n📋 Extracted fields:');
        console.log('  - eventId:', eventId);
        console.log('  - tierName:', tierName);
        console.log('  - participantCount:', participantCount);
        console.log('  - purchaserEmail:', purchaserEmail);
        console.log('  - cardNumber:', cardNumber ? '***' + cardNumber.slice(-4) : 'missing');
        console.log('  - organizerAddress:', organizerAddress);
        console.log('  - purchaserWalletAddress:', purchaserWalletAddress || 'not provided');
        
        if (!eventId || !tierName || !purchaserEmail || !cardNumber) {
            console.log('❌ Missing required fields');
            return sendResponse(400, { success: false, error: 'Missing required fields' });
        }
        
        if (!organizerAddress) {
            console.log('❌ Organizer address missing');
            return sendResponse(400, { success: false, error: 'Organizer address is required' });
        }

        const actualParticipants = participantCount || 1;
        console.log('\n✅ Validation passed, participants:', actualParticipants);

        // Validate mock card
        console.log('\n💳 Validating card number...');
        const cardValidation = validateMockCard(cardNumber);
        
        // Simulate processing delay (1-2 seconds)
        console.log('⏳ Simulating payment processing delay...');
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        if (!cardValidation.success) {
            console.log('❌ Card validation failed:', cardValidation.message);
            return sendResponse(400, { 
                success: false, 
                error: cardValidation.message 
            });
        }
        console.log('✅ Card validated successfully');

        // Get event details
        console.log('\n📅 Fetching event:', eventId);
        const events = readEvents();
        const ev = events.find(e => e.id === String(eventId));
        if (!ev) {
            console.log('❌ Event not found:', eventId);
            return sendResponse(404, { success: false, error: 'Event not found' });
        }
        console.log('✅ Event found:', ev.name);

        const tier = (ev.ticketTiers || []).find(t => t.name === tierName);
        if (!tier) {
            console.log('❌ Ticket tier not found:', tierName);
            return sendResponse(404, { success: false, error: 'Ticket tier not found' });
        }
        console.log('✅ Tier found:', tierName, '- Price:', tier.price);

        // Parse ETH price and convert to INR
        let priceEth = 0;
        try {
            priceEth = parseFloat(String(tier.price || '0').replace(/\s*ETH\s*/i, '').trim()) || 0;
        } catch (e) {
            priceEth = 0;
        }

        // Calculate total price for participants
        const totalPriceEth = priceEth * actualParticipants;
        console.log('💰 Price calculation: ', priceEth, '×', actualParticipants, '=', totalPriceEth, 'ETH');

        const rate = await getEthToInrRate();
        const inrAmount = totalPriceEth * rate;
        console.log('💱 INR conversion rate:', rate, '- Total INR:', inrAmount);

        // Generate unique order ID
        const orderId = `MOCK_${Date.now()}`;
        console.log('🆔 Order ID generated:', orderId);

        // Check idempotency
        const purchases = readPurchases();
        if (purchases.find(p => p.orderId === orderId)) {
            console.log('⚠️ Order already processed:', orderId);
            return sendResponse(200, { success: false, error: 'Order already processed' });
        }

        // Create NFT metadata
        console.log('\n🎨 Creating NFT assets...');
        const tokenId = BigInt(Date.now()).toString();
        console.log('🎫 Token ID generated:', tokenId);
        
        const imageUrl = ev?.image || '';
        console.log('🖼️ Creating NFT ticket image...');
        const nftImageUrl = await createNFTTicketImage(imageUrl, tokenId, ev?.name || 'Event', tierName, actualParticipants);
        console.log('✅ NFT image created:', nftImageUrl);
        
        const metadata = {
            name: `${ev?.name || 'Event'} - ${tierName} Ticket`,
            description: `Ticket for ${ev?.name || 'Event'} (${tierName}) - ${actualParticipants} participant${actualParticipants > 1 ? 's' : ''}`,
            image: nftImageUrl,
            attributes: [
                { trait_type: "Event", value: ev?.name || 'Event' },
                { trait_type: "Tier", value: tierName },
                { trait_type: "Token ID", value: tokenId },
                { trait_type: "Participants", value: actualParticipants }
            ],
            properties: {
                eventId,
                eventName: ev?.name || null,
                tierName,
                tokenId,
                participants: actualParticipants
            }
        };
        
        const metadataString = JSON.stringify(metadata, null, 2);
        const metadataDir = path.join(publicDir, 'metadata');
        if (!fs.existsSync(metadataDir)) fs.mkdirSync(metadataDir, { recursive: true });
        const filename = `${Date.now()}-mock.json`;
        fs.writeFileSync(path.join(metadataDir, filename), metadataString, 'utf8');
        console.log('📝 Metadata file created:', filename);
        
        const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
        const tokenURI = `${BASE_URL}/metadata/${filename}`;
        const metadataHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(metadataString));
        console.log('🔗 Token URI:', tokenURI);
        console.log('🔐 Metadata hash:', metadataHash);

        // Mint NFT on-chain to PLATFORM OWNER (server wallet), not to purchaser
        const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
        const PRIVATE_KEY = process.env.PRIVATE_KEY;
        const RPC_URL1 = process.env.RPC_URL1 || process.env.RPC_URL;
        const RPC_URL2 = process.env.RPC_URL2;
        
        console.log('⚙️ Contract configuration:');
        console.log('  - Contract Address:', CONTRACT_ADDRESS);
        console.log('  - Primary RPC:', RPC_URL1);
        console.log('  - Fallback RPC:', RPC_URL2 || 'Not configured');
        console.log('  - Private Key:', PRIVATE_KEY ? `${PRIVATE_KEY.substring(0, 10)}...` : 'NOT SET');
        
        if (!CONTRACT_ADDRESS || !PRIVATE_KEY) {
            console.error('❌ CONTRACT_ADDRESS or PRIVATE_KEY missing - cannot mint');
            return sendResponse(500, { success: false, error: 'Server not configured for minting' });
        }

        const ABI = [
            {
                "inputs": [
                    { "internalType": "address", "name": "to", "type": "address" },
                    { "internalType": "uint256", "name": "tokenId", "type": "uint256" },
                    { "internalType": "string", "name": "tokenURI", "type": "string" },
                    { "internalType": "string", "name": "metadataHash", "type": "string" }
                ],
                "name": "mint",
                "outputs": [],
                "stateMutability": "nonpayable",
                "type": "function"
            }
        ];

        console.log('🔌 Connecting to blockchain...');
        let provider, wallet, contract;
        try {
            provider = new ethers.providers.JsonRpcProvider(RPC_URL1);
            await provider.getNetwork(); // Test connection
            console.log('✅ Connected to primary RPC');
        } catch (rpcError) {
            console.log('⚠️ Primary RPC failed, trying fallback...');
            if (RPC_URL2) {
                try {
                    provider = new ethers.providers.JsonRpcProvider(RPC_URL2);
                    await provider.getNetwork();
                    console.log('✅ Connected to fallback RPC');
                } catch (fallbackError) {
                    console.error('❌ Both RPC URLs failed');
                    return sendResponse(500, { success: false, error: 'Cannot connect to blockchain network' });
                }
            } else {
                console.error('❌ Primary RPC failed and no fallback configured');
                return sendResponse(500, { success: false, error: 'Cannot connect to blockchain network' });
            }
        }
        
        wallet = new ethers.Wallet(PRIVATE_KEY, provider);
        contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, wallet);
        
        console.log('👛 Platform wallet address:', wallet.address);
        
        // Check wallet balance
        try {
            const balance = await provider.getBalance(wallet.address);
            const balanceEth = ethers.utils.formatEther(balance);
            console.log('💰 Wallet balance:', balanceEth, 'ETH');
            
            if (balance.isZero() || parseFloat(balanceEth) < 0.001) {
                console.error('❌ Insufficient ETH balance for gas fees');
                return res.status(500).json({ 
                    error: 'Insufficient ETH balance', 
                    detail: `Platform wallet needs ETH for gas. Current balance: ${balanceEth} ETH. Please fund wallet: ${wallet.address}` 
                });
            }
        } catch (balanceErr) {
            console.error('⚠️ Could not check balance:', balanceErr.message);
        }
        
        // Check network connection
        try {
            const network = await provider.getNetwork();
            console.log('🌐 Connected to network:', network.name, '(chainId:', network.chainId + ')');
        } catch (netErr) {
            console.error('❌ Network connection failed:', netErr.message);
            return sendResponse(500, { 
                success: false,
                error: 'Cannot connect to blockchain network', 
                detail: netErr.message 
            });
        }

        // Mint NFT to purchaser if wallet provided, otherwise to platform
        console.log('\n⛓️ BLOCKCHAIN MINTING PHASE');
        const mintToAddress = purchaserWalletAddress || wallet.address;
        const mintingToPlatform = !purchaserWalletAddress;
        console.log('🚀 Calling mint function on contract...');
        console.log('  - To:', mintToAddress, mintingToPlatform ? '(Platform Wallet)' : '(Purchaser Wallet)');
        console.log('  - Token ID:', tokenId);
        
        let receipt; // Declare receipt outside try block
        try {
            // Estimate gas first
            console.log('\n⛽ Estimating gas...');
            const gasEstimate = await contract.estimateGas.mint(mintToAddress, tokenId, tokenURI, metadataHash);
            console.log('⛽ Estimated gas:', gasEstimate.toString());
            
            // Send transaction with gas limit
            console.log('📤 Sending transaction...');
            const tx = await contract.mint(mintToAddress, tokenId, tokenURI, metadataHash, {
                gasLimit: gasEstimate.mul(120).div(100) // Add 20% buffer
            });
            console.log('✅ Transaction sent! Hash:', tx.hash);
            console.log('⏳ Waiting for confirmation...');
            
            receipt = await tx.wait();
            console.log('✅ Transaction confirmed!');
            console.log('  - Block:', receipt.blockNumber);
            console.log('  - Gas used:', receipt.gasUsed.toString());
            console.log('  - Tx Hash:', receipt.transactionHash);

        } catch (mintError) {
            console.error('\n❌ MINTING TRANSACTION FAILED!');
            console.error('Error type:', mintError.constructor.name);
            console.error('Error message:', mintError.message);
            console.error('Error code:', mintError.code);
            console.error('Full error:', JSON.stringify(mintError, null, 2));
            
            // Parse error message
            let errorMessage = 'Failed to mint NFT';
            if (mintError.message) {
                if (mintError.message.includes('insufficient funds')) {
                    errorMessage = 'Insufficient ETH for gas fees. Please fund the platform wallet.';
                } else if (mintError.message.includes('nonce')) {
                    errorMessage = 'Transaction nonce error. Please try again.';
                } else if (mintError.message.includes('revert')) {
                    errorMessage = 'Contract execution reverted. Check contract permissions.';
                } else {
                    errorMessage = mintError.message;
                }
            }
            
            return sendResponse(500, { 
                success: false,
                error: errorMessage,
                detail: mintError.message || String(mintError),
                walletAddress: wallet.address,
                contractAddress: CONTRACT_ADDRESS
            });
        }

        // Store purchase record
        console.log('\n💾 Storing purchase record...');
        const rec = {
            id: Date.now().toString(),
            orderId,
            purchaserEmail,
            purchaserWalletAddress: purchaserWalletAddress || null,
            mintedTo: mintToAddress,
            platformOwner: wallet.address,
            organizerAddress,
            eventId,
            tierName,
            tokenId: String(tokenId),
            tokenURI,
            metadataHash,
            txHash: receipt.transactionHash,
            amountEth: String(totalPriceEth),
            amountInr: inrAmount.toFixed(2),
            participants: actualParticipants,
            paymentMethod: 'mock_card',
            cardLast4: String(cardNumber).slice(-4),
            status: 'minted',
            createdAt: new Date().toISOString()
        };
        
        purchases.unshift(rec);
        writePurchases(purchases);
        console.log('✅ Purchase record saved');

        // Add ticket to event's tickets array for verification
        console.log('🎫 Adding ticket to event...');
        const updatedEvents = readEvents();
        const eventIndex = updatedEvents.findIndex(e => e.id === String(eventId));
        if (eventIndex !== -1) {
            if (!updatedEvents[eventIndex].tickets) {
                updatedEvents[eventIndex].tickets = [];
            }
            updatedEvents[eventIndex].tickets.push({
                tokenId: String(tokenId),
                tier: tierName,
                owner: platformOwnerAddress, // Platform owner holds the NFT
                purchaserEmail: purchaserEmail,
                participants: actualParticipants,
                purchaseDate: new Date().toISOString(),
                txHash: receipt.transactionHash
            });
            
            // Update ticket availability
            const tierIndex = updatedEvents[eventIndex].ticketTiers?.findIndex(t => t.name === tierName);
            if (tierIndex !== -1 && tierIndex !== undefined) {
                updatedEvents[eventIndex].ticketTiers[tierIndex].available -= 1;
                updatedEvents[eventIndex].attendees = (updatedEvents[eventIndex].attendees || 0) + actualParticipants;
                console.log('📊 Updated tier availability and attendees');
            }
            
            writeEvents(updatedEvents);
            console.log('✅ Event data updated');
        }

        console.log('\n' + '='.repeat(60));
        console.log('=== MOCK PAYMENT COMPLETED SUCCESSFULLY ===');
        console.log('='.repeat(60) + '\n');
        
        return sendResponse(200, { 
            success: true, 
            message: 'Payment successful! NFT minted to platform wallet.',
            orderId,
            tokenId,
            txHash: receipt.transactionHash,
            platformOwner: platformOwnerAddress,
            purchase: rec
        });
        
    } catch (err) {
        console.error('\n' + '='.repeat(60));
        console.error('💥 CRITICAL ERROR IN MOCK PAYMENT');
        console.error('='.repeat(60));
        console.error('Error type:', err.constructor?.name);
        console.error('Error message:', err.message);
        console.error('Error code:', err.code);
        console.error('Stack trace:', err.stack);
        console.error('='.repeat(60) + '\n');
        
        return sendResponse(500, { 
            success: false, 
            error: 'Payment processing failed', 
            detail: String(err.message || err),
            errorType: err.constructor?.name
        });
    }
});

// List purchases by email (or by JWT authenticated user)
app.get('/purchases', (req, res) => {
	try {
		const token = req.headers.authorization ? String(req.headers.authorization).replace('Bearer ', '') : null;
		let email = req.query.email;
		if (!email && token && process.env.JWT_SECRET) {
			try {
				const decoded = jwt.verify(token, process.env.JWT_SECRET);
				email = decoded.email;
			} catch (e) {
				// ignore
			}
		}
		if (!email) return res.status(400).json({ error: 'email query param or auth token required' });
		const purchases = readPurchases();
		const filtered = purchases.filter(p => p.purchaserEmail?.toLowerCase() === String(email).toLowerCase());
		return res.json({ ok: true, purchases: filtered });
	} catch (err) {
		console.error('get purchases error', err);
		return res.status(500).json({ error: 'failed to list purchases' });
	}
});

// Get all purchases (for dashboard view)
app.get('/all-purchases', (req, res) => {
	try {
		const purchases = readPurchases();
		// Enhance with event details
		const events = readEvents();
		const enhancedPurchases = purchases.map(purchase => {
			const event = events.find(e => e.id === purchase.eventId);
			return {
				...purchase,
				eventName: event?.name || 'Unknown Event',
				eventImage: event?.image || '',
				eventDate: event?.date || '',
			};
		});
		return res.json({ ok: true, purchases: enhancedPurchases });
	} catch (err) {
		console.error('get all purchases error', err);
		return res.status(500).json({ error: 'failed to list all purchases' });
	}
});

// Basic email/password auth (register/login) storing users in data/users.json
app.post('/auth/register', async (req, res) => {
	try {
		const { email, password } = req.body || {};
		if (!email || !password) return res.status(400).json({ error: 'email and password required' });
		const users = readUsers();
		if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) return res.status(400).json({ error: 'user exists' });
		const hash = await bcrypt.hash(password, 10);
		const user = { id: Date.now().toString(), email: email.toLowerCase(), password: hash, createdAt: new Date().toISOString() };
		users.unshift(user);
		writeUsers(users);
		let token = null;
		if (process.env.JWT_SECRET) token = jwt.sign({ email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
		return res.json({ ok: true, user: { id: user.id, email: user.email }, token });
	} catch (err) {
		console.error('register error', err);
		return res.status(500).json({ error: 'register failed' });
	}
});

app.post('/auth/login', async (req, res) => {
	try {
		const { email, password } = req.body || {};
		if (!email || !password) return res.status(400).json({ error: 'email and password required' });
		const users = readUsers();
		const user = users.find(u => u.email.toLowerCase() === String(email).toLowerCase());
		if (!user) return res.status(401).json({ error: 'invalid credentials' });
		const ok = await bcrypt.compare(password, user.password);
		if (!ok) return res.status(401).json({ error: 'invalid credentials' });
		let token = null;
		if (process.env.JWT_SECRET) token = jwt.sign({ email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
		return res.json({ ok: true, user: { id: user.id, email: user.email }, token });
	} catch (err) {
		console.error('login error', err);
		return res.status(500).json({ error: 'login failed' });
	}
});

// Verify ticket by Token ID - for organizers/staff at event entry
app.post('/verify-ticket', (req, res) => {
	try {
		const { tokenId, qrData } = req.body;
		
		// Support both tokenId and qrData for backwards compatibility
		let searchTokenId = tokenId;
		
		// If QR data provided, parse it
		if (qrData && !tokenId) {
			try {
				const ticketData = JSON.parse(qrData);
				searchTokenId = ticketData.tokenId;
			} catch (e) {
				return res.status(400).json({ error: 'Invalid QR code format', valid: false });
			}
		}
		
		if (!searchTokenId) {
			return res.status(400).json({ error: 'Token ID required', valid: false });
		}

		// Search for the ticket across all events
		const events = readEvents();
		let foundTicket = null;
		let foundEvent = null;

		for (const event of events) {
			const ticket = event.tickets?.find(t => String(t.tokenId) === String(searchTokenId));
			if (ticket) {
				foundTicket = ticket;
				foundEvent = event;
				break;
			}
		}

		if (!foundTicket) {
			return res.status(404).json({ 
				success: false,
				valid: false,
				error: 'Ticket not found - Invalid Token ID' 
			});
		}

		// Return ticket information for organizer
		return res.json({
			success: true,
			valid: true,
			ticket: {
				tokenId: foundTicket.tokenId,
				eventName: foundEvent.name,
				tierName: foundTicket.tier,
				participants: foundTicket.participants || 1,
				purchaser: foundTicket.owner,
				purchaseDate: foundTicket.purchaseDate
			},
			message: `Valid ticket for ${foundTicket.participants || 1} participant${(foundTicket.participants || 1) > 1 ? 's' : ''}`
		});
	} catch (err) {
		console.error('ticket verification error:', err);
		return res.status(500).json({ error: 'Failed to verify ticket', valid: false });
	}
});


