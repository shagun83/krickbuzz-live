
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  Activity,
  MessageCircle,
  Trophy,
  Brain,
  Radio,
  ChevronRight,
  Lock,
  CheckCircle,
  RefreshCw,
  Medal,
  Sparkles,
  Send
} from "lucide-react";
import "./index.css";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";
const MATCH_ID = "demo";
const USER_ID = "fan1";
const USERNAME = "Fan";
const MAX_FEED_ITEMS = 20;

const INITIAL_MATCH = {
  runs: 0,
  wickets: 0,
  overs: "0.0",
  runRate: "0.00",
  status: "live"
};

const TABS = [
  { id: "Commentary", label: "Commentary", Icon: Radio },
  { id: "Predictions", label: "Predictions", Icon: Brain },
  { id: "Chat", label: "Chat", Icon: MessageCircle },
  { id: "Leaderboard", label: "Leaderboard", Icon: Trophy },
  { id: "AI", label: "AI Centre", Icon: Sparkles }
];

const BUCKETS = [
  { value: "0-5", label: "0–5", description: "Low scoring over" },
  { value: "6-10", label: "6–10", description: "Medium scoring over" },
  { value: "11+", label: "11+", description: "High scoring over" }
];

function formatRunRate(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function ballToMatch(ball) {
  return {
    runs: ball.totalRuns ?? 0,
    wickets: ball.wickets ?? 0,
    overs: ball.overs ?? "0.0",
    runRate: formatRunRate(ball.runRate),
    status: ball.inningsStatus ?? "live"
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState("Commentary");
  const [match, setMatch] = useState(INITIAL_MATCH);
  const [feed, setFeed] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [scoring, setScoring] = useState(false);
  const [wicketType, setWicketType] = useState("bowled");

  // M4 states
  const [predictionInfo, setPredictionInfo] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [selectedBucket, setSelectedBucket] = useState("");
  const [predictionLoading, setPredictionLoading] = useState(false);
  const [predictionMessage, setPredictionMessage] = useState("");
  const [predictionError, setPredictionError] = useState("");
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  // M5: Fan chat states
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatNotice, setChatNotice] = useState("");
  const chatEndRef = useRef(null);

  // M6: Local AI features
  const [aiInsights, setAiInsights] = useState(null);
  const [aiCommentary, setAiCommentary] = useState([]);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInsightsLoading, setAiInsightsLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  const lastSeqRef = useRef(0);

  const applyBalls = (incomingBalls) => {
    if (!Array.isArray(incomingBalls) || incomingBalls.length === 0) {
      return;
    }

    const sorted = [...incomingBalls].sort(
      (a, b) => (a.seq ?? 0) - (b.seq ?? 0)
    );

    const latest = sorted[sorted.length - 1];

    if (latest?.seq != null && latest.seq >= lastSeqRef.current) {
      lastSeqRef.current = latest.seq;
      setMatch(ballToMatch(latest));
    }

    setFeed((prev) => {
      const map = new Map();

      for (const item of prev) {
        if (item?.seq != null) map.set(item.seq, item);
      }

      for (const item of sorted) {
        if (item?.seq != null) map.set(item.seq, item);
      }

      return Array.from(map.values())
        .sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0))
        .slice(0, MAX_FEED_ITEMS);
    });
  };

  // M4: Load current prediction state
  const loadPredictionInfo = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/predictions?userId=${encodeURIComponent(USER_ID)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load predictions");
      }

      setPredictionInfo(data);

      if (data.userPrediction) {
        setSelectedBucket(data.userPrediction.bucket);
      } else {
        setSelectedBucket("");
      }

      setPredictionError("");
    } catch (error) {
      console.error("Prediction loading error:", error);
      setPredictionError(error.message);
    }
  };

  // M4: Load leaderboard
  const loadLeaderboard = async () => {
    try {
      setLeaderboardLoading(true);

      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/leaderboard`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load leaderboard");
      }

      setLeaderboard(data.leaderboard || []);
    } catch (error) {
      console.error("Leaderboard loading error:", error);
    } finally {
      setLeaderboardLoading(false);
    }
  };

  // M4: Submit fan prediction
  const submitPrediction = async () => {
    if (!selectedBucket || predictionLoading) return;

    setPredictionLoading(true);
    setPredictionMessage("");
    setPredictionError("");

    try {
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/predictions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: USER_ID,
            over: predictionInfo?.currentOver,
            bucket: selectedBucket
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Prediction submission failed");
      }

      setPredictionMessage("Your prediction has been submitted and locked!");
      await loadPredictionInfo();
      await loadLeaderboard();
    } catch (error) {
      setPredictionError(error.message);
      await loadPredictionInfo();
    } finally {
      setPredictionLoading(false);
    }
  };

  // M5: Merge chat messages without duplicates (socket + POST can both deliver one).
  const mergeChatMessages = (incomingMessages) => {
    if (!Array.isArray(incomingMessages) || incomingMessages.length === 0) return;

    setChatMessages((previous) => {
      const byId = new Map();
      for (const item of previous) {
        if (item?.id) byId.set(item.id, item);
      }
      for (const item of incomingMessages) {
        if (item?.id) byId.set(item.id, item);
      }
      return Array.from(byId.values())
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .slice(-50);
    });
  };

  // M5: Load the latest chat history from the backend.
  const loadChatHistory = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/chat`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not load chat history");
      }
      mergeChatMessages(data.messages || []);
      setChatError("");
    } catch (error) {
      console.error("Chat history loading error:", error);
      setChatError("Unable to load chat. Check your connection and try again.");
    }
  };

  // M5: Send a fan message.
  const sendChatMessage = async (event) => {
    event?.preventDefault();
    const cleanMessage = chatInput.trim();

    if (!cleanMessage || chatLoading) return;

    setChatLoading(true);
    setChatError("");
    setChatNotice("");

    try {
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: USER_ID,
            username: USERNAME,
            message: cleanMessage
          })
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Message failed (${response.status})`);
      }

      if (data.chatMessage) {
        mergeChatMessages([data.chatMessage]);
      }
      setChatInput("");
      setChatNotice("Message sent");
    } catch (error) {
      setChatError(error.message || "Could not send message. Please try again.");
    } finally {
      setChatLoading(false);
    }
  };

  // Keep the latest message visible while the Chat tab is open.
  useEffect(() => {
    if (activeTab === "Chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [chatMessages, activeTab]);

  // M6: Load local AI match insights
  const loadAIInsights = async () => {
    try {
      setAiInsightsLoading(true);
      setAiError("");
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/ai/insights`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not load AI insights");
      }
      setAiInsights(data.insights && typeof data.insights === "object" ? data.insights : null);
    } catch (error) {
      console.error("AI insights error:", error);
      setAiError(error.message || "Unable to load AI insights.");
    } finally {
      setAiInsightsLoading(false);
    }
  };

  // M6: Load generated AI commentary history
  const loadAICommentary = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/ai/commentary`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not load AI commentary");
      }
      setAiCommentary(Array.isArray(data.commentary) ? data.commentary : []);
    } catch (error) {
      console.error("AI commentary error:", error);
    }
  };

  // M6: Ask the local cricket AI a question
  const askKrikbuzzAI = async (event) => {
    event?.preventDefault();
    const question = aiQuestion.trim();
    if (!question || aiLoading) return;

    try {
      setAiLoading(true);
      setAiError("");
      setAiAnswer("");
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/ai/ask`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question })
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "AI request failed");
      }
      setAiAnswer(data.answer || "No answer received.");
    } catch (error) {
      console.error("Ask AI error:", error);
      setAiError(error.message || "Could not contact Krikbuzz AI.");
    } finally {
      setAiLoading(false);
    }
  };

  // Live match connection
  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    const syncBalls = async (since = 0) => {
      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/balls?since=${since}`,
        { signal: controller.signal }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (isCancelled) return;

      applyBalls(data.balls ?? []);

      if (data.currentScore) {
        const current = data.currentScore;

        setMatch((prev) => ({
          ...prev,
          runs: current.runs,
          wickets: current.wickets,
          overs: current.overs,
          runRate: formatRunRate(current.runRate),
          status: data.status ?? prev.status
        }));
      } else if (data.status) {
        setMatch((prev) => ({
          ...prev,
          status: data.status
        }));
      }
    };

    const socket = io(API_BASE, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000
    });

    socket.on("connect", () => {
      if (isCancelled) return;

      setConnectionStatus("live");

      socket.emit("join-match", {
        matchId: MATCH_ID,
        since: lastSeqRef.current
      });

      syncBalls(lastSeqRef.current).catch((error) => {
        if (error.name !== "AbortError") {
          console.error("Match sync failed:", error);
        }
      });
    });

    socket.on("disconnect", () => {
      if (!isCancelled) setConnectionStatus("reconnecting");
    });

    socket.on("connect_error", (error) => {
      if (!isCancelled) {
        console.error("Socket connection error:", error.message);
        setConnectionStatus("offline");
      }
    });

    socket.on("ball", (ball) => {
      if (!isCancelled) {
        applyBalls([ball]);
        loadPredictionInfo();
        loadAIInsights();
      }
    });

    socket.on("match:replay", (data) => {
      if (isCancelled) return;

      applyBalls(data.balls ?? []);

      if (data.currentScore) {
        const current = data.currentScore;

        setMatch((prev) => ({
          ...prev,
          runs: current.runs,
          wickets: current.wickets,
          overs: current.overs,
          runRate: formatRunRate(current.runRate),
          status: data.status ?? prev.status
        }));
      }

      loadPredictionInfo();
      loadLeaderboard();

      console.log(
        "Missed deliveries recovered:",
        data.balls?.length ?? 0
      );
    });

    socket.on("over:result", () => {
      loadPredictionInfo();
      loadLeaderboard();
    });

    // M6: Receive local AI commentary and replay.
    socket.on("ai:commentary", (item) => {
      if (!isCancelled && item) {
        setAiCommentary((previous) => [item, ...previous].slice(0, 30));
      }
    });

    socket.on("ai:replay", (data) => {
      if (!isCancelled) {
        const items = data?.commentary || data?.messages || [];
        if (Array.isArray(items)) setAiCommentary(items.slice(-30).reverse());
      }
    });

    // M5: Receive live chat messages and recent chat replay.
    socket.on("chat:new", (chatMessage) => {
      if (!isCancelled) mergeChatMessages([chatMessage]);
    });

    socket.on("chat:replay", (data) => {
      if (!isCancelled) mergeChatMessages(data.messages || []);
    });

    socket.on("match:error", (data) => {
      console.error("Match connection error:", data.error);
    });

    syncBalls(0).catch((error) => {
      if (error.name !== "AbortError" && !isCancelled) {
        console.error("Backend connection failed:", error);
        setConnectionStatus("offline");
      }
    });

    loadPredictionInfo();
    loadLeaderboard();
    loadChatHistory();
    loadAIInsights();
    loadAICommentary();

    return () => {
      isCancelled = true;
      controller.abort();

      socket.off("connect");
      socket.off("disconnect");
      socket.off("connect_error");
      socket.off("ball");
      socket.off("match:replay");
      socket.off("over:result");
      socket.off("chat:new");
      socket.off("chat:replay");
      socket.off("ai:commentary");
      socket.off("ai:replay");
      socket.off("match:error");

      socket.disconnect();
    };
  }, []);

  // Admin scoring
  const addDelivery = async (
    runs = 0,
    extraType = "none",
    isWicket = false,
    selectedWicketType = null
  ) => {
    if (scoring || match.status === "completed") return;

    try {
      setScoring(true);

      const response = await fetch(
        `${API_BASE}/api/matches/${MATCH_ID}/deliveries`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            runs,
            extraType,
            isWicket,
            wicketType: isWicket ? selectedWicketType : null
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Scoring failed");
      }

      console.log("Delivery added:", data.ball);
    } catch (error) {
      console.error("Scoring error:", error);
      alert(error.message);
    } finally {
      setScoring(false);
    }
  };

  const inningsCompleted = match.status === "completed";

  const predictionLocked =
    !predictionInfo ||
    predictionInfo.overStarted ||
    Boolean(predictionInfo.userPrediction) ||
    inningsCompleted;

  const myPrediction = predictionInfo?.userPrediction;

  return (
    <div className="app">
      <nav className="navbar">
        <div className="logo">
          KRICKBUZZ <span>LIVE</span>
        </div>

        <div className="nav-status">
          <span className={`live-dot ${connectionStatus}`}></span>
          {connectionStatus === "live"
            ? "LIVE MATCH CENTRE"
            : connectionStatus === "reconnecting"
              ? "RECONNECTING..."
              : connectionStatus.toUpperCase()}
        </div>
      </nav>

      <main className="container">
        <div className="welcome">
          <div>
            <p className="tagline">WELCOME TO KRICKBUZZ</p>
            <h1>Cricket lives here.</h1>
            <p>Every ball. Every moment. Every fan.</p>
          </div>
        </div>

        <section className="match-card">
          <div className="match-heading">
            <span>INTERNATIONAL T20 · DEMO MATCH</span>
            <span className="live-badge">
              ● {inningsCompleted ? "COMPLETED" : "LIVE"}
            </span>
          </div>

          <div className="teams">
            <div className="team">
              <div className="flag">🇮🇳</div>
              <h2>IND</h2>
              <p>India</p>
            </div>

            <div className="score">
              <h1>{match.runs}/{match.wickets}</h1>
              <p>{match.overs} Overs</p>
              <span>CRR: {match.runRate}</span>
            </div>

            <div className="team">
              <div className="flag">🇦🇺</div>
              <h2>AUS</h2>
              <p>Australia</p>
            </div>
          </div>

          <div className={`innings-status ${inningsCompleted ? "completed" : ""}`}>
            {inningsCompleted ? "INNINGS COMPLETED" : "🟢 INNINGS LIVE"}
          </div>

          <div className="match-footer">
            Live demo match · Updating automatically
          </div>
        </section>

        {/* Admin scoring panel */}
        <section className="admin-panel">
          <div className="section-title">
            <h2>Admin Scoring Panel</h2>
            <span>CONTROL MATCH</span>
          </div>

          <p className="admin-description">
            Select the result of the latest delivery.
          </p>

          {inningsCompleted ? (
            <p className="innings-completed-message">
              This innings has finished. Scoring is disabled.
            </p>
          ) : (
            <>
              <div className="scoring-buttons">
                {[0, 1, 2, 3, 4, 6].map((runs) => (
                  <button
                    type="button"
                    key={runs}
                    disabled={scoring}
                    onClick={() => addDelivery(runs)}
                  >
                    {runs}
                  </button>
                ))}
              </div>

              <div className="scoring-buttons extras">
                <button
                  type="button"
                  disabled={scoring}
                  onClick={() => addDelivery(0, "wide")}
                >
                  WIDE
                </button>

                <button
                  type="button"
                  disabled={scoring}
                  onClick={() => addDelivery(0, "no-ball")}
                >
                  NO BALL
                </button>
              </div>

              <div className="wicket-controls">
                <label htmlFor="wicket-type">Select wicket type</label>

                <select
                  id="wicket-type"
                  value={wicketType}
                  onChange={(event) => setWicketType(event.target.value)}
                  disabled={scoring}
                >
                  <option value="bowled">Bowled</option>
                  <option value="caught">Caught</option>
                  <option value="lbw">LBW</option>
                  <option value="run out">Run Out</option>
                </select>

                <button
                  type="button"
                  className="wicket-button"
                  disabled={scoring}
                  onClick={() => addDelivery(0, "none", true, wicketType)}
                >
                  WICKET
                </button>
              </div>
            </>
          )}

          {scoring && <p>Updating score...</p>}
        </section>

        {/* Commentary */}
        {activeTab === "Commentary" && (
          <>
            <div className="section-title">
              <h2>Ball-by-ball commentary</h2>
              <span><Activity size={14} /> LIVE FEED</span>
            </div>

            <div className="panel">
              {feed.length === 0 ? (
                <p>Waiting for deliveries...</p>
              ) : (
                feed.map((ball) => (
                  <div className="delivery" key={ball.seq}>
                    <strong className={ball.isWicket ? "wicket-text" : ""}>
                      {ball.commentary || `${ball.runs ?? 0} RUNS`}
                    </strong>
                    <span>
                      {ball.overs} overs · Score {ball.totalRuns}/{ball.wickets}
                      {ball.extraType !== "none" &&
                        ` · ${ball.extraType.toUpperCase()}`}
                    </span>
                  </div>
                ))
              )}
            </div>

            <section className="scorecard">
              <div className="section-title">
                <h2>Ball-by-Ball Scorecard</h2>
                <span>{feed.length} DELIVERIES</span>
              </div>

              {feed.length === 0 ? (
                <p>No deliveries recorded yet.</p>
              ) : (
                <div className="scorecard-list">
                  {feed.map((ball) => (
                    <div className="scorecard-row" key={ball.seq}>
                      <span className="ball-number">#{ball.seq}</span>
                      <span>{ball.overs}</span>
                      <strong className={ball.isWicket ? "wicket-text" : ""}>
                        {ball.isWicket
                          ? `WICKET - ${ball.wicketType}`
                          : ball.extraType !== "none"
                            ? `${ball.extraType.toUpperCase()} (+${ball.extras})`
                            : `${ball.runs} run${ball.runs === 1 ? "" : "s"}`}
                      </strong>
                      <span className="scorecard-total">
                        {ball.totalRuns}/{ball.wickets}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <p className="scorecard-note">
                Latest delivery appears first. Showing up to 20 deliveries.
              </p>
            </section>
          </>
        )}

        {/* M4 Prediction screen */}
        {activeTab === "Predictions" && (
          <section className="prediction-panel">
            <div className="section-title">
              <h2><Brain size={21} /> Fan Predictions</h2>
              <span>MAKE YOUR CALL</span>
            </div>

            <div className="prediction-heading">
              <div>
                <p className="prediction-eyebrow">PREDICT THE NEXT OVER</p>
                <h2>Over {predictionInfo?.currentOver ?? "—"}</h2>
                <p>How many runs will India score in this over?</p>
              </div>
              <div className="prediction-icon">
                <Brain size={30} />
              </div>
            </div>

            <div className="points-rules">
              <div>
                <strong>10 PTS</strong>
                <span>Exact bucket</span>
              </div>
              <div>
                <strong>3 PTS</strong>
                <span>Adjacent bucket</span>
              </div>
              <div>
                <strong>0 PTS</strong>
                <span>Wrong answer</span>
              </div>
            </div>

            <h3 className="choose-heading">Choose your prediction</h3>

            <div className="prediction-options">
              {BUCKETS.map((bucket) => (
                <button
                  type="button"
                  key={bucket.value}
                  className={`prediction-option ${
                    selectedBucket === bucket.value ? "selected" : ""
                  }`}
                  disabled={predictionLocked || predictionLoading}
                  onClick={() => {
                    setSelectedBucket(bucket.value);
                    setPredictionMessage("");
                    setPredictionError("");
                  }}
                >
                  <span className="prediction-range">{bucket.label}</span>
                  <span className="prediction-description">
                    {bucket.description}
                  </span>
                  {selectedBucket === bucket.value && (
                    <CheckCircle size={19} className="selected-check" />
                  )}
                </button>
              ))}
            </div>

            {myPrediction ? (
              <div className="prediction-status success">
                <Lock size={19} />
                <div>
                  <strong>Your prediction is locked</strong>
                  <p>You selected {myPrediction.bucket} runs.</p>
                  <p>Status: {myPrediction.status}</p>
                  {myPrediction.status === "settled" && (
                    <p>
                      Actual bucket: {myPrediction.actualBucket} ·
                      Earned points: {myPrediction.points}
                    </p>
                  )}
                </div>
              </div>
            ) : predictionInfo?.overStarted ? (
              <div className="prediction-status warning">
                <Lock size={19} />
                <div>
                  <strong>Predictions are closed</strong>
                  <p>This over has already started.</p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="submit-prediction"
                disabled={!selectedBucket || predictionLoading || !predictionInfo}
                onClick={submitPrediction}
              >
                {predictionLoading ? "Submitting..." : "Submit Prediction"}
              </button>
            )}

            {predictionMessage && (
              <p className="prediction-success-message">
                <CheckCircle size={16} /> {predictionMessage}
              </p>
            )}

            {predictionError && (
              <p className="prediction-error-message">
                {predictionError}
              </p>
            )}

            <div className="prediction-note">
              <Lock size={15} />
              One prediction per fan per over. Predictions lock when the first
              delivery begins.
            </div>

            <button
              type="button"
              className="refresh-button"
              onClick={loadPredictionInfo}
            >
              <RefreshCw size={15} /> Refresh prediction status
            </button>
          </section>
        )}

        {/* M5: Fan Chat */}
        {activeTab === "Chat" && (
          <section className="chat-panel">
            <div className="chat-heading">
              <div>
                <p className="chat-eyebrow">KRICKBUZZ COMMUNITY</p>
                <h2><MessageCircle size={21} /> Fan Chat</h2>
                <p>Share your match reactions with other fans.</p>
              </div>
              <span className={`chat-live-status ${connectionStatus === "live" ? "online" : "offline"}`}>
                {connectionStatus === "live" ? "LIVE" : "RECONNECTING"}
              </span>
            </div>

            <div className="chat-message-list" aria-live="polite" aria-label="Fan chat messages">
              {chatMessages.length === 0 ? (
                <div className="chat-empty">
                  <MessageCircle size={30} />
                  <strong>No messages yet</strong>
                  <span>Be the first fan to start the conversation!</span>
                </div>
              ) : (
                chatMessages.map((item) => (
                  <article
                    className={`chat-message ${item.userId === USER_ID ? "own-message" : ""}`}
                    key={item.id}
                  >
                    <div className="chat-message-meta">
                      <strong>{item.username}</strong>
                      <time dateTime={item.createdAt}>
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit"
                            })
                          : ""}
                      </time>
                    </div>
                    <p>{item.message}</p>
                  </article>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            <form className="chat-compose" onSubmit={sendChatMessage}>
              <label className="chat-input-label" htmlFor="fan-chat-message">
                Message as {USERNAME}
              </label>
              <div className="chat-compose-row">
                <input
                  id="fan-chat-message"
                  type="text"
                  value={chatInput}
                  maxLength={300}
                  placeholder="Type your cricket message..."
                  onChange={(event) => {
                    setChatInput(event.target.value);
                    setChatError("");
                    setChatNotice("");
                  }}
                  disabled={chatLoading}
                />
                <button
                  type="submit"
                  className="chat-send-button"
                  disabled={!chatInput.trim() || chatLoading}
                >
                  {chatLoading ? "Sending..." : "Send"}
                </button>
              </div>
              <div className="chat-compose-footer">
                <span>Maximum 300 characters · 5 messages per 10 seconds</span>
                <span>{chatInput.length}/300</span>
              </div>
              {chatError && <p className="chat-error" role="alert">{chatError}</p>}
              {chatNotice && <p className="chat-success" role="status">{chatNotice}</p>}
            </form>

            <button
              type="button"
              className="refresh-button chat-refresh"
              onClick={loadChatHistory}
            >
              <RefreshCw size={15} /> Refresh chat history
            </button>
          </section>
        )}

        {/* M4 Leaderboard */}
        {activeTab === "Leaderboard" && (
          <section className="leaderboard-panel">
            <div className="section-title">
              <h2><Trophy size={21} /> Fan Leaderboard</h2>
              <button
                type="button"
                className="refresh-button"
                onClick={loadLeaderboard}
              >
                <RefreshCw size={15} /> Refresh
              </button>
            </div>

            <div className="leaderboard-summary">
              <Medal size={28} />
              <div>
                <strong>Match points table</strong>
                <p>Earn points with accurate over predictions.</p>
              </div>
            </div>

            {leaderboardLoading ? (
              <p className="empty-state">Loading leaderboard...</p>
            ) : leaderboard.length === 0 ? (
              <p className="empty-state">
                No points yet. Make a prediction to join the leaderboard!
              </p>
            ) : (
              <div className="leaderboard-list">
                {leaderboard.map((player, index) => (
                  <div
                    className={`leaderboard-row ${
                      player.userId === USER_ID ? "my-rank" : ""
                    }`}
                    key={player.userId}
                  >
                    <div className="leaderboard-rank">#{index + 1}</div>
                    <div className="leaderboard-player">
                      <strong>
                        {player.userId}
                        {player.userId === USER_ID ? " (You)" : ""}
                      </strong>
                      <span>
                        {player.correct} exact · {player.predictions} predictions
                      </span>
                    </div>
                    <strong className="leaderboard-points">
                      {player.points} pts
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* M6: Krikbuzz AI Centre */}
        {activeTab === "AI" && (
          <section className="ai-panel">
            <div className="ai-heading">
              <div>
                <p className="ai-eyebrow">LOCAL MATCH INTELLIGENCE</p>
                <h2><Sparkles size={21} /> Krikbuzz AI Centre</h2>
                <p>Live match analysis, cricket Q&A and automatic commentary.</p>
              </div>
              <button
                type="button"
                className="refresh-button"
                onClick={() => {
                  loadAIInsights();
                  loadAICommentary();
                }}
                disabled={aiInsightsLoading}
              >
                <RefreshCw size={15} /> Refresh
              </button>
            </div>

            <div className="ai-section">
              <div className="ai-section-title">
                <h3>Advanced Match Insights</h3>
                <span>20-OVER ESTIMATE</span>
              </div>

              {aiInsightsLoading ? (
                <p className="ai-empty">Analysing the match...</p>
              ) : aiInsights ? (
                <>
                  <div className="ai-stat-grid">
                    <div className="ai-stat-card">
                      <span>Current score</span>
                      <strong>{aiInsights.score ?? `${match.runs}/${match.wickets}`}</strong>
                      <small>{aiInsights.overs ?? match.overs} overs</small>
                    </div>
                    <div className="ai-stat-card">
                      <span>Run rate</span>
                      <strong>{Number(aiInsights.runRate ?? match.runRate).toFixed(2)}</strong>
                      <small>Runs per over</small>
                    </div>
                    <div className="ai-stat-card">
                      <span>Projected score</span>
                      <strong>{aiInsights.projectedScore ?? "—"}</strong>
                      <small>At current run rate</small>
                    </div>
                    <div className="ai-stat-card">
                      <span>Overs remaining</span>
                      <strong>{Number(aiInsights.oversRemaining ?? 0).toFixed(1)}</strong>
                      <small>{aiInsights.ballsRemaining ?? 0} legal balls</small>
                    </div>
                    <div className="ai-stat-card">
                      <span>Wickets remaining</span>
                      <strong>{aiInsights.wicketsRemaining ?? "—"}</strong>
                      <small>Out of 10</small>
                    </div>
                    <div className="ai-stat-card">
                      <span>Innings progress</span>
                      <strong>{aiInsights.progress ?? 0}%</strong>
                      <small>Of 20 overs</small>
                    </div>
                  </div>

                  {aiInsights.assessment && (
                    <div className="ai-assessment">
                      <strong>Match assessment</strong>
                      <p>{aiInsights.assessment}</p>
                    </div>
                  )}

                  {Array.isArray(aiInsights.insights) && aiInsights.insights.length > 0 && (
                    <div className="ai-insight-list">
                      {aiInsights.insights.map((item, index) => (
                        <div className="ai-insight-item" key={index}>
                          <CheckCircle size={16} />
                          <span>{typeof item === "string" ? item : (item.description || item.message || item.title || "Match insight")}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="ai-empty">No insights available yet. Refresh after a few deliveries.</p>
              )}
            </div>

            <div className="ai-section">
              <h3>Ask Krikbuzz AI</h3>
              <p className="ai-help-text">Ask about the score, run rate, projected score, wickets or cricket rules.</p>
              <form className="ai-ask-form" onSubmit={askKrikbuzzAI}>
                <input
                  type="text"
                  value={aiQuestion}
                  maxLength={300}
                  placeholder="e.g. What is the projected score?"
                  onChange={(event) => {
                    setAiQuestion(event.target.value);
                    setAiError("");
                  }}
                />
                <button type="submit" disabled={!aiQuestion.trim() || aiLoading}>
                  <Send size={15} /> {aiLoading ? "Thinking..." : "Ask AI"}
                </button>
              </form>
              {aiAnswer && (
                <div className="ai-answer" aria-live="polite">
                  <strong><Sparkles size={15} /> AI Answer</strong>
                  <p>{aiAnswer}</p>
                </div>
              )}
              {aiError && <p className="ai-error" role="alert">{aiError}</p>}
            </div>

            <div className="ai-section">
              <div className="ai-section-title">
                <h3>Automatic AI Commentary</h3>
                <span>{aiCommentary.length} UPDATES</span>
              </div>
              {aiCommentary.length > 0 ? (
                <div className="ai-commentary-list">
                  {aiCommentary.slice(0, 10).map((item, index) => (
                    <article className="ai-commentary-item" key={item.id || item.seq || index}>
                      <span className="ai-commentary-dot" />
                      <div>
                        <strong>{item.commentary || item.message || item.text || String(item)}</strong>
                        {item.overs && <small>{item.overs} overs</small>}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="ai-empty">No AI commentary yet. It will appear after a delivery is recorded.</p>
              )}
            </div>

            <p className="ai-disclaimer">
              Krikbuzz Local AI uses built-in cricket rules and match statistics. Projected scores are estimates, not predictions of the final result.
            </p>
          </section>
        )}

        {/* Match centre */}
        <div className="section-title">
          <h2>Match Centre</h2>
          <span>EXPLORE LIVE ACTION</span>
        </div>

        <div className="feature-grid">
          {[
            { title: "Live Commentary", tab: "Commentary", Icon: Radio },
            { title: "Fan Predictions", tab: "Predictions", Icon: Brain },
            { title: "Leaderboard", tab: "Leaderboard", Icon: Trophy },
            { title: "Fan Chat", tab: "Chat", Icon: MessageCircle },
            { title: "Krikbuzz AI", tab: "AI", Icon: Sparkles }
          ].map(({ title, tab, Icon }) => (
            <button
              type="button"
              className="feature-card"
              key={title}
              onClick={() => setActiveTab(tab)}
            >
              <Icon size={18} />
              <h3>{title}</h3>
              <p>
                {activeTab === tab ? "Viewing now" : "Open section"}{" "}
                <ChevronRight size={14} />
              </p>
            </button>
          ))}
        </div>

        <div className="bottom-nav">
          {TABS.map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              className={activeTab === id ? "active" : ""}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
