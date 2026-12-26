import "./env.js";
import { Pinecone } from "@pinecone-database/pinecone";
import { PineconeStore } from "@langchain/pinecone";
import { embeddings } from "./embeddings.js";

const INDEX_NAME = process.env.PINECONE_INDEX || "oneai-pdf";
const EMBEDDING_DIMENSION = 3072; // gemini-embedding-001

const getClient = () => {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error("PINECONE_API_KEY is not set in environment variables");
  }
  return new Pinecone({
    apiKey: process.env.PINECONE_API_KEY,
  });
};

let indexReady = false;

const ensureIndex = async (pc) => {
  if (indexReady) return pc.index(INDEX_NAME);

  const { indexes = [] } = await pc.listIndexes();
  const exists = indexes.some((idx) => idx.name === INDEX_NAME);

  if (!exists) {
    await pc.createIndex({
      name: INDEX_NAME,
      dimension: EMBEDDING_DIMENSION,
      metric: "cosine",
      spec: {
        serverless: {
          cloud: process.env.PINECONE_CLOUD || "aws",
          region: process.env.PINECONE_REGION || "us-east-1",
        },
      },
      waitUntilReady: true,
      suppressConflicts: true,
    });
  }

  indexReady = true;
  return pc.index(INDEX_NAME);
};

export const vectorStore = async (docs, namespace) => {
  const pc = getClient();
  const pineconeIndex = await ensureIndex(pc);

  return await PineconeStore.fromDocuments(docs, embeddings, {
    pineconeIndex,
    namespace,
    maxConcurrency: 5,
  });
};

export const getVectorStore = async (namespace) => {
  const pc = getClient();
  const pineconeIndex = await ensureIndex(pc);

  return await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
    namespace,
  });
};

export const deleteNamespace = async (namespace) => {
  if (!namespace) return;
  const pc = getClient();
  const pineconeIndex = await ensureIndex(pc);
  await pineconeIndex.namespace(namespace).deleteAll();
};
