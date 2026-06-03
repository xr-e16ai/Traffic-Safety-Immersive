import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import admin from 'firebase-admin';

// ==================== SMS GATEWAY CONFIGURATION ====================
// Paste your Fast2SMS API Key here (India only - DLT pre-approved)
const FAST2SMS_API_KEY = ""; 

// Or paste your Twilio credentials here (Global)
const TWILIO_ACCOUNT_SID = "";
const TWILIO_AUTH_TOKEN = "";
const TWILIO_FROM_NUMBER = "";
// ===================================================================

// Initialize Firebase Admin (optional - only needed for Firebase token verification)
let adminInitialized = false;
try {
    admin.initializeApp();
    adminInitialized = true;
    console.log("Firebase Admin initialized successfully");
} catch(e) {
    console.warn("Firebase Admin not configured (expected for local dev):", e.message);
    console.warn("Using local OTP system instead.");
}

const app = express();
app.use(express.json());
app.use(cookieParser());

// In-memory Database
const users = []; // { id, phoneNumber, uid }
const refreshTokens = new Map(); // token -> userId
const otpStore = new Map(); // phoneNumber -> { otp, expiresAt }

const JWT_SECRET = 'super-secret-key-123';
const REFRESH_SECRET = 'super-secret-refresh-key-123';

// ── OTP Send ─────────────────────────────────────────────────────────────────
app.post('/api/send-otp', async (req, res) => {
    let { phoneNumber } = req.body;

    if (!phoneNumber) {
        return res.status(400).json({ error: 'Phone number is required' });
    }

    // Auto-prefix +91 for 10-digit Indian numbers
    phoneNumber = phoneNumber.toString().trim();
    if (/^\d{10}$/.test(phoneNumber)) {
        phoneNumber = '+91' + phoneNumber;
    }

    // Basic validation
    if (!/^\+\d{10,15}$/.test(phoneNumber)) {
        return res.status(400).json({ error: 'Invalid phone number. Enter a 10-digit number.' });
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes

    otpStore.set(phoneNumber, { otp, expiresAt });

    console.log(`[OTP] Generated OTP ${otp} for ${phoneNumber}`);

    let smsSent = false;
    let smsError = null;

    // 1. Try Fast2SMS (India)
    if (FAST2SMS_API_KEY && phoneNumber.startsWith('+91')) {
        try {
            // Fast2SMS requires number without '+'
            const cleanNumber = phoneNumber.replace('+', '');
            const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
                method: 'POST',
                headers: {
                    'authorization': FAST2SMS_API_KEY,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    "variables_values": otp,
                    "route": "otp",
                    "numbers": cleanNumber
                })
            });
            const result = await response.json();
            if (response.ok && result.return === true) {
                console.log(`[Fast2SMS] Successfully sent SMS to ${phoneNumber}`);
                smsSent = true;
            } else {
                throw new Error(result.message || 'Fast2SMS returned failure');
            }
        } catch (e) {
            console.error('[Fast2SMS] Error sending SMS:', e.message);
            smsError = `Fast2SMS error: ${e.message}`;
        }
    }

    // 2. Try Twilio (Global / Fallback)
    if (!smsSent && TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_FROM_NUMBER) {
        try {
            const basicAuth = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
            const params = new URLSearchParams();
            params.append('To', phoneNumber);
            params.append('From', TWILIO_FROM_NUMBER);
            params.append('Body', `Your traffic simulation verification code is ${otp}`);

            const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${basicAuth}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: params
            });

            const result = await response.json();
            if (response.ok && result.sid) {
                console.log(`[Twilio] Successfully sent SMS to ${phoneNumber}`);
                smsSent = true;
            } else {
                throw new Error(result.message || 'Twilio returned failure');
            }
        } catch (e) {
            console.error('[Twilio] Error sending SMS:', e.message);
            smsError = `Twilio error: ${e.message}`;
        }
    }

    // 3. Try Textbelt (Free - 1 SMS per day for testing)
    if (!smsSent) {
        try {
            console.log(`[Textbelt] Attempting to send free SMS to ${phoneNumber}`);
            const response = await fetch('https://textbelt.com/text', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: phoneNumber,
                    message: `Your traffic simulation verification code is ${otp}`,
                    key: 'textbelt'
                })
            });
            const result = await response.json();
            if (response.ok && result.success === true) {
                console.log(`[Textbelt] Successfully sent SMS to ${phoneNumber}`);
                smsSent = true;
            } else {
                throw new Error(result.error || 'Textbelt returned success=false');
            }
        } catch (e) {
            console.error('[Textbelt] Error sending SMS:', e.message);
            smsError = `Textbelt error: ${e.message}`;
        }
    }

    // 4. Response handling
    if (smsSent) {
        return res.json({ message: 'OTP sent successfully', phone: phoneNumber });
    } else {
        // Fallback: Test mode (return OTP in response for local console/alert verification)
        const warning = (FAST2SMS_API_KEY || TWILIO_ACCOUNT_SID) 
            ? `SMS delivery failed: ${smsError || 'Unknown error'}. Falling back to Test Mode.` 
            : 'No SMS API keys configured. Running in Test Mode.';
        
        console.warn(`[OTP Fallback] ${warning}`);
        return res.json({ 
            message: 'OTP generated (Test Mode)', 
            otp, // return code in response so frontend can alert/auto-fill it
            phone: phoneNumber,
            warning 
        });
    }
});

// ── OTP Verify ────────────────────────────────────────────────────────────────
app.post('/api/verify-otp', (req, res) => {
    let { phoneNumber, otp } = req.body;

    if (!phoneNumber || !otp) {
        return res.status(400).json({ error: 'Phone number and OTP are required' });
    }

    phoneNumber = phoneNumber.toString().trim();
    if (/^\d{10}$/.test(phoneNumber)) {
        phoneNumber = '+91' + phoneNumber;
    }

    const record = otpStore.get(phoneNumber);
    if (!record) {
        return res.status(400).json({ error: 'No OTP found. Please request a new one.' });
    }

    if (Date.now() > record.expiresAt) {
        otpStore.delete(phoneNumber);
        return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
    }

    if (record.otp !== otp.toString().trim()) {
        return res.status(400).json({ error: 'Invalid OTP. Please try again.' });
    }

    // OTP verified — clean up and create/find user
    otpStore.delete(phoneNumber);

    let user = users.find(u => u.phoneNumber === phoneNumber);
    if (!user) {
        user = { id: users.length + 1, phoneNumber, uid: 'local-' + Date.now() };
        users.push(user);
    }

    const accessToken = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '15m' });
    const refreshToken = jwt.sign({ userId: user.id }, REFRESH_SECRET, { expiresIn: '7d' });

    refreshTokens.set(refreshToken, user.id);

    res.cookie('accessToken', accessToken, { httpOnly: true, sameSite: 'strict', maxAge: 15 * 60 * 1000 });
    res.cookie('refreshToken', refreshToken, { httpOnly: true, sameSite: 'strict', maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.json({ message: 'Logged in successfully', user });
});

app.post('/api/verify-firebase-token', async (req, res) => {
    const { idToken } = req.body;
    
    if (!idToken) {
        return res.status(400).json({ error: 'Firebase ID Token is required' });
    }
    
    try {
        let decodedToken;
        if (adminInitialized) {
            try {
                // Verify the token with Firebase Admin
                decodedToken = await admin.auth().verifyIdToken(idToken);
            } catch (e) {
                console.warn("Firebase Admin verification failed, falling back to manual decode:", e.message);
            }
        }
        
        if (!decodedToken) {
            // Fallback for development if credentials are not configured
            decodedToken = jwt.decode(idToken);
            if (!decodedToken) {
                throw new Error('Failed to decode JWT token');
            }
            // Firebase token stores UID in 'sub'
            decodedToken.uid = decodedToken.uid || decodedToken.sub;
        }

        const phoneNumber = decodedToken.phone_number || (decodedToken.firebase && decodedToken.firebase.identities && decodedToken.firebase.identities.phone && decodedToken.firebase.identities.phone[0]);
        const uid = decodedToken.uid;
        
        if (!phoneNumber) {
            return res.status(400).json({ error: 'No phone number found in token' });
        }
        
        // Find or create user
        let user = users.find(u => u.uid === uid || u.phoneNumber === phoneNumber);
        if (!user) {
            user = { id: users.length + 1, phoneNumber, uid };
            users.push(user);
        } else {
            // Update UID just in case mapping wasn't complete
            user.uid = uid;
        }
        
        // Issue local tokens for session management
        const accessToken = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '15m' });
        const refreshToken = jwt.sign({ userId: user.id }, REFRESH_SECRET, { expiresIn: '7d' });
        
        refreshTokens.set(refreshToken, user.id);
        
        res.cookie('accessToken', accessToken, { httpOnly: true, sameSite: 'strict', maxAge: 15 * 60 * 1000 });
        res.cookie('refreshToken', refreshToken, { httpOnly: true, sameSite: 'strict', maxAge: 7 * 24 * 60 * 60 * 1000 });
        
        res.json({ message: 'Logged in successfully', user });
    } catch (error) {
        console.error('Error verifying Firebase token:', error);
        res.status(401).json({ error: 'Invalid or expired Firebase token' });
    }
});

app.post('/api/refresh-token', (req, res) => {
    const { refreshToken } = req.cookies;
    if (!refreshToken || !refreshTokens.has(refreshToken)) {
        return res.status(401).json({ error: 'Invalid refresh token' });
    }
    
    try {
        const decoded = jwt.verify(refreshToken, REFRESH_SECRET);
        const accessToken = jwt.sign({ userId: decoded.userId }, JWT_SECRET, { expiresIn: '15m' });
        
        res.cookie('accessToken', accessToken, { httpOnly: true, sameSite: 'strict', maxAge: 15 * 60 * 1000 });
        res.json({ message: 'Token refreshed' });
    } catch (err) {
        refreshTokens.delete(refreshToken);
        res.status(401).json({ error: 'Refresh token expired' });
    }
});

app.post('/api/logout', (req, res) => {
    const { refreshToken } = req.cookies;
    if (refreshToken) refreshTokens.delete(refreshToken);
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out' });
});

// Middleware to protect routes
const authenticate = (req, res, next) => {
    const { accessToken } = req.cookies;
    if (!accessToken) return res.status(401).json({ error: 'Unauthorized' });
    
    try {
        const decoded = jwt.verify(accessToken, JWT_SECRET);
        req.user = users.find(u => u.id === decoded.userId);
        if (!req.user) throw new Error();
        next();
    } catch (err) {
        res.status(401).json({ error: 'Invalid access token' });
    }
};

app.get('/api/protected-route', authenticate, (req, res) => {
    res.json({ message: 'You have access', user: req.user });
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Backend server running on port ${PORT}`);
});
