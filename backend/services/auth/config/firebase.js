import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { cert, initializeApp } from "firebase-admin";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const loadServiceAccount = () => {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT.trim();
    const jsonStr = raw.startsWith("{")
      ? raw
      : Buffer.from(raw, "base64").toString("utf8");
    return JSON.parse(jsonStr);
  }

  const secretFilePath = "/etc/secrets/serviceAccountKey.json";
  if (fs.existsSync(secretFilePath)) {
    return JSON.parse(fs.readFileSync(secretFilePath, "utf8"));
  }

  const localPath = path.resolve(__dirname, "../serviceAccountKey.json");
  if (fs.existsSync(localPath)) {
    return JSON.parse(fs.readFileSync(localPath, "utf8"));
  }

  throw new Error(
    "Firebase credentials missing. Set FIREBASE_SERVICE_ACCOUNT env var or provide serviceAccountKey.json."
  );
};

export const app = initializeApp({
  credential: cert(loadServiceAccount()),
});
