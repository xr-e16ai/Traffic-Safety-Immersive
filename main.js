import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Simulation } from './src/simulation.js';
import { GEMINI_API_KEY } from './api_key.js';
import { auth } from './src/firebase-config.js';
import { RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';

const TRANSLATIONS = {
    en: {
        setupTitle: "Traffic Simulation Setup",
        weatherLabel: "Weather",
        visibilityLabel: "Visibility",
        trafficLabel: "Traffic Density",
        startBtn: "Start Simulation",
        sunny: "☀️ Sunny",
        rain: "🌧️ Rain",
        snow: "❄️ Snow",
        foggy: "🌫️ Foggy",
        high: "High",
        low: "Low",
        normal: "Normal",
        liveEnv: "Live Environment",
        tutorTitle: "Road Safety AI Tutor",
        chatIntro: "Hello! I am your Road Safety Expert. Ask me anything about crossing rules or traffic signs.",
        inputPlaceholder: "Ask about road safety...",
        sendBtn: "Ask",
        restartBtn: "Restart",
        statusReady: "Ready",
        statusThinking: "AI Thinking...",
        statusError: "AI Error",
        pressToCross: "Click to Cross",
        walk: "WALK!",
        dontWalk: "DON'T WALK!",
        langCode: "en-US",
        successExcellent: "🎉 EXCELLENT! 🎉",
        successPerfect: "✅ Perfect Safe Crossing!",
        successWarning: "⚠️ Warning: Crossed on Red Light",
        safetyScore: "Safety Score: ",
        timeLabel: "⏱️ Time: ",
        aiInstruction: "You are a Road Safety Expert. Only answer questions about traffic and safety. Keep answers concise (max 2 sentences). Answer in English.",
        promptSuccessPerfect: "The user successfully and safely crossed the road! Celebrate their perfect performance with high praise and enthusiasm in 1-2 concise sentences. Make them feel like a road safety champion!",
        promptSuccessRed: "The user reached the other side but they crossed while the signal was Red! Give a firm but encouraging 1-sentence warning about the danger of crossing on Red, then congratulate them on completing the challenge.",
        promptCrash: "The user was hit by a car. Reason: {reason}. Give 1 sentence of urgent safety advice starting with 'Oh no!' referring to: {advice}",
        promptMistake: "The user just stepped onto the road while the light is still RED. Give a quick, urgent 1-sentence warning to be careful."
    },
    ta: {
        setupTitle: "போக்குவரத்து சிமுலேஷன் அமைப்பு",
        weatherLabel: "வானிலை",
        visibilityLabel: "தெரிவுநிலை",
        trafficLabel: "போக்குவரத்து அடர்த்தி",
        startBtn: "சிமுலேஷனைத் தொடங்கு",
        sunny: "☀️ வெயில்",
        rain: "🌧️ மழை",
        snow: "❄️ பனி",
        foggy: "🌫️ மூடுபனி",
        high: "அதிகம்",
        low: "குறைவு",
        normal: "இயல்பான",
        liveEnv: "நேரடி சூழல்",
        tutorTitle: "சாலை பாதுகாப்பு AI ஆசிரியர்",
        chatIntro: "வணக்கம்! நான் உங்கள் சாலை பாதுகாப்பு நிபுணர். கடக்கும் விதிகள் அல்லது போக்குவரத்து அறிகுறிகள் பற்றி எது வேண்டுமானாலும் என்னிடம் கேளுங்கள்.",
        inputPlaceholder: "சாலை பாதுகாப்பு பற்றி கேளுங்கள்...",
        sendBtn: "கேள்",
        restartBtn: "மீண்டும் தொடங்கு",
        statusReady: "தயார்",
        statusThinking: "AI யோசிக்கிறது...",
        statusError: "AI பிழை",
        pressToCross: "கடக்க கிளிக் செய்க",
        walk: "நடங்கள்!",
        dontWalk: "நடக்க வேண்டாம்!",
        langCode: "ta-IN",
        successExcellent: "🎉 மிக நன்று! 🎉",
        successPerfect: "✅ சரியான பாதுகாப்பான கடப்பு!",
        successWarning: "⚠️ எச்சரிக்கை: சிவப்பு விளக்கில் கடந்தீர்கள்",
        safetyScore: "பாதுகாப்பு மதிப்பெண்: ",
        timeLabel: "⏱️ நேரம்: ",
        aiInstruction: "நீங்கள் ஒரு சாலை பாதுகாப்பு நிபுணர். போக்குவரத்து மற்றும் பாதுகாப்பு பற்றிய கேள்விகளுக்கு மட்டுமே பதிலளிக்கவும். பதில்களை சுருக்கமாக (அதிகபட்சம் 2 வாக்கியங்கள்) வைக்கவும். தமிழில் பதிலளிக்கவும்.",
        promptSuccessPerfect: "பயனர் வெற்றிகரமாக மற்றும் பாதுகாப்பாக சாலையைக் கடந்தார்! அவர்களின் சரியான செயல்திறனை 1-2 சுருக்கமான வாக்கியங்களில் மிகுந்த உற்சாகத்துடன் பாராட்டுங்கள். அவர்களை சாலை பாதுகாப்பு சாம்பியனாக உணரச் செய்யுங்கள்!",
        promptSuccessRed: "பயனர் மறுபுறம் சென்றார், ஆனால் சிக்னல் சிவப்பாக இருந்தபோது கடந்தார்! சிவப்பு நிறத்தில் கடப்பதன் ஆபத்தைப் பற்றி 1 வாக்கியத்தில் உறுதியான ஆனால் ஊக்கமளிக்கும் எச்சரிக்கையை கொடுங்கள், பின்னர் சவாலை முடித்ததற்காக அவர்களை வாழ்த்துங்கள்.",
        promptCrash: "பயனர் மீது கார் மோதியது. காரணம்: {reason}. {advice} என்பதைக் குறிப்பிட்டு 'ஓ இல்லை!' என்று தொடங்கும் 1 அவசர பாதுகாப்பு ஆலோசனையை வழங்கவும்.",
        promptMistake: "சிக்னல் இன்னும் சிவப்பாக இருக்கும்போதே பயனர் சாலையில் காலடி வைத்தார். கவனமாக இருக்க விரைவான, அவசரமான 1 வாக்கிய எச்சரிக்கையை வழங்கவும்."
    },
    te: {
        setupTitle: "ట్రాఫిక్ సిమ్యులేషన్ సెటప్",
        weatherLabel: "వాతావరణం",
        visibilityLabel: "దృశ్యమానత",
        trafficLabel: "ట్రాఫిక్ సాంద్రత",
        startBtn: "సిమ్యులేషన్ ప్రారంభించండి",
        sunny: "☀️ ఎండ",
        rain: "🌧️ వర్షం",
        snow: "❄️ మంచు",
        foggy: "🌫️ పొగమంచు",
        high: "ఎక్కువ",
        low: "తక్కువ",
        normal: "సాధారణం",
        liveEnv: "ప్రత్యక్ష వాతావరణం",
        tutorTitle: "రోడ్ సేఫ్టీ AI ట్యూటర్",
        chatIntro: "నమస్కారం! నేను మీ రోడ్ సేఫ్టీ నిపుణుడిని. రోడ్ దాటడం లేదా ట్రాఫిక్ నిబంధనల గురించి ఏదైనా అడగండి.",
        inputPlaceholder: "రోడ్ సేఫ్టీ గురించి అడగండి...",
        sendBtn: "అడగండి",
        restartBtn: "మళ్ళీ ప్రారంభించండి",
        statusReady: "సిద్ధం",
        statusThinking: "AI ఆలోచిస్తోంది...",
        statusError: "AI లోపం",
        pressToCross: "దాటడానికి క్లిక్ చేయండి",
        walk: "నడవండి!",
        dontWalk: "నడవద్దు!",
        langCode: "te-IN",
        successExcellent: "🎉 అద్భుతం! 🎉",
        successPerfect: "✅ సంపూర్ణ సురక్షితమైన దాటివేత!",
        successWarning: "⚠️ హెచ్చరిక: ఎరుపు రంగు సిగ్నల్ వద్ద దాటారు",
        safetyScore: "భద్రతా స్కోరు: ",
        timeLabel: "⏱️ సమయం: ",
        aiInstruction: "మీరు రోడ్ సేఫ్టీ నిపుణులు. ట్రాఫిక్ మరియు భద్రత గురించి మాత్రమే ప్రశ్నలకు సమాధానం ఇవ్వండి. సమాధానాలను సంక్షిప్తంగా ఉంచండి (గరిష్టంగా 2 వాక్యాలు). తెలుగులో సమాధానం ఇవ్వండి.",
        promptSuccessPerfect: "వినియోగదారు విజయవంతంగా మరియు సురక్షితంగా రోడ్డు దాటారు! వారి పరిపూర్ణ పనితీరును 1-2 సంక్షిప్త వాక్యాలలో అధిక ప్రశంసలు మరియు ఉత్సాహంతో జరుపుకోండి. వారిని రోడ్ సేఫ్టీ ఛాంపియన్‌గా భావించేలా చేయండి!",
        promptSuccessRed: "వినియోగదారు అవతలి వైపుకు చేరుకున్నారు కానీ సిగ్నల్ ఎరుపు రంగులో ఉన్నప్పుడు దాటారు! ఎరుపు రంగులో దాడటం వల్ల కలిగే ప్రమాదాల గురించి 1 వాక్యంలో ఖచ్చితమైన కానీ ప్రోత్సాహకరమైన హెచ్చరికను అందించండి, ఆపై ఛాలెంజ్‌ని పూర్తి చేసినందుకు వారిని అభినందించండి.",
        promptCrash: "వినియోగదారుని కారు ఢీకొట్టింది. కారణం: {reason}. {advice}ని ప్రస్తావిస్తూ 'ఓ నో!'తో ప్రారంభమయ్యే 1 అత్యవసర భద్రతా సలహాను ఇవ్వండి.",
        promptMistake: "లైట్ ఇంకా ఎరుపు రంగులో ఉండగానే వినియోగదారు రోడ్డుపై అడుగు వేశారు. జాగ్రత్తగా ఉండమని శీఘ్ర, అత్యవసరమైన 1 వాక్య హెచ్చరికను ఇవ్వండి."
    }
};

class App {
    constructor() {
        console.log("App Started - Constructor Running");
        this.currentLang = 'en';
        window.simApp = this;
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        // Better initial third-person perspective
        this.camera.position.set(-18, 6, 8);
        this.camera.lookAt(-13, 1.3, 4);

        this.scene = new THREE.Scene();
        this.canvas = document.createElement('canvas');
        document.getElementById('app').appendChild(this.canvas);

        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
        this.renderer.setSize(document.getElementById('simulation-view').clientWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;

        // Initialize OrbitControls (ALWAYS ENABLED for manual control)
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.target.set(-13, 1.3, 4); 
        this.controls.enablePan = true;
        this.controls.enableZoom = true;
        this.controls.enableDamping = true;
        this.controls.enabled = true;
        this.controls.update();

        // UI References
        this.uiHandler = {
            updateMessage: (msg, color) => {
                const el = document.getElementById('status-message');
                if (msg) {
                    el.innerText = msg;
                    el.style.color = color === 'orange' ? '#ffa500' : (color === 'lime' ? '#00ff00' : 'white');
                    el.style.display = 'block';
                } else {
                    el.style.display = 'none';
                }
            },
            showFailScreen: () => {
                const el = document.getElementById('status-message');
                el.innerText = "IMPACT AVOIDED - RESETTING...";
                el.style.color = "red";
                el.style.display = "block";

                setTimeout(() => {
                    if (this.sim) this.sim.reset();
                    this.camera.position.set(0, 5, 10);
                    this.camera.lookAt(0, 0, 0);
                }, 4000);
            },
            hideOverlay: () => { },
            showOverlay: (type) => { }
        };

        // Pass controls to Simulation
        this.sim = new Simulation(this.scene, this.camera, this.uiHandler, this.controls, (event, data) => {
            const lang = TRANSLATIONS[this.currentLang];
            if (event === 'success') {
                const prompt = data.crossedOnRed ? lang.promptSuccessRed : lang.promptSuccessPerfect;
                this.provideFeedback(prompt);
            } else if (event === 'crash') {
                const prompt = lang.promptCrash.replace('{reason}', data.reason).replace('{advice}', data.advice);
                this.provideFeedback(prompt);
            } else if (event === 'mistake') {
                this.provideFeedback(lang.promptMistake);
            }
        });

        this.setupUI();
        this.initAI();
        this.audioEnabled = false; // Track if audio is enabled

        this.clock = new THREE.Clock();
        window.addEventListener('resize', () => this.onResize());

        // Initial resize
        this.onResize();
        window.addEventListener('resize', () => this.onResize());

        this.animate();
    }

    setupUI() {
        const overlay = document.getElementById('setup-overlay');
        const mainContainer = document.getElementById('main-container');
        const startBtn = document.getElementById('start-sim-btn');

        const setupState = { weather: 'Sunny', traffic: 'Normal', visibility: 'High' };

        document.querySelectorAll('.opt-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const group = e.target.parentElement;
                group.querySelectorAll('.opt-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');

                const type = group.id.split('-')[1];
                setupState[type] = e.target.dataset.val;
            });
        });

        startBtn.addEventListener('click', () => {
            this.sim.setWeather(setupState.weather);
            this.sim.setTrafficDensity(setupState.traffic);
            this.sim.setVisibility(setupState.visibility);

            overlay.style.opacity = 0;
            setTimeout(() => overlay.style.display = 'none', 500);

            mainContainer.style.opacity = 1;
            this.onResize();

            // Set initial live controls
            document.getElementById('live-weather').value = setupState.weather;
            document.getElementById('live-traffic').value = setupState.traffic;
            document.getElementById('live-visibility').value = setupState.visibility;
            document.getElementById('live-lang').value = this.currentLang;
        });

        // Language Selection (Sync both)
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const lang = e.target.dataset.lang;
                this.updateLanguage(lang);
                
                // UI feedback
                document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
            });
        });

        document.getElementById('live-lang').addEventListener('change', (e) => {
            this.updateLanguage(e.target.value);
            // Sync initial setup buttons just in case
            document.querySelectorAll('.lang-btn').forEach(b => {
                b.classList.toggle('active', b.dataset.lang === e.target.value);
            });
        });

        // Live Controls
        document.getElementById('live-weather').addEventListener('change', (e) => this.sim.setWeather(e.target.value));
        document.getElementById('live-traffic').addEventListener('change', (e) => {
            this.sim.setTrafficDensity(e.target.value);
            this.sim.respawnTraffic(); // Force respawn for immediate effect
        });
        document.getElementById('live-visibility').addEventListener('change', (e) => this.sim.setVisibility(e.target.value));

        // Restart Logic
        const restartBtn = document.getElementById('restart-btn');
        restartBtn.addEventListener('click', () => {
            this.sim.reset();
            // Initial POV: Student View (Behind Student)
            // this.camera.position.set(-13, 3, 4); // Handled by Sim update now
            // this.camera.lookAt(0, 0, 4);

            // Hide modal if present
            const modal = document.querySelector('.crash-modal');
            if (modal) modal.remove();
        });

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.renderer.domElement.addEventListener('click', (e) => {
            const rect = this.renderer.domElement.getBoundingClientRect();
            this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

            this.raycaster.setFromCamera(this.mouse, this.camera);
            const intersects = this.raycaster.intersectObjects(this.sim.clickableObjects);
            this.sim.handleClick(intersects);
        });
    }

    updateMessage(text, color) {
        const el = document.getElementById('status-message');
        el.innerText = text;
        el.style.color = color || 'white';
        // Add text shadow if transparent
        if (color === 'transparent') el.innerText = '';
    }

    showCrashModal(reason, advice) {
        // Create modal element
        const modal = document.createElement('div');
        modal.className = 'crash-modal';
        modal.innerHTML = `
            <h2>⚠️ CRASH DETECTED ⚠️</h2>
            <p>${reason}</p>
            <div class="feedback-box">
                <strong>Safety Tip:</strong>
                <p>${advice || "Always look both ways before crossing."}</p>
            </div>
            <p style="font-size: 0.9em; margin-top: 15px;">Click "Restart" in the top right to try again.</p>
        `;
        document.getElementById('ui-layer').appendChild(modal);
        // Note: No auto-reset button in modal. User must use the main Restart button.
    }

    hideOverlay() {
        // Helper for simulation reset if needed
    }

    initAI() {
        const input = document.getElementById('ai-input');
        const sendBtn = document.getElementById('send-btn');
        const micBtn = document.getElementById('mic-btn');
        const history = document.getElementById('chat-history');
        const status = document.getElementById('ai-status');

        const addMsg = (text, type) => {
            const div = document.createElement('div');
            div.className = `chat-msg ${type}`;
            div.innerText = text;
            history.appendChild(div);
            history.scrollTop = history.scrollHeight;
        };

        const speak = (text) => {
            if (!this.audioEnabled) {
                this.audioEnabled = true;
                console.log("Audio feedback enabled");
            }

            const getBestVoice = (langCode) => {
                const voices = window.speechSynthesis.getVoices();
                // 1. Exact match (e.g., ta-IN)
                let voice = voices.find(v => v.lang === langCode);
                if (voice) return voice;

                // 2. Language start match (e.g., ta-)
                const langPrefix = langCode.split('-')[0];
                voice = voices.find(v => v.lang.startsWith(langPrefix));
                if (voice) return voice;

                // 3. Fallback to any voice that might work if it's explicitly labeled with the language name
                const langNameMap = {
                    'ta': ['tamil', 'தமிழ்'],
                    'te': ['telugu', 'తెలుగు'],
                    'en': ['english']
                };
                const searchTerms = langNameMap[langPrefix] || [];
                voice = voices.find(v => searchTerms.some(term => v.name.toLowerCase().includes(term)));
                
                return voice || null;
            };

            // Cancel any ongoing speech
            window.speechSynthesis.cancel();

            // Create and speak utterance
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 1.0;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;

            // Visual indicator
            status.innerText = TRANSLATIONS[this.currentLang].statusReady;
            utterance.onend = () => {
                status.innerText = TRANSLATIONS[this.currentLang].statusReady;
            };

            // Set specific voice language and voice object
            const langCode = TRANSLATIONS[this.currentLang].langCode;
            utterance.lang = langCode;
            
            const bestVoice = getBestVoice(langCode);
            if (bestVoice) {
                console.log(`Setting voice: ${bestVoice.name} (${bestVoice.lang})`);
                utterance.voice = bestVoice;
            } else {
                console.warn(`No specific voice found for ${langCode}, using default.`);
                // Add a small hint to the status if not English
                if (this.currentLang !== 'en') {
                    status.innerText = TRANSLATIONS[this.currentLang].statusReady + " (No Voice)";
                }
            }

            window.speechSynthesis.speak(utterance);
        };

        // Ensure voices are loaded (some browsers need this)
        window.speechSynthesis.getVoices();
        window.speechSynthesis.onvoiceschanged = () => {
            const voices = window.speechSynthesis.getVoices();
            console.log("Voices loaded:", voices.length);
            // Log if we find Tamil or Telugu voices
            const taVoice = voices.find(v => v.lang.startsWith('ta'));
            const teVoice = voices.find(v => v.lang.startsWith('te'));
            if (taVoice) console.log("Found Tamil voice:", taVoice.name);
            else console.warn("No Tamil voice found in browser!");
            if (teVoice) console.log("Found Telugu voice:", teVoice.name);
            else console.warn("No Telugu voice found in browser!");
        };

        const askAI = async (text, isSystem = false) => {
            if (!isSystem) addMsg(text, 'user');
            input.value = '';
            status.innerText = TRANSLATIONS[this.currentLang].statusThinking;

            try {
                const response = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{
                            parts: [{
                                text: TRANSLATIONS[this.currentLang].aiInstruction + "\n\nUser Question: " + text
                            }]
                        }]
                    })
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    console.error("Gemini API Error:", errorData);
                    throw new Error(`API Error: ${errorData.error?.message || response.statusText}`);
                }

                const data = await response.json();

                if (data.error) {
                    console.error("Gemini API Error:", data.error);
                    throw new Error(data.error.message);
                }

                const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || "I'm not sure how to answer that.";

                addMsg(aiText, 'ai');
                speak(aiText);
                status.innerText = TRANSLATIONS[this.currentLang].statusReady;

            } catch (err) {
                console.error("AI Request Failed:", err);
                status.innerText = TRANSLATIONS[this.currentLang].statusError;

                // Show actual error to user instead of placeholder
                const errorMsg = `Connection error: ${err.message}. Please check your API key and internet connection.`;
                addMsg(errorMsg, 'ai');
            }
        };

        // Expose for system events
        this.provideFeedback = (prompt) => askAI(prompt, true);

        sendBtn.addEventListener('click', () => {
            if (input.value.trim()) askAI(input.value.trim());
        });

        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && input.value.trim()) askAI(input.value.trim());
        });

        if ('webkitSpeechRecognition' in window) {
            const recognition = new webkitSpeechRecognition();
            recognition.continuous = false;
            recognition.lang = 'en-US';

            micBtn.addEventListener('click', () => {
                recognition.start();
                micBtn.classList.add('listening');
                status.innerText = "Listening...";
            });

            recognition.onresult = (event) => {
                const text = event.results[0][0].transcript;
                input.value = text;
                micBtn.classList.remove('listening');
                askAI(text);
            };

            recognition.onerror = () => {
                micBtn.classList.remove('listening');
                status.innerText = "Voice Error";
            };

            recognition.onend = () => {
                micBtn.classList.remove('listening');
                if (status.innerText === "Listening...") status.innerText = "Ready";
            };
        } else {
            micBtn.style.display = 'none';
        }
    }

    updateLanguage(lang) {
        this.currentLang = lang;
        const t = TRANSLATIONS[lang];

        // Update Overlay
        document.getElementById('setup-title').innerText = t.setupTitle;
        document.getElementById('start-sim-btn').innerText = t.startBtn;
        
        // Option Labels
        const labels = document.querySelectorAll('.option-group label');
        labels[0].innerText = t.weatherLabel;
        labels[1].innerText = t.visibilityLabel;
        labels[2].innerText = t.trafficLabel;

        // Weather Buttons
        const wBtns = document.querySelectorAll('#opt-weather .opt-btn');
        wBtns[0].innerText = t.sunny;
        wBtns[1].innerText = t.rain;
        wBtns[2].innerText = t.snow;
        wBtns[3].innerText = t.foggy;

        // Visibility Buttons
        const vBtns = document.querySelectorAll('#opt-visibility .opt-btn');
        vBtns[0].innerText = t.high;
        vBtns[1].innerText = t.low;

        // Traffic Buttons
        const tBtns = document.querySelectorAll('#opt-traffic .opt-btn');
        tBtns[0].innerText = t.low;
        tBtns[1].innerText = t.normal;
        tBtns[2].innerText = t.high;

        // Panel
        document.getElementById('tutor-title').innerText = t.tutorTitle;
        document.querySelector('.controls-section h3').innerText = t.liveEnv;
        document.getElementById('restart-btn').innerText = t.restartBtn;
        document.getElementById('send-btn').innerText = t.sendBtn;
        document.getElementById('ai-input').placeholder = t.inputPlaceholder;
        document.getElementById('ai-status').innerText = t.statusReady;

        // Dropdowns
        const liveWeather = document.getElementById('live-weather');
        liveWeather.options[0].innerText = t.sunny;
        liveWeather.options[1].innerText = t.rain;
        liveWeather.options[2].innerText = t.snow;
        liveWeather.options[3].innerText = t.foggy;

        const liveTraffic = document.getElementById('live-traffic');
        liveTraffic.options[0].innerText = t.trafficLabel + ": " + t.low;
        liveTraffic.options[1].innerText = t.trafficLabel + ": " + t.normal;
        liveTraffic.options[2].innerText = t.trafficLabel + ": " + t.high;

        const liveVisibility = document.getElementById('live-visibility');
        liveVisibility.options[0].innerText = t.visibilityLabel + ": " + t.high;
        liveVisibility.options[1].innerText = t.visibilityLabel + ": " + t.low;

        // Chat History (Reset intro msg if empty or just containing it)
        const chatHistory = document.getElementById('chat-history');
        if (chatHistory.children.length <= 1) {
            chatHistory.innerHTML = `<div class="chat-msg ai">${t.chatIntro}</div>`;
        }

        // Pass to simulation
        if (this.sim) {
            this.sim.setLanguage(lang, t);
        }
    }

    onResize() {
        const container = document.getElementById('simulation-view');
        // Fallback if container not ready
        if (!container) return;
        const width = container.clientWidth;
        const height = window.innerHeight;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        const dt = this.clock.getDelta();
        if (this.sim) this.sim.update(dt);
        this.renderer.render(this.scene, this.camera);
    }
}

function initAuth() {
    const loginOverlay = document.getElementById('login-overlay');
    const phoneSection = document.getElementById('phone-section');
    const otpSection = document.getElementById('otp-section');
    const phoneInput = document.getElementById('login-phone');
    const otpBoxes = document.querySelectorAll('.otp-box');
    const otpSubtitle = document.getElementById('otp-subtitle');
    const resendLink = document.getElementById('resend-link');
    const phoneError = document.getElementById('phone-error');
    const otpError = document.getElementById('otp-error');
    const sendOtpBtn = document.getElementById('send-otp-btn');
    const verifyOtpBtn = document.getElementById('verify-otp-btn');
    const backToPhoneBtn = document.getElementById('back-to-phone-btn');
    const logoutBtn = document.getElementById('logout-btn');

    let tokenRefreshInterval;
    let currentPhone = null;
    let resendTimeout = null;

    function startTokenRefresh() {
        if (tokenRefreshInterval) clearInterval(tokenRefreshInterval);
        tokenRefreshInterval = setInterval(() => {
            fetch('/api/refresh-token', { method: 'POST' })
                .catch(err => console.error('Failed to refresh token', err));
        }, 10 * 60 * 1000);
    }

    let isLoggedIn = false;
    function onLoginSuccess() {
        if (isLoggedIn) return;
        isLoggedIn = true;

        loginOverlay.style.opacity = 0;
        setTimeout(() => {
            loginOverlay.style.display = 'none';
            // Start the massive 3D simulation ONLY after correct login
            new App();
        }, 500);
        startTokenRefresh();
    }

    // Check active session on load
    fetch('/api/protected-route')
        .then(res => res.json())
        .then(data => {
            if (data.user) {
                onLoginSuccess();
            } else {
                return fetch('/api/refresh-token', { method: 'POST' });
            }
        })
        .then(res => {
            if (res && res.ok) {
                onLoginSuccess();
            }
        })
        .catch(() => {});

    // Listen to Firebase client auth state as fallback for multi-browser & static hosting compatibility
    auth.onAuthStateChanged((user) => {
        if (user) {
            onLoginSuccess();
        }
    });

    // OTP Box Logic
    otpBoxes.forEach((box, index) => {
        box.addEventListener('input', (e) => {
            box.value = box.value.replace(/[^0-9]/g, '');
            if (box.value.length === 1) {
                box.classList.add('filled');
                if (index < otpBoxes.length - 1) {
                    otpBoxes[index + 1].focus();
                }
            } else {
                box.classList.remove('filled');
            }
        });

        box.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && !e.target.value) {
                box.classList.remove('filled');
                if (index > 0) {
                    otpBoxes[index - 1].focus();
                }
            }
        });
    });

    if (resendLink) {
        resendLink.addEventListener('click', (e) => {
            e.preventDefault();
            if (!sendOtpBtn.disabled) sendOtpBtn.click();
        });
    }

    let confirmationResult = null;

    // SEND OTP via Firebase Phone Auth
    sendOtpBtn.addEventListener('click', async () => {
        phoneError.style.display = 'none';
        
        // Cleanup the input: remove spaces, dashes, parentheses
        let phone = phoneInput.value.trim().replace(/[\s\-\(\)]/g, '');
        
        if (!phone) {
            phoneError.innerText = "Phone number is required.";
            phoneError.style.display = 'block';
            return;
        }

        // Auto-prepend +91 for 10-digit Indian numbers
        if (/^\d{10}$/.test(phone)) {
            phone = '+91' + phone;
        }

        if (!phone.startsWith('+') || phone.length < 12) {
            phoneError.innerText = "Please enter a valid 10-digit number (e.g. 9876543210)";
            phoneError.style.display = 'block';
            return;
        }

        if (sendOtpBtn.disabled || sendOtpBtn.innerText.includes("Resend in")) return;

        sendOtpBtn.disabled = true;
        sendOtpBtn.innerHTML = "Sending...";
        currentPhone = phone;
        
        try {
            // Reset recaptcha verifier if already exists
            if (window.recaptchaVerifier) {
                try {
                    window.recaptchaVerifier.clear();
                } catch (e) {}
            }

            window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
                'size': 'invisible'
            });

            confirmationResult = await signInWithPhoneNumber(auth, phone, window.recaptchaVerifier);
            
            phoneSection.style.display = 'none';
            otpSection.style.display = 'block';
            otpSubtitle.innerHTML = `Enter the 6-digit code sent to<br><strong>${phone}</strong>`;
            if (otpBoxes.length > 0) otpBoxes[0].focus();
            
            // 30s Cooldown for resend
            let timeLeft = 30;
            sendOtpBtn.innerHTML = `Resend in ${timeLeft}s`;
            resendTimeout = setInterval(() => {
                timeLeft--;
                if (timeLeft <= 0) {
                    clearInterval(resendTimeout);
                    sendOtpBtn.innerHTML = "Resend OTP";
                    sendOtpBtn.disabled = false;
                } else {
                    sendOtpBtn.innerHTML = `Resend in ${timeLeft}s`;
                }
            }, 1000);

        } catch (err) {
            console.error("Firebase SMS Send Error", err);
            phoneError.innerText = `Failed to send SMS: ${err.message}`;
            phoneError.style.display = 'block';
            sendOtpBtn.innerHTML = "Continue &rarr;";
            sendOtpBtn.disabled = false;
        }
    });

    // VERIFY OTP via Firebase Phone Auth
    verifyOtpBtn.addEventListener('click', async () => {
        if (!confirmationResult) {
            otpError.innerText = "Please request OTP first";
            otpError.style.display = 'block';
            return;
        }

        otpError.style.display = 'none';
        const otp = Array.from(otpBoxes).map(b => b.value).join('');
        if (otp.length < 6) {
            otpError.innerText = "Please enter all 6 digits";
            otpError.style.display = 'block';
            return;
        }
        
        verifyOtpBtn.disabled = true;
        verifyOtpBtn.innerHTML = "Verifying...";
        
        try {
            const result = await confirmationResult.confirm(otp);
            const idToken = await result.user.getIdToken();

            const res = await fetch('/api/verify-firebase-token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idToken })
            });
            
            const data = await res.json();
            
            if (res.ok) {
                onLoginSuccess();
            } else {
                otpError.innerText = data.error || "Authentication failed";
                otpError.style.display = 'block';
                verifyOtpBtn.disabled = false;
                verifyOtpBtn.innerHTML = "Verify Code &rarr;";
            }
            
        } catch (err) {
            console.error("Firebase Verification Error", err);
            otpError.innerText = `Invalid code or verification error: ${err.message}`;
            otpError.style.display = 'block';
            verifyOtpBtn.disabled = false;
            verifyOtpBtn.innerHTML = "Verify Code &rarr;";
        }
    });

    backToPhoneBtn.addEventListener('click', () => {
        otpSection.style.display = 'none';
        phoneSection.style.display = 'block';
        otpError.style.display = 'none';
        otpBoxes.forEach(b => { b.value = ''; b.classList.remove('filled'); });
    });

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            await fetch('/api/logout', { method: 'POST' }).catch(() => {});
            try {
                await auth.signOut();
            } catch (e) {}
            if (tokenRefreshInterval) clearInterval(tokenRefreshInterval);
            location.reload(); 
        });
    }
}

initAuth();

