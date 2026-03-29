import dotenv from "dotenv";
dotenv.config();

export const firebaseConfig = {
    apiKey:            process.env.FIREBASE_API_KEY!,
    authDomain:        process.env.FIREBASE_AUTH_DOMAIN!,
    databaseURL:       process.env.FIREBASE_DATABASE_URL!,
    projectId:         process.env.FIREBASE_PROJECT_ID!,
    storageBucket:     process.env.FIREBASE_STORAGE_BUCKET!,
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID!,
    appId:             process.env.FIREBASE_APP_ID!,
};

export const GEMINI_API_KEY = process.env.GEMINI_API_KEY!;
export const INTERNAL_TOKEN = process.env.INTERNAL_TOKEN ?? "";
export const EOD_GIT_PATHS  = (process.env.EOD_GIT_PATHS ?? "").split(",").map(p => p.trim()).filter(Boolean);
