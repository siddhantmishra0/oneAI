# oneAI

> A full-stack, multi-agent AI platform built on a microservices architecture. oneAI routes every user request through a LangGraph-powered state machine to the most appropriate specialized AI agent — handling chat, web search, code generation, image generation & analysis, PDF generation, PDF Q&A, and PowerPoint creation — all behind a single API gateway.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Feature Breakdown](#feature-breakdown)
  - [1. Authentication (Google OAuth via Firebase)](#1-authentication-google-oauth-via-firebase)
  - [2. Session Management with Redis](#2-session-management-with-redis)
  - [3. Multi-Agent Routing (LangGraph)](#3-multi-agent-routing-langgraph)
  - [4. Chat Agent](#4-chat-agent)
  - [5. Web Search Agent (Tavily)](#5-web-search-agent-tavily)
  - [6. Coding Agent](#6-coding-agent)
  - [7. Image Generation Agent (Pollinations AI)](#7-image-generation-agent-pollinations-ai)
  - [8. Image Analysis Agent (Gemini Vision)](#8-image-analysis-agent-gemini-vision)
  - [9. PDF Generation Agent (PDFKit)](#9-pdf-generation-agent-pdfkit)
  - [10. PDF Q&A Agent (RAG with Pinecone)](#10-pdf-qa-agent-rag-with-pinecone)
  - [11. PowerPoint Generation Agent (pptxgenjs)](#11-powerpoint-generation-agent-pptxgenjs)
  - [12. Conversation & Message Persistence](#12-conversation--message-persistence)
  - [13. Credit & Rate Limiting System](#13-credit--rate-limiting-system)
  - [14. Billing & Payment (Razorpay)](#14-billing--payment-razorpay)
  - [15. AWS S3 File Storage](#15-aws-s3-file-storage)
  - [16. Code Artifact Viewer & Live Preview](#16-code-artifact-viewer--live-preview)
  - [17. Rich Markdown & Syntax Highlighting](#17-rich-markdown--syntax-highlighting)
- [Backend Services](#backend-services)
- [Frontend](#frontend)
- [Tech Stack](#tech-stack)
- [Environment Variables](#environment-variables)
- [Running Locally](#running-locally)

---

## Architecture Overview

oneAI is built as a distributed microservices application. All client traffic flows through a single **API Gateway** which authenticates requests and proxies them to the appropriate internal service.

```
                         +------------------------------+
                         |        React Frontend         |
                         +______________+_______________+
                                        |
                                   HTTP (Axios)
                         +______________v_______________+
                         |       API Gateway :8000       |
                         | (express-http-proxy + Redis   |
                         |  session auth middleware)     |
                         +--+------+--------+------------+
                            |      |        |       |
               +------------v-+ +--v--+ +--v--+ +--v----+
               |  Auth :8001  | |Chat | |Agent| |Billing|
               | (Firebase +  | |:8002| |:8003| |:8004  |
               |   MongoDB)   | +--+--+ +--+--+ +--+----+
               +--------------+    |        |        |
                                   |   +----v---+    |
                                   |   |LangGraph|   |
                                   |   | Router  |   |
                                   |   +----+----+   |
                                   |   Specialized Agent Nodes:
                                   |   chat / search / coding /
                                   |   image / pdf / ppt /
                                   |   pdfRag / imageAnalyzer
                                   |
              +--------------------+------------------------------+
              |              Shared Infrastructure               |
              | Redis (sessions, cache, rate-limits) | MongoDB   |
              | AWS S3 (files) | Pinecone (vector DB)           |
              +--------------------------------------------------+
```

---

## Feature Breakdown

### 1. Authentication (Google OAuth via Firebase)

Users authenticate via **Google Sign-In** using Firebase Auth on the frontend. The flow works as follows:

1. The user clicks "Continue with Google" — a Firebase `signInWithPopup` call obtains a short-lived Firebase ID token.
2. The token is POSTed to `/api/auth/login` on the gateway, which proxies it to the Auth Service.
3. The Auth Service calls `getAuth(app).verifyIdToken(token)` to cryptographically verify the token with Google.
4. If the user's `firebaseUID` does not exist in MongoDB, a new user document is created with the profile data (name, email, avatar) and a starting balance of **100 free credits**.
5. A UUID-based **session** is created, stored in Redis with a 7-day TTL, and returned as an `httpOnly` cookie to the browser.

The login modal appears as an overlay only when the user is not authenticated, blocking access to the application until sign-in is complete.

---

### 2. Session Management with Redis

All protected routes (chat, agent, billing) are guarded by the `protect` middleware in the API Gateway:

- On every request, the middleware reads the `session` cookie.
- It performs a `redis.get("session:${sessionId}")` lookup to retrieve the full user object (name, email, plan, credits, etc.).
- If the key is missing or expired, a `401 Session expired` is returned.
- The parsed user object is attached to `req.user`, and the `x-user-id` header is forwarded to downstream microservices.

This design means **no JWT verification happens on every request** — session validation is a single Redis read, making it extremely fast and allowing instant session revocation on logout.

---

### 3. Multi-Agent Routing (LangGraph)

The core of the Agent Service is a **LangGraph `StateGraph`** — a directed acyclic graph where each node is a specialized AI agent.

#### How the Router Works

Every request enters the `router` node first. The router applies a **priority cascade**:

1. **Explicit agent selection:** If the user manually picked an agent from the UI (e.g., "Coding"), the router respects that choice and bypasses LLM classification.
2. **File type detection:** If a file is attached, the router checks the MIME type:
   - `application/pdf` ? **pdfRag** (PDF Q&A via RAG)
   - `image/*` ? **imageAnalyzer** (Vision analysis)
3. **LLM-based intent classification:** For text-only "Auto" mode, a Groq LLM is prompted with descriptions of all available agents and asked to return exactly one agent name.

#### Graph Flow

```
__start__ ? router ? (conditional edges by state.agent)
              +-- chat    ? __end__
              +-- coding  ? __end__
              +-- image   ? __end__
              +-- pdf     ? __end__
              +-- ppt     ? __end__
              +-- search  ? chat ? __end__
              +-- pdfRag  ? __end__
              +-- imageAnalyzer ? __end__
```

The **search** agent feeds its results into the **chat** agent, which uses them to answer the user with grounded, real-time information.

---

### 4. Chat Agent

The general-purpose conversational agent powered by **Groq** (OpenAI GPT model via Groq's inference API).

**Key behaviors:**
- **Conversation memory:** Fetches the last 20 messages for the conversation from Redis (`getMemory`), building a full message history for the LLM.
- **Web search context injection:** When invoked after the search agent, search results are injected into the system prompt — the LLM answers exclusively from those results without mentioning internal tools.
- **Adaptive formatting:** The system prompt instructs the model to respond in plain text for simple questions/greetings and switch to structured Markdown (headings, bullet points, fenced code blocks) for technical topics.
- **Credit cost:** 1 credit per invocation.

---

### 5. Web Search Agent (Tavily)

Routes queries that need current/real-time information (news, recent events, live data) to the **Tavily Search API**.

- Configured with `maxResults: 5`, topic `"general"`, and `includeImages: true`.
- Returns top web results plus relevant images.
- The search results are stored in `state.searchResults` and `state.images`, then the graph edge routes to the **chat agent** which uses them to formulate a grounded answer.
- Images are passed through to the frontend and rendered as thumbnails in the message bubble.
- **Credit cost:** 5 credits per search.

---

### 6. Coding Agent

A specialized agent for all software development tasks, powered by **DeepSeek** (via OpenRouter).

The agent uses a **two-LLM pipeline**:

1. **Intent Classifier:** A fast LLM call classifies the request into one of: `CODE_GENERATION`, `CODE_REVIEW`, `CODE_EXPLANATION`, `DEBUGGING`, `OPTIMIZATION`, `CONVERTION`, `DOCUMENTATION`.

2. **Task-specific handling:**
   - **`CODE_GENERATION`:** The LLM returns a strict JSON schema `{ "files": [{ "name": "...", "content": "..." }] }`. The output is parsed and stored as an **Artifact** — enabling the live code editor and preview panel on the frontend. Default stack is HTML/CSS/JS with Unsplash images; uses React/Next.js/Vue only if explicitly requested.
   - **All other intents:** The LLM returns structured Markdown with sections like `# Overview`, `## Explanation`, `## Problems`, `## Improvements`, `## Best Practices`, `## Optimized Code`.

- **Credit cost:** 10 credits per invocation.

---

### 7. Image Generation Agent (Pollinations AI)

Generates photorealistic images from text descriptions using a **two-step prompt enhancement** pipeline:

1. **Prompt Engineering LLM:** A Groq LLM transforms the user's natural language request into a highly detailed prompt, adding directives like *cinematic lighting, 8k quality, photorealistic, depth of field, professional photography*.
2. **Image Fetch:** The engineered prompt is URL-encoded and passed to `https://image.pollinations.ai/prompt/...`, which returns a binary image fetched via Axios.
3. **S3 Upload & Presigned URL:** The raw image buffer is uploaded to AWS S3. A presigned download URL (valid for 24 hours) is generated and returned to the user as a Markdown image tag + download link.

- **Credit cost:** 10 credits per generation.

---

### 8. Image Analysis Agent (Gemini Vision)

Analyzes uploaded images using **Google Gemini's multimodal vision model**.

- The uploaded image file is read from disk and converted to a Base64 string.
- A `HumanMessage` is constructed with both a `text` part (the user's question) and an `image_url` part using the `data:mimetype;base64,...` format.
- The model can extract text from images (OCR), explain charts/tables, describe scenes, and answer specific questions about image content.
- After processing, the temporary local file is deleted in a `finally` block to avoid disk accumulation.
- **Credit cost:** 10 credits per analysis.

---

### 9. PDF Generation Agent (PDFKit)

Generates structured PDF documents from a text topic on demand.

**Pipeline:**
1. A Groq LLM is prompted to return a **strict JSON structure** with a title, subtitle, and 4–8 sections each containing 3–6 concise bullet points. JSON extraction uses `indexOf("{")` / `lastIndexOf("}")` to robustly strip any extraneous model output.
2. The JSON data is passed to `generatePdf()` which uses **PDFKit** to render a formatted, styled PDF document in memory.
3. The PDF buffer is uploaded to **AWS S3** and a presigned URL (24-hour expiry) is returned.
- **Credit cost:** 10 credits per generation.

---

### 10. PDF Q&A Agent (RAG with Pinecone)

Enables users to **upload a PDF and ask questions about its content** using Retrieval-Augmented Generation (RAG).

**Pipeline:**
1. **Text Extraction:** The uploaded PDF is parsed with `pdf-parse` to extract its raw text.
2. **Chunking:** The text is split into overlapping chunks using `RecursiveCharacterTextSplitter` (`chunkSize: 1000`, `chunkOverlap: 200`), preserving semantic context across chunk boundaries.
3. **Embedding & Indexing:** Each PDF page is split into chunks with page metadata, embedded using **Google Gemini Embeddings** (`gemini-embedding-001`, 3072 dims), and stored in a **Pinecone** serverless index (`oneai-pdf`) under a per-conversation namespace so follow-up questions work without re-uploading. Answers include clickable page-level source citations.
4. **Semantic Retrieval:** The user's question is used to perform a `similaritySearch` against the collection, retrieving the 5 most relevant chunks.
5. **Answer Generation:** The retrieved context is injected into a prompt for a Groq LLM, which answers strictly from the PDF content. If the answer is not found, it says so rather than hallucinating.
6. The temporary PDF file is deleted in the `finally` block.
- **Credit cost:** 10 credits per query.

---

### 11. PowerPoint Generation Agent (pptxgenjs)

Generates downloadable `.pptx` presentations from a topic description.

**Pipeline:**
1. A Groq LLM is prompted to return a strict JSON: `{ title, subtitle, slides: [{ title, points: [...] }] }` with exactly **6 content slides**, each containing 4–6 bullet points.
2. The JSON is passed to `generatePpt()` which uses **pptxgenjs** to build a complete PowerPoint file in memory.
3. The PPTX buffer is written via `ppt.write({ outputType: "nodebuffer" })`, uploaded to **AWS S3**, and a 24-hour presigned download URL is returned.
- **Credit cost:** 10 credits per generation.

---

### 12. Conversation & Message Persistence

The Chat Service manages all conversation and message data in **MongoDB**.

**Conversation management:**
- `createConversation` — creates a new conversation document tied to the user's ID.
- `getConversations` — returns all conversations for the user, sorted by `updatedAt` descending (most recent first), displayed in the sidebar.
- `updateConversation` — auto-sets the conversation title to the first user message when a chat begins.

**Message persistence:**
- `saveMessage` — stores every user and assistant message with its `role`, `content`, `images`, and `artifacts` fields.
- `getMessages` — retrieves the full message history for a conversation to re-render it when selected from the sidebar.

**Conversation memory cache:**
- `getMemory(conversationId)` first checks Redis for a cached message array (`messages-{conversationId}`).
- On a cache miss, it fetches from MongoDB and caches the result for 24 hours.
- `addMessage` appends new messages to the Redis cache and enforces a **maximum of 20 messages** (sliding window) to keep LLM context manageable.

---

### 13. Credit & Rate Limiting System

oneAI has a **two-layer protection system** to prevent abuse:

#### Layer 1: Rate Limiting (Redis)

Each agent has a per-minute request limit enforced via a Redis counter with a 60-second TTL:

| Agent  | Requests/minute |
|--------|-----------------|
| chat   | 20              |
| search | 5               |
| coding | 5               |
| pdf    | 5               |
| ppt    | 5               |
| image  | 5               |

If exceeded, a structured error is thrown with `retryAfter` and `remainingTime` fields so the frontend can display a friendly "try again in X seconds" message.

#### Layer 2: Credit Deduction (MongoDB)

Each successful agent invocation deducts credits from the user's account:

| Agent  | Credit Cost |
|--------|-------------|
| chat   | 1           |
| search | 5           |
| coding | 10          |
| pdf    | 10          |
| ppt    | 10          |
| image  | 10          |

If a user has insufficient credits, a `400` error is returned before the agent runs. After every deduction, the Redis session cache is updated so the frontend credit display is always current without needing a separate fetch.

---

### 14. Billing & Payment (Razorpay)

Users can purchase credit top-ups directly in the app via **Razorpay**.

**Available Plans:**

| Plan    | Price | Credits |
|---------|-------|---------|
| Free    | ?0    | 100     |
| Starter | ?199  | 500     |
| Pro     | ?499  | 1000    |

**Payment Flow:**
1. User opens the Billing Drawer (coin icon in the sidebar) and clicks "Upgrade".
2. The frontend calls `createOrder(plan)` — the Billing Service creates a Razorpay order and a pending `Payment` document in MongoDB.
3. The Razorpay SDK opens a native checkout modal in the browser.
4. On successful payment, Razorpay calls the handler with `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature`.
5. The frontend calls `verifyPayment(response)`, which:
   - Generates an HMAC-SHA256 signature on the server and compares it to the one from Razorpay.
   - On match, marks the `Payment` document as `"paid"` in MongoDB.
   - Calls the Auth Service's `/update-plan` endpoint to credit the user's account and extend their plan for 30 days.
   - Updates the Redis session cache so credits are immediately reflected in the UI.

The **Billing Drawer** also shows the user's current plan, a live credit progress bar (`credits / totalCredits`), and the available upgrade options.

---

### 15. AWS S3 File Storage

All AI-generated binary assets (images, PDFs, PPTX files) are stored in **AWS S3**.

- `uploadToS3(filename, buffer, contentType)` — uses the AWS SDK `PutObjectCommand` to upload the buffer with the appropriate MIME type.
- `getFromS3(filename, expiresInMinutes)` — uses `@aws-sdk/s3-request-presigner` to generate a time-limited presigned URL. Default expiry is 24 hours.
- Files are named with a `type-{timestamp}.ext` pattern (e.g., `image-1748000000000.png`) to avoid collisions.

---

### 16. Code Artifact Viewer & Live Preview

When the Coding Agent generates a project, the files are returned as an `artifacts` array and displayed in a dedicated **side panel** powered by **Monaco Editor** (the same editor that powers VS Code).

**Features:**
- **File tabs:** Each generated file (`index.html`, `style.css`, `script.js`) is shown as a clickable tab. The active file's code is rendered in Monaco with full syntax highlighting.
- **Live Preview:** If `index.html` is present, a **"Preview" tab** becomes available. Clicking it renders the full project inside a sandboxed `<iframe>` using a `srcDoc` that inlines the HTML, CSS, and JavaScript — giving an instant live preview without a server.
- **Language detection:** File extension is used to set the correct Monaco language mode (`.jsx`/`.js` ? JavaScript, `.ts`/`.tsx` ? TypeScript, `.py` ? Python, etc.).
- **Copy button:** Copies the current file's content to the clipboard with a ? confirmation state.
- **Collapse:** The panel can be collapsed to a thin vertical strip (showing the project title vertically) to give more space to the chat.
- **Mobile:** On small screens, a floating "View Code" button opens the artifact panel as an animated slide-in drawer.

---

### 17. Rich Markdown & Syntax Highlighting

AI responses are rendered using **react-markdown** with **remark-gfm** for GitHub-Flavored Markdown support (tables, task lists, strikethrough).

**Rendered elements:**
- **Headings** (h1, h2, h3) with appropriate font sizes and spacing.
- **Bullet and numbered lists** with proper indentation.
- **Tables** with a scrollable wrapper and subtle borders.
- **Links** — rendered with an external link icon and open in a new tab.
- **Inline code** — highlighted with an indigo pill background.
- **Fenced code blocks** — rendered with `react-syntax-highlighter` using the **One Dark** theme, with line numbers and a language label. Each block has an individual **Copy** button with a 2-second "Copied ?" confirmation state.
- **Images** — rendered as thumbnails that open in a **full-screen lightbox** with a backdrop blur overlay on click.

User messages are displayed as right-aligned gradient bubbles (indigo ? violet). Assistant messages are left-aligned with no background, letting the Markdown render cleanly.

---

## Backend Services

| Service     | Port   | Description                                             |
|-------------|--------|---------------------------------------------------------|
| **Gateway** | `8000` | Reverse proxy; session auth; CORS                       |
| **Auth**    | `8001` | Firebase token verification; user management; sessions  |
| **Chat**    | `8002` | Conversation and message CRUD                           |
| **Agent**   | `8003` | LangGraph orchestration; all AI agents                  |
| **Billing** | `8004` | Razorpay order creation & payment verification          |

---

## Frontend

Built with **React 19 + Vite**, using **Tailwind CSS v4** for styling and **Redux Toolkit** for global state.

### Redux Slices

| Slice                | State                                      | Description                                       |
|----------------------|--------------------------------------------|---------------------------------------------------|
| `userSlice`          | `userData`                                 | Logged-in user object (name, plan, credits)       |
| `conversationSlice`  | `conversations`, `selectedConversation`    | Sidebar conversation list and active conversation |
| `messageSlice`       | `messages`, `isLoading`, `artifacts`       | Current chat messages and generated code artifacts|

### Key Components

| Component          | Description                                                              |
|--------------------|--------------------------------------------------------------------------|
| `SideBar`          | Collapsible conversation history, new chat, user profile, billing, logout|
| `ChatInput`        | Textarea with agent selector pills, file upload (PDF/image), send button |
| `MessageList`      | Scrolling list of message bubbles; auto-scrolls to bottom                |
| `MessageBubble`    | Single user or AI message with full Markdown + syntax highlighting       |
| `Artifact`         | Monaco Editor panel with file tabs, live preview iframe, copy button     |
| `BillingDrawer`    | Slide-in Razorpay payment UI with credit progress bar                    |
| `LoadingAnimation` | Animated indicator shown while waiting for AI response                   |

---

## Tech Stack

### Backend

| Layer               | Technology                                                    |
|---------------------|---------------------------------------------------------------|
| Runtime             | Node.js (ESM)                                                 |
| Framework           | Express.js v5                                                 |
| AI Orchestration    | LangChain / LangGraph                                         |
| LLM Providers       | Groq (OpenAI GPT-class), Google Gemini, DeepSeek (OpenRouter) |
| Web Search          | Tavily API                                                    |
| Image Generation    | Pollinations AI                                               |
| Vector Database     | Pinecone Serverless                                           |
| Embeddings          | Google Gemini Embeddings (`gemini-embedding-001`)             |
| Database            | MongoDB Atlas (Mongoose)                                      |
| Cache / Sessions    | Redis                                                         |
| File Storage        | AWS S3 + Presigned URLs                                       |
| Auth                | Firebase Admin SDK                                            |
| Payments            | Razorpay                                                      |
| PDF Generation      | PDFKit                                                        |
| PPTX Generation     | pptxgenjs                                                     |
| Logging             | Morgan                                                        |
| Containerization    | Docker (Redis via docker-compose)                             |

### Frontend

| Layer               | Technology                                        |
|---------------------|---------------------------------------------------|
| Framework           | React 19                                          |
| Bundler             | Vite 8                                            |
| State Management    | Redux Toolkit + React-Redux                       |
| Styling             | Tailwind CSS v4                                   |
| Animations          | Motion (Framer Motion)                            |
| Code Editor         | Monaco Editor (`@monaco-editor/react`)            |
| Markdown            | react-markdown + remark-gfm                       |
| Syntax Highlighting | react-syntax-highlighter (One Dark)               |
| Auth                | Firebase JS SDK (Google OAuth)                    |
| HTTP                | Axios                                             |
| Icons               | Lucide React + React Icons                        |

---

## Environment Variables

### Gateway (`backend/gateway/.env`)
```env
PORT=8000
AUTH_SERVICE=http://localhost:8001
CHAT_SERVICE=http://localhost:8002
AGENT_SERVICE=http://localhost:8003
BILLING_SERVICE=http://localhost:8004
FRONTEND_URL=http://localhost:5173
REDIS_URL=redis://localhost:6379
```

### Agent Service (`backend/services/agent/.env`)
```env
PORT=8003
MONGODB_URI=<your_mongodb_atlas_uri>
GROQ_API_KEY=<your_groq_api_key>
GOOGLE_API_KEY=<your_google_ai_api_key>
OPENROUTER_API_KEY=<your_openrouter_api_key>
TAVILY_API_KEY=<your_tavily_api_key>
CHAT_SERVICE=http://localhost:8002
AUTH_SERVICE=http://localhost:8001
REDIS_URL=redis://localhost:6379
AWS_REGION=<your_aws_region>
AWS_ACCESS_KEY_ID=<your_aws_access_key>
AWS_SECRET_KEY=<your_aws_secret_key>
AWS_BUCKET_NAME=<your_s3_bucket_name>
PINECONE_API_KEY=<your_pinecone_api_key>
PINECONE_INDEX=oneai-pdf
```

### Auth Service (`backend/services/auth/.env`)
```env
PORT=8001
MONGODB_URI=<your_mongodb_atlas_uri>
REDIS_URL=redis://localhost:6379
```

### Billing Service (`backend/services/billing/.env`)
```env
PORT=8004
MONGODB_URI=<your_mongodb_atlas_uri>
RAZORPAY_KEY_ID=<your_razorpay_key_id>
RAZORPAY_KEY_SECRET=<your_razorpay_key_secret>
AUTH_SERVICE=http://localhost:8001
```

### Chat Service (`backend/services/chat/.env`)
```env
PORT=8002
MONGODB_URI=<your_mongodb_atlas_uri>
```

### Frontend (`frontend/.env`)
```env
VITE_API_URL=http://localhost:8000
VITE_RAZORPAY_KEY_ID=<your_razorpay_key_id>
```

---

## Running Locally

### Prerequisites

- Node.js >= 18
- Docker Desktop (for Redis)
- MongoDB Atlas account
- API keys for: Groq, Google AI, OpenRouter, Tavily, AWS S3, Pinecone, Razorpay, Firebase

### 1. Start Redis

```bash
cd backend
docker-compose up -d
```

### 2. Start all backend services

```bash
# Terminal 1 - Gateway
cd backend/gateway && npm install && npm run dev

# Terminal 2 - Auth Service
cd backend/services/auth && npm install && npm run dev

# Terminal 3 - Chat Service
cd backend/services/chat && npm install && npm run dev

# Terminal 4 - Agent Service
cd backend/services/agent && npm install && npm run dev

# Terminal 5 - Billing Service
cd backend/services/billing && npm install && npm run dev
```

### 3. Start the frontend

```bash
cd frontend && npm install && npm run dev
```

The app will be available at **http://localhost:5173**.
