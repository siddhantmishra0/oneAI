// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBQSs6xKbcPL44V4DBbIYM08CCKQqy_gBg",
  authDomain: "oneai-e6343.firebaseapp.com",
  projectId: "oneai-e6343",
  storageBucket: "oneai-e6343.firebasestorage.app",
  messagingSenderId: "882271310655",
  appId: "1:882271310655:web:4c0b59f6e8ae923cb8b98a"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();