import { useState, useEffect } from "react";
import "./App.css";

const API_BASE = "http://127.0.0.1:8000";

function App() {
  const [file, setFile] = useState(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [segments, setSegments] = useState([]);
  const [videoId, setVideoId] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [uploadMethod, setUploadMethod] = useState("file"); // "file" or "youtube"
  const [selectedClip, setSelectedClip] = useState(null);
  const [error, setError] = useState(null);
  const [backendConnected, setBackendConnected] = useState(null); // null = checking, true = connected, false = disconnected

  // Check backend connection on mount and retry on errors
  useEffect(() => {
    let mounted = true;
    
    const checkBackend = async () => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 second timeout
        
        const res = await fetch(`${API_BASE}/health`, {
          method: "GET",
          signal: controller.signal,
        });
        
        clearTimeout(timeoutId);
        
        if (mounted) {
          if (res.ok) {
            setBackendConnected(true);
          } else {
            setBackendConnected(false);
          }
        }
      } catch (error) {
        if (mounted) {
          setBackendConnected(false);
        }
      }
    };
    
    checkBackend();
    // Retry check every 5 seconds if disconnected
    const interval = setInterval(() => {
      checkBackend();
    }, 5000);
    
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  // ---------------- Upload Video ----------------
  const uploadVideo = async () => {
    if (!file) {
      alert("Please select a video file");
      return;
    }

    setLoading(true);
    setLoadingMessage("Uploading video...");
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`${API_BASE}/upload`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || `Server error: ${res.status} ${res.statusText}`);
      }

      setLoadingMessage("Transcribing audio...");
      const data = await res.json();
      setSegments(data.segments);
      setVideoId(data.video_id);
      setResults([]);
      setSelectedClip(null);
    } catch (error) {
      // Check if it's a network error (backend not running)
      if (error.name === "TypeError" && error.message.includes("fetch")) {
        setError("Cannot connect to backend server. Please ensure the backend is running on http://127.0.0.1:8000");
      } else {
        setError(`Upload Error: ${error.message}`);
      }
    } finally {
      setLoading(false);
      setLoadingMessage("");
    }
  };

  // ---------------- Upload YouTube Video ----------------
  const uploadYouTube = async () => {
    if (!youtubeUrl || (!youtubeUrl.includes("youtube.com") && !youtubeUrl.includes("youtu.be"))) {
      setError("Please enter a valid YouTube URL");
      return;
    }

    setLoading(true);
    setLoadingMessage("Downloading YouTube video...");
    setError(null);
    try {
      const formData = new FormData();
      formData.append("url", youtubeUrl);

      const res = await fetch(`${API_BASE}/youtube`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || `Server error: ${res.status} ${res.statusText}`);
      }

      setLoadingMessage("Transcribing audio...");
      const data = await res.json();
      setSegments(data.segments);
      setVideoId(data.video_id);
      setResults([]);
      setSelectedClip(null);
    } catch (error) {
      // Check if it's a network error (backend not running)
      if (error.name === "TypeError" && error.message.includes("fetch")) {
        setError("Cannot connect to backend server. Please ensure the backend is running on http://127.0.0.1:8000");
      } else {
        setError(`YouTube Error: ${error.message}`);
      }
    } finally {
      setLoading(false);
      setLoadingMessage("");
    }
  };

  // ---------------- Search Keyword ----------------
  const searchKeyword = async () => {
    if (!keyword || segments.length === 0) {
      alert("Upload a video and enter a keyword");
      return;
    }

    setLoading(true);
    setLoadingMessage("Searching transcript...");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          segments: segments,
          keyword: keyword,
          window: 7,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || `Server error: ${res.status} ${res.statusText}`);
      }

      const data = await res.json();
      setResults(data.matches);
      if (data.matches.length === 0) {
        setError(`No matches found for "${keyword}"`);
      }
    } catch (error) {
      // Check if it's a network error (backend not running)
      if (error.name === "TypeError" && error.message.includes("fetch")) {
        setError("Cannot connect to backend server. Please ensure the backend is running on http://127.0.0.1:8000");
      } else {
        setError(`Search Error: ${error.message}`);
      }
    } finally {
      setLoading(false);
      setLoadingMessage("");
    }
  };

  // ---------------- Generate Clip ----------------
  const generateClip = async (match) => {
    setLoading(true);
    setLoadingMessage("Generating video clip...");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/generate-clip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          video_id: videoId,
          start_time: match.clip_start,
          end_time: match.clip_end,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || errorData.error || `Server error: ${res.status} ${res.statusText}`);
      }

      const data = await res.json();
      setSelectedClip({
        ...match,
        clip_id: data.clip_id,
        video_url: `${API_BASE}${data.video_clip}`,
        audio_url: data.audio_clip ? `${API_BASE}${data.audio_clip}` : null,
      });
    } catch (error) {
      // Check if it's a network error (backend not running)
      if (error.name === "TypeError" && error.message.includes("fetch")) {
        setError("Cannot connect to backend server. Please ensure the backend is running on http://127.0.0.1:8000");
      } else {
        setError(`Clip Generation Error: ${error.message}`);
      }
    } finally {
      setLoading(false);
      setLoadingMessage("");
    }
  };

  // ---------------- Format Time ----------------
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="app-container">
      <div className="app-content">
        <h1 className="app-title">🎬 Video Transcription & Search Platform</h1>
        <p className="app-subtitle">
          Upload a video or provide a YouTube URL to transcribe and search for keywords
        </p>

        {/* Backend Connection Status - Only show warning, hide success */}
        {backendConnected === false && (
          <div className="connection-warning">
            <span className="warning-icon">⚠️</span>
            <span>Backend server is not connected. Please start the backend server on http://127.0.0.1:8000</span>
          </div>
        )}

        {/* Loading Indicator */}
        {loading && (
          <div className="loading-indicator">
            <div className="spinner"></div>
            <p>{loadingMessage || "Processing..."}</p>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="error-message" onClick={() => setError(null)}>
            <span className="error-close">×</span>
            {error}
          </div>
        )}

        {/* Upload Method Selection */}
        <div className="upload-method-selector">
          <button
            className={uploadMethod === "file" ? "active" : ""}
            onClick={() => setUploadMethod("file")}
          >
            <span>📁 Upload Video File</span>
          </button>
          <button
            className={uploadMethod === "youtube" ? "active" : ""}
            onClick={() => setUploadMethod("youtube")}
          >
            <span>🔴 YouTube URL</span>
          </button>
        </div>

        {/* Upload Section */}
        <div className="upload-section">
          {uploadMethod === "file" ? (
            <div className="upload-box">
              <input
                type="file"
                accept="video/*"
                onChange={(e) => setFile(e.target.files[0])}
                id="file-input"
                style={{ display: "none" }}
              />
              <label htmlFor="file-input" className="file-label">
                <span>{file ? `✓ ${file.name}` : "📁 Choose Video File"}</span>
              </label>
              <button
                onClick={uploadVideo}
                disabled={loading || !file}
                className="primary-button"
              >
                {loading ? "Processing..." : "Upload & Transcribe"}
              </button>
            </div>
          ) : (
            <div className="upload-box">
              <input
                type="text"
                placeholder="Enter YouTube URL (e.g., https://www.youtube.com/watch?v=...)"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                className="youtube-input"
              />
              <button
                onClick={uploadYouTube}
                disabled={loading || !youtubeUrl}
                className="primary-button"
              >
                {loading ? "Downloading & Processing..." : "Download & Transcribe"}
              </button>
            </div>
          )}
        </div>

        {/* Search Section */}
        {segments.length > 0 && (
          <div className="search-section">
            <h2>
              <span>🔍</span> Search Transcript
            </h2>
            <div className="search-box">
              <input
                type="text"
                placeholder="Enter keyword (e.g., vibrant)"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && searchKeyword()}
                className="search-input"
              />
              <button
                onClick={searchKeyword}
                disabled={loading || !keyword}
                className="primary-button"
              >
                {loading ? "Searching..." : "Search"}
              </button>
            </div>
          </div>
        )}

        {/* Results Section */}
        {results.length > 0 && (
          <div className="results-section">
            <h2>
              <span>📋</span> Search Results ({results.length} match{results.length !== 1 ? "es" : ""})
            </h2>
            {results.map((match, idx) => (
              <div key={idx} className="result-card">
                <div className="result-header">
                  <span className="result-time">
                    Found at: {formatTime(match.found_at)} | 
                    Clip: {formatTime(match.clip_start)} → {formatTime(match.clip_end)}
                  </span>
                  <button
                    onClick={() => generateClip(match)}
                    disabled={loading}
                    className="generate-button"
                  >
                    {loading ? "Generating..." : "Generate Clip"}
                  </button>
                </div>
                <p className="result-text">
                  <strong>Transcript:</strong> {match.text}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Selected Clip Display */}
        {selectedClip && (
          <div className="clip-section">
            <h2>
              <span>🎥</span> Generated Clip
            </h2>
            <div className="clip-card">
              <div className="clip-info">
                <p>
                  <strong>Keyword found at:</strong> {formatTime(selectedClip.found_at)}
                </p>
                <p>
                  <strong>Clip duration:</strong>{" "}
                  {formatTime(selectedClip.clip_start)} → {formatTime(selectedClip.clip_end)}
                </p>
                <p>
                  <strong>Transcript:</strong> {selectedClip.text}
                </p>
              </div>

              {/* Video Player */}
              <div className="media-player">
                <h3>📹 Video Clip</h3>
                <video controls className="video-player">
                  <source src={selectedClip.video_url} type="video/mp4" />
                  Your browser does not support the video tag.
                </video>
              </div>

              {/* Audio Player */}
              {selectedClip.audio_url && (
                <div className="media-player">
                  <h3>🔊 Audio Clip</h3>
                  <audio controls className="audio-player">
                    <source src={selectedClip.audio_url} type="audio/wav" />
                    Your browser does not support the audio tag.
                  </audio>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Transcript Preview */}
        {segments.length > 0 && results.length === 0 && (
          <div className="transcript-section">
            <h2>
              <span>📝</span> Full Transcript
            </h2>
            <div className="transcript-box">
              {segments.slice(0, 10).map((seg, idx) => (
                <p key={idx} className="transcript-item">
                  <span className="transcript-time">
                    [{formatTime(seg.start)}]
                  </span>{" "}
                  {seg.text}
                </p>
              ))}
              {segments.length > 10 && (
                <p className="transcript-more">
                  ... and {segments.length - 10} more segments. Search for keywords to find specific moments.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
