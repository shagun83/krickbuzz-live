# 🏏 KRICKBUZZ LIVE
### Real-Time Cricket Scoring & Fan Engagement Platform

**KRICKBUZZ LIVE** is a web-based cricket platform designed to deliver an interactive live match experience. It combines live score updates, ball-by-ball commentary, match predictions, fan interaction, leaderboards, and AI-powered cricket insights in one responsive application.

🌐 **Live Website:** https://krickbuzz-live-amber.vercel.app/

⚙️ **Backend API:** https://krickbuzz-live-afc4.onrender.com/

💻 **GitHub Repository:** https://github.com/shagun83/krickbuzz-live

---

## 📌 Table of Contents

1. Project Overview
2. Objectives
3. Key Features
4. Technology Stack
5. System Architecture
6. Project Structure
7. Installation and Setup
8. Environment Variables
9. API Endpoints
10. Real-Time Communication
11. Deployment
12. Future Enhancements
13. Limitations
14. Author

---

## 1. Project Overview

KRICKBUZZ LIVE is a full-stack web application developed to make cricket match tracking more interactive and engaging.

The platform provides users with a live scoreboard, ball-by-ball match updates, commentary, prediction features, fan chat, and cricket-related AI assistance.

The application uses a React frontend and a Node.js backend, with Socket.IO supporting real-time communication between connected clients.

The project is organized into seven development modules, covering authentication, scoring, real-time updates, predictions, fan engagement, AI features, and responsive UI design.

## 2. Objectives

- Provide an interactive live cricket scoring experience.
- Display match scores and ball-by-ball updates.
- Enable fans to participate through predictions and chat.
- Provide match insights and cricket-related AI assistance.
- Maintain a responsive interface across desktop and mobile devices.
- Demonstrate full-stack web development and real-time communication.

## 3. Key Features

### M1 – Authentication
- User authentication interface and account flow.
- User identity for platform interactions.

### M2 – Live Score Engine
- Live match scoreboard.
- Runs, wickets, overs, and innings information.
- Ball-by-ball scoring.
- Support for extras and wicket events.

### M3 – Real-Time Updates & Replay
- Real-time updates using Socket.IO.
- Live score synchronization.
- Ball-by-ball replay.
- Commentary and chat replay.

### M4 – Predictions & Leaderboard
- Match-related fan predictions.
- Prediction tracking.
- Points-based leaderboard.
- Correct prediction scoring.

### M5 – Fan Chat & Moderation
- Live fan discussion.
- Real-time chat messages.
- Message validation and moderation.
- Basic spam and rate-limit protection.

### M6 – AI Commentary & Ask AI
- Automatic cricket commentary.
- Match situation analysis.
- Run-rate and projected-score insights.
- Cricket question-answering assistant.
- Match pressure and wicket analysis.

### M7 – UI & Responsiveness
- Modern dark-themed interface.
- Responsive desktop and mobile layouts.
- Organized match and fan engagement sections.
- Interactive user interface.

## 4. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite |
| Styling | CSS3 |
| Backend | Node.js, Express.js |
| Real-Time Communication | Socket.IO |
| HTTP Communication | Axios |
| Authentication Libraries | JSON Web Token, bcryptjs |
| Icons | Lucide React |
| Deployment – Frontend | Vercel |
| Deployment – Backend | Render |
| Version Control | Git and GitHub |

## 5. System Architecture

The application follows a client-server architecture.

```text
             USER / BROWSER
                   |
                   v
          REACT FRONTEND
             (Vercel)
                   |
           HTTP / REST API
                   |
                   v
          EXPRESS BACKEND
              (Render)
                   |
          +--------+--------+
          |        |        |
          v        v        v
       Scoring  Predictions  AI
          |        |        |
          +--------+--------+
                   |
                   v
             SOCKET.IO
                   |
                   v
          REAL-TIME CLIENT
              UPDATES
```

The frontend communicates with the backend through REST API requests. Socket.IO provides real-time communication for score changes, commentary, chat, and replay events.

## 6. Project Structure

```text
krickbuzz-live/
│
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── package-lock.json
│   └── .env.example
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   │
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
│
├── .gitignore
└── README.md
```

## 7. Installation and Setup

### Prerequisites

Install the following:

- Node.js (20 or later recommended)
- npm
- Git

### Step 1 – Clone the Repository

```bash
git clone https://github.com/shagun83/krickbuzz-live.git
cd krickbuzz-live
```

### Step 2 – Install Backend Dependencies

```bash
cd backend
npm install
```

### Step 3 – Configure Backend Environment

Create a `.env` file inside the backend directory.

Use `.env.example` as the reference for the required variable names.

### Step 4 – Start Backend

```bash
npm start
```

The backend will run on:

```text
http://localhost:5000
```

### Step 5 – Install Frontend Dependencies

Open another terminal:

```bash
cd krickbuzz-live/frontend
npm install
```

### Step 6 – Configure Frontend Environment

Create a `.env` file inside the frontend directory:

```env
VITE_API_URL=http://localhost:5000
```

### Step 7 – Start Frontend

```bash
npm run dev
```

Open the application:

```text
http://localhost:5173
```

## 8. Environment Variables

### Backend – `backend/.env`

| Variable | Description |
|---|---|
| PORT | Backend server port |
| JWT_SECRET | Secret value reserved for JWT signing and verification |
| CLIENT_URL | Allowed frontend deployment URL |
| GROQ_API_KEY | Groq API credential for integrations that use it |
| GROQ_MODEL | Groq model configuration |

Example:

```env
PORT=5000
JWT_SECRET=your_secure_secret
CLIENT_URL=http://localhost:5173
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=your_groq_model
```

### Frontend – `frontend/.env`

```env
VITE_API_URL=http://localhost:5000
```

**Security Note:**
