import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// TODO: Replace with your actual Firebase project configuration
const firebaseConfig = {
  apiKey: "AIzaSyAsCiAAaTzzAs_JG33Mbo0Ho1H8Az75NH4",
  authDomain: "traffic-sim-2026-81797.firebaseapp.com",
  projectId: "traffic-sim-2026-81797",
  storageBucket: "traffic-sim-2026-81797.firebasestorage.app",
  messagingSenderId: "623999665384",
  appId: "1:623999665384:web:687d1a89e37359ca7af55d"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Use device language for SMS verification
auth.useDeviceLanguage();

export { auth, app };
