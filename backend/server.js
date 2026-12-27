
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const app = express();
const server = http.createServer(app);

// Allowed frontend origins
const allowedOrigins = [
  process.env.CLIENT_URL,
  "http://localhost:5173"
].filter(Boolean);

// Express CORS
app.use(cors({
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
}));

app.use(express.json());

// Socket.IO CORS
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 5000;


// =====================================
// KRICKBUZZ LIVE - SERVER
// M1: Live Score
// M2: Socket.IO
// M3: Replay
// M4: Predictions & Leaderboard
// M5: Chat & Moderation
// M6: Local AI Features
// =====================================

// Demo match state
const matches = {
  demo: {
    id: "demo",
    team1: "India",
    team2: "Australia",
    battingTeam: "India",
    bowlingTeam: "Australia",
    innings: 1,
    runs: 0,
    wickets: 0,
    balls: 0,
    overs: "0.0",
    status: "live",
    recentBalls: [],
    commentary: [],
    createdAt: new Date().toISOString()
  }
};

// Data storage
const predictions = {};
const leaderboard = {};
const chatMessages = {};
const aiCommentary = {};

// =====================================
// HELPER FUNCTIONS
// =====================================

function getMatch(matchId) {
  return matches[matchId];
}

function getOvers(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function getCurrentRunRate(match) {
  if (!match.balls) return "0.00";

  const overs = match.balls / 6;

  return (match.runs / overs).toFixed(2);
}

function getMatchSummary(match) {
  return {
    id: match.id,
    team1: match.team1,
    team2: match.team2,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    innings: match.innings,
    runs: match.runs,
    wickets: match.wickets,
    balls: match.balls,
    overs: getOvers(match.balls),
    runRate: getCurrentRunRate(match),
    status: match.status
  };
}

function addCommentary(match, message) {
  const item = {
    id: `comment-${Date.now()}`,
    message,
    timestamp: new Date().toISOString()
  };

  match.commentary.unshift(item);
  match.commentary = match.commentary.slice(0, 100);

  io.to(match.id).emit("commentary:new", item);
}

function addRecentBall(match, ball) {
  match.recentBalls.unshift(ball);
  match.recentBalls = match.recentBalls.slice(0, 20);
}

function getUserKey(userId) {
  return String(userId || "anonymous");
}

function ensureUser(userId, username) {
  const id = getUserKey(userId);

  if (!leaderboard[id]) {
    leaderboard[id] = {
      userId: id,
      username: username || "Player",
      points: 0,
      predictions: 0,
      correctPredictions: 0
    };
  }

  return leaderboard[id];
}

// =====================================
// HEALTH ROUTE
// =====================================

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Krikbuzz Live server is running",
    version: "M6",
    timestamp: new Date().toISOString()
  });
});

// =====================================
// MATCH ROUTES
// =====================================

app.get("/api/matches", (req, res) => {
  res.json({
    success: true,
    matches: Object.values(matches).map(getMatchSummary)
  });
});

app.get("/api/matches/:id", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    match: getMatchSummary(match)
  });
});

app.get("/api/matches/:id/balls", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    balls: match.recentBalls
  });
});
// =====================================
// LIVE BALL / SCORE ROUTE
// =====================================

app.post("/api/matches/:id/balls", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  if (match.status !== "live") {
    return res.status(400).json({
      success: false,
      message: "Match is not live"
    });
  }

  const {
    runs = 0,
    extraType = "none",
    isWicket = false,
    wicketType = "bowled"
  } = req.body;

  if (!Number.isInteger(runs) || runs < 0 || runs > 6) {
    return res.status(400).json({
      success: false,
      message: "Runs must be between 0 and 6"
    });
  }

  if (!["none", "wide", "no-ball"].includes(extraType)) {
    return res.status(400).json({
      success: false,
      message: "Invalid extra type"
    });
  }

  if (
    isWicket &&
    !["bowled", "caught", "lbw", "run out"].includes(wicketType)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid wicket type"
    });
  }

  const legalDelivery = extraType === "none";

  let totalRuns = runs;

  if (extraType === "wide" || extraType === "no-ball") {
    totalRuns += 1;
  }

  match.runs += totalRuns;

  if (isWicket) {
    match.wickets += 1;
  }

  if (legalDelivery) {
    match.balls += 1;
  }

  match.overs = getOvers(match.balls);

  const ball = {
    id: `ball-${Date.now()}`,
    runs,
    totalRuns,
    extraType,
    isWicket,
    wicketType: isWicket ? wicketType : null,
    over: match.overs,
    score: `${match.runs}/${match.wickets}`,
    timestamp: new Date().toISOString()
  };

  addRecentBall(match, ball);

  const scoreUpdate = getMatchSummary(match);

  io.to(match.id).emit("score:update", scoreUpdate);
  io.to(match.id).emit("ball:new", ball);

  addCommentary(
    match,
    isWicket
      ? `WICKET! ${wicketType}. Score: ${match.runs}/${match.wickets}`
      : `${totalRuns} run(s) scored. Score: ${match.runs}/${match.wickets}`
  );

  // M6: generate and broadcast local AI commentary for this delivery.
  saveAICommentary(match.id, generateAICommentary(ball, match));

  if (match.wickets >= 10 || match.balls >= 120) {
    match.status = "completed";

    io.to(match.id).emit("match:completed", {
      match: getMatchSummary(match)
    });
  }

  res.json({
    success: true,
    message: "Ball added successfully",
    ball,
    match: getMatchSummary(match)
  });
});

// =====================================
// DELIVERIES ROUTE
// =====================================

app.get("/api/matches/:id/deliveries", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    deliveries: match.recentBalls
  });
});

// =====================================
// COMMENTARY ROUTE
// =====================================

app.get("/api/matches/:id/commentary", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    commentary: match.commentary
  });
});

// =====================================
// PREDICTIONS
// =====================================

app.post("/api/matches/:id/predictions", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  const { userId, username, prediction } = req.body;

  if (!userId || !prediction) {
    return res.status(400).json({
      success: false,
      message: "userId and prediction are required"
    });
  }

  const validPredictions = ["0-5", "6-10", "11+"];

  if (!validPredictions.includes(prediction)) {
    return res.status(400).json({
      success: false,
      message: "Invalid prediction"
    });
  }

  const user = ensureUser(userId, username);

  if (!predictions[match.id]) {
    predictions[match.id] = {};
  }

  const currentOver = Math.floor(match.balls / 6);

  predictions[match.id][user.userId] = {
    userId: user.userId,
    username: user.username,
    prediction,
    over: currentOver,
    createdAt: new Date().toISOString()
  };

  user.predictions += 1;

  res.json({
    success: true,
    message: "Prediction submitted successfully",
    prediction: predictions[match.id][user.userId]
  });
});

// =====================================
// LEADERBOARD
// =====================================

app.get("/api/matches/:id/leaderboard", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  const users = Object.values(leaderboard)
    .sort((a, b) => b.points - a.points);

  res.json({
    success: true,
    leaderboard: users
  });
});

// =====================================
// PREDICTION LEADERBOARD
// =====================================

app.get("/api/matches/:id/predictions", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    predictions: Object.values(predictions[match.id] || {})
  });
});

// =====================================
// SETTLE PREDICTIONS
// =====================================

function settlePredictions(matchId, actualRuns) {
  const matchPredictions = predictions[matchId];

  if (!matchPredictions) return;

  let actualBucket;

  if (actualRuns <= 5) {
    actualBucket = "0-5";
  } else if (actualRuns <= 10) {
    actualBucket = "6-10";
  } else {
    actualBucket = "11+";
  }

  Object.values(matchPredictions).forEach((prediction) => {
    const user = leaderboard[prediction.userId];

    if (!user) return;

    if (prediction.prediction === actualBucket) {
      user.points += 10;
      user.correctPredictions += 1;
    }
  });
}
// =====================================
// CHAT SYSTEM
// =====================================

const chatRateLimits = {};

function moderateMessage(message) {
  if (typeof message !== "string") {
    return {
      allowed: false,
      reason: "Message must be text"
    };
  }

  const cleanMessage = message.trim();

  if (!cleanMessage) {
    return {
      allowed: false,
      reason: "Message cannot be empty"
    };
  }

  if (cleanMessage.length > 300) {
    return {
      allowed: false,
      reason: "Message is too long. Maximum 300 characters."
    };
  }

  if (/https?:\/\/|www\./i.test(cleanMessage)) {
    return {
      allowed: false,
      reason: "Links are not allowed in chat"
    };
  }

  if (/(.)\1{9,}/i.test(cleanMessage)) {
    return {
      allowed: false,
      reason: "Repeated characters are not allowed"
    };
  }

  return {
    allowed: true,
    message: cleanMessage
  };
}

function checkChatRateLimit(userId) {
  const now = Date.now();
  const key = getUserKey(userId);

  if (!chatRateLimits[key]) {
    chatRateLimits[key] = [];
  }

  chatRateLimits[key] = chatRateLimits[key].filter(
    timestamp => now - timestamp < 10000
  );

  if (chatRateLimits[key].length >= 5) {
    return false;
  }

  chatRateLimits[key].push(now);

  return true;
}

app.post("/api/matches/:id/chat", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  const { userId, username, message } = req.body;

  if (!userId || !username) {
    return res.status(400).json({
      success: false,
      message: "userId and username are required"
    });
  }

  const moderation = moderateMessage(message);

  if (!moderation.allowed) {
    return res.status(400).json({
      success: false,
      message: moderation.reason
    });
  }

  if (!checkChatRateLimit(userId)) {
    return res.status(429).json({
      success: false,
      message: "Too many messages. Please wait."
    });
  }

  const chatMessage = {
    id: `chat-${Date.now()}`,
    userId: getUserKey(userId),
    username: String(username).slice(0, 30),
    message: moderation.message,
    timestamp: new Date().toISOString()
  };

  if (!chatMessages[match.id]) {
    chatMessages[match.id] = [];
  }

  chatMessages[match.id].push(chatMessage);

  chatMessages[match.id] =
    chatMessages[match.id].slice(-100);

  io.to(match.id).emit("chat:new", chatMessage);

  res.json({
    success: true,
    message: "Chat message sent successfully",
    chatMessage
  });
});

// =====================================
// CHAT HISTORY
// =====================================

app.get("/api/matches/:id/chat", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    messages: (chatMessages[match.id] || []).slice(-50)
  });
});

// =====================================
// LOCAL AI COMMENTARY
// No external API required
// =====================================

function generateAICommentary(ball, match) {
  const score = match ? `${match.runs}/${match.wickets}` : "the current score";
  const over = match ? getOvers(match.balls) : "";

  if (ball.isWicket) {
    return `WICKET! ${ball.wicketType || "The batter"} is gone! ${score} after ${over} overs. A huge moment in the innings.`;
  }
  if (ball.extraType === "wide") {
    return `Wide ball! An extra run for the batting side. The score moves to ${score}.`;
  }
  if (ball.extraType === "no-ball") {
    return ball.runs === 6
      ? `No-ball and six! A costly delivery. The score is ${score}.`
      : `No-ball! The batting side gets an extra run. Score: ${score}.`;
  }
  if (ball.totalRuns === 6) return `MASSIVE SIX! Clean striking and maximum damage. ${score} after ${over} overs!`;
  if (ball.totalRuns === 4) return `FOUR! Perfect placement to the boundary. The batting side moves to ${score}.`;
  if (ball.totalRuns === 0) return `Dot ball! The bowler builds pressure. Score remains ${score}.`;
  if (ball.totalRuns === 3) return `Excellent running! Three runs added. The score is now ${score}.`;
  if (ball.totalRuns === 2) return `Good running between the wickets. Two runs added; score ${score}.`;
  return `A single taken. Strike rotation keeps the scoreboard moving. Score: ${score}.`;
}

function saveAICommentary(matchId, message) {
  if (!aiCommentary[matchId]) {
    aiCommentary[matchId] = [];
  }

  const item = {
    id: `ai-${Date.now()}`,
    message,
    timestamp: new Date().toISOString()
  };

  aiCommentary[matchId].unshift(item);

  aiCommentary[matchId] =
    aiCommentary[matchId].slice(0, 100);

  io.to(matchId).emit("ai:commentary", item);

  return item;
}

// =====================================
// AI INSIGHTS
// =====================================

function generateMatchInsights(match) {
  const TOTAL_OVERS = 20;
  const TOTAL_BALLS = TOTAL_OVERS * 6;

  const balls = Math.max(0, Number(match.balls) || 0);
  const runs = Math.max(0, Number(match.runs) || 0);
  const wickets = Math.min(10, Math.max(0, Number(match.wickets) || 0));
  const oversCompleted = balls / 6;
  const ballsRemaining = Math.max(0, TOTAL_BALLS - balls);
  const oversRemaining = ballsRemaining / 6;
  const wicketsRemaining = 10 - wickets;
  const runRate = balls > 0 ? Number((runs / oversCompleted).toFixed(2)) : 0;
  const projectedScore = balls > 0 ? Math.round((runs / balls) * TOTAL_BALLS) : 0;
  const progress = Number(Math.min(100, (balls / TOTAL_BALLS) * 100).toFixed(1));
  const insights = [];

  if (wickets === 0) insights.push("Excellent start: no wickets have fallen.");
  else if (wickets <= 3) insights.push("The batting side has a reasonable number of wickets available.");
  else if (wickets <= 6) insights.push("Wicket pressure is increasing. Building partnerships is important.");
  else insights.push("Heavy wicket pressure: the batting side has very few wickets remaining.");

  if (balls === 0) insights.push("The innings has just started. Scoring-rate analysis will improve after deliveries.");
  else if (runRate >= 10) insights.push("Outstanding scoring rate. The batting side is scoring rapidly.");
  else if (runRate >= 8) insights.push("Strong scoring rate. The batting side is maintaining good momentum.");
  else if (runRate >= 6) insights.push("Moderate scoring rate. There may be room to accelerate.");
  else insights.push("The scoring rate is relatively slow. The batting side may need more momentum.");

  if (wickets >= 7 && balls >= 60) insights.push("High-pressure phase: both wickets and deliveries are running out.");
  else if (wickets >= 5) insights.push("The batting side should balance aggression with wicket preservation.");

  if (balls >= TOTAL_BALLS) insights.push("The 20-over innings has reached its delivery limit.");
  else if (balls >= 90) insights.push("The final five overs are underway. This is an important scoring phase.");
  else if (balls >= 60) insights.push("The innings has crossed its halfway point.");
  else insights.push("There is still plenty of innings time remaining.");

  let assessment = "The innings is underway.";
  if (balls > 0 && runRate >= 9 && wickets <= 4) assessment = "The batting side has strong momentum.";
  else if (wickets >= 7) assessment = "The batting side is under significant wicket pressure.";
  else if (balls > 0 && runRate < 6) assessment = "The batting side may need to improve its scoring rate.";
  else if (balls > 0) assessment = "The innings is progressing at a steady pace.";

  return {
    score: `${runs}/${wickets}`,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    innings: match.innings,
    overs: getOvers(balls),
    runRate,
    projectedScore,
    totalOvers: TOTAL_OVERS,
    ballsRemaining,
    oversRemaining: Number(oversRemaining.toFixed(1)),
    wicketsRemaining,
    progress,
    assessment,
    insights
  };
}

app.get("/api/matches/:id/ai/insights", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    insights: generateMatchInsights(match)
  });
});

// =====================================
// AI COMMENTARY HISTORY
// =====================================

app.get("/api/matches/:id/ai/commentary", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  res.json({
    success: true,
    commentary: aiCommentary[match.id] || []
  });
});
// =====================================
// LOCAL AI CRICKET QUESTION ANSWER
// =====================================

function answerCricketQuestion(question, match) {
  const q = String(question || "").toLowerCase().trim();
  if (!q) return "Please ask a cricket question.";

  const analysis = generateMatchInsights(match);
  const isChase = Number(match.innings) === 2 && Number.isFinite(Number(match.target));

  if (/\b(current score|score now|how many runs|current runs|what is the score)\b/.test(q)) {
    return `Current score: ${match.battingTeam} are ${analysis.score} in ${analysis.overs} overs. ${analysis.wicketsRemaining} wickets remain.`;
  }
  if (q.includes("run rate") || /\brr\b/.test(q) || q.includes("scoring rate")) {
    return `The current run rate is ${analysis.runRate.toFixed(2)} runs per over.`;
  }
  if (q.includes("project") || q.includes("expected score") || q.includes("final score")) {
    return analysis.projectedScore > 0
      ? `At the current scoring rate of ${analysis.runRate.toFixed(2)}, the projected 20-over score is approximately ${analysis.projectedScore}. This is an estimate, not a guaranteed result.`
      : "There is not enough scoring data yet to calculate a meaningful projected score.";
  }
  if (q.includes("remaining over") || q.includes("overs left") || q.includes("balls left")) {
    return `${analysis.ballsRemaining} legal balls remain, equal to ${analysis.oversRemaining.toFixed(1)} overs in this 20-over innings.`;
  }
  if (q.includes("pressure") || q.includes("dominat") || q.includes("momentum") || q.includes("situation")) {
    return `${analysis.assessment} ${analysis.insights.join(" ")}`;
  }
  if (q.includes("wicket")) {
    return `${match.battingTeam} have lost ${match.wickets} wickets and have ${analysis.wicketsRemaining} wickets remaining.`;
  }
  if (q.includes("target") || q.includes("chase") || q.includes("required run")) {
    if (!isChase) return "No second-innings target is recorded. The current demo match is using a single-innings setup.";
    const needed = Math.max(0, Number(match.target) - Number(match.runs));
    const requiredRate = analysis.ballsRemaining > 0
      ? (needed / (analysis.ballsRemaining / 6)).toFixed(2)
      : "unavailable";
    return `${match.battingTeam} need ${needed} runs to reach the target of ${match.target}. Required run rate: ${requiredRate} runs per over.`;
  }
  if (q.includes("team") || q.includes("batting") || q.includes("bowling")) {
    return `${match.battingTeam} are batting against ${match.bowlingTeam}. Current score: ${analysis.score}.`;
  }
  if (q.includes("prediction") || q.includes("who will win") || q.includes("winner") || q.includes("win")) {
    return `A reliable winner prediction is not possible from the current demo data alone. ${analysis.assessment} Current score: ${analysis.score}; run rate: ${analysis.runRate.toFixed(2)}.`;
  }
  if (q.includes("six")) return "A six is scored when the ball crosses the boundary without bouncing inside the field of play.";
  if (q.includes("four")) return "A four is scored when the ball reaches or crosses the boundary after touching the ground inside the field of play.";
  if (q.includes("lbw")) return "LBW means Leg Before Wicket. A batter may be out if the ball hits their body instead of the bat and the conditions in the Laws of Cricket are satisfied.";
  if (q.includes("wide")) return "A wide is an illegal delivery that is too far from the batter to be hit normally. It adds an extra run and does not count as a legal ball in this server.";
  if (q.includes("no ball") || q.includes("no-ball")) return "A no-ball is an illegal delivery. It normally adds an extra run and does not count as a legal ball in this server.";

  return `I am Krikbuzz Local AI. I can explain the live score, run rate, projected score, remaining overs, wicket pressure, match situation and basic cricket rules. Current match: ${analysis.score} in ${analysis.overs} overs.`;
}

// =====================================
// AI ASK ROUTE
// =====================================

app.post("/api/matches/:id/ai/ask", (req, res) => {
  const match = getMatch(req.params.id);

  if (!match) {
    return res.status(404).json({
      success: false,
      message: "Match not found"
    });
  }

  const { question } = req.body;

  if (!question || typeof question !== "string") {
    return res.status(400).json({
      success: false,
      message: "Please provide a question"
    });
  }

  if (question.length > 500) {
    return res.status(400).json({
      success: false,
      message: "Question is too long"
    });
  }

  const answer = answerCricketQuestion(question, match);

  res.json({
    success: true,
    question,
    answer
  });
});

// =====================================
// SOCKET.IO CONNECTION
// =====================================

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Join match room
  socket.on("join-match", (matchId) => {
    const match = getMatch(matchId);

    if (!match) {
      socket.emit("error:message", {
        message: "Match not found"
      });

      return;
    }

    socket.join(matchId);

    socket.emit("match:state", getMatchSummary(match));

    socket.emit("match:replay", {
      balls: match.recentBalls,
      commentary: match.commentary
    });

    socket.emit("chat:replay", {
      messages: (chatMessages[matchId] || []).slice(-50)
    });

    socket.emit("ai:replay", {
      commentary: aiCommentary[matchId] || []
    });

    console.log(`Socket ${socket.id} joined ${matchId}`);
  });

  // Request score replay
  socket.on("match:replay", (matchId) => {
    const match = getMatch(matchId);

    if (!match) return;

    socket.emit("match:replay", {
      balls: match.recentBalls,
      commentary: match.commentary,
      score: getMatchSummary(match)
    });
  });

  // Request chat replay
  socket.on("chat:replay", (matchId) => {
    socket.emit("chat:replay", {
      messages: (chatMessages[matchId] || []).slice(-50)
    });
  });

  // Disconnect
  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

// =====================================
// SERVER START
// =====================================

app.get("/", (req, res) => {
  res.send("Krikbuzz Live Server is Running!");
});

server.listen(PORT, () => {
  console.log("----------------------------------");
  console.log("🏏 KRICKBUZZ LIVE SERVER STARTED");
  console.log(`🌐 http://localhost:${PORT}`);
  console.log(`❤️ Health: http://localhost:${PORT}/api/health`);
  console.log("----------------------------------");
});