import React, { useState, useEffect } from "react";
import "./App.css";
import ChatWindow from "./components/ChatWindow";

function App() {
  const [conversations, setConversations] = useState(() => {
    const saved = localStorage.getItem("ps_conversations");
    if (saved) return JSON.parse(saved);
    const first = { id: Date.now(), title: "New Conversation", messages: [], createdAt: Date.now() };
    return [first];
  });

  const [activeId, setActiveId] = useState(() => {
    // Restore the last active conversation, not just the newest
    const savedActive = localStorage.getItem("ps_active_id");
    const saved = localStorage.getItem("ps_conversations");
    if (saved && savedActive) {
      const convos = JSON.parse(saved);
      const id = parseInt(savedActive, 10);
      // Only restore if the conversation still exists
      if (convos.find((c) => c.id === id)) return id;
    }
    if (saved) {
      const convos = JSON.parse(saved);
      return convos[0]?.id || Date.now();
    }
    return Date.now();
  });

  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Persist conversations and active conversation to localStorage
  useEffect(() => {
    localStorage.setItem("ps_conversations", JSON.stringify(conversations));
  }, [conversations]);

  useEffect(() => {
    localStorage.setItem("ps_active_id", String(activeId));
  }, [activeId]);

  const activeConversation = conversations.find((c) => c.id === activeId);
  const [isDragging, setIsDragging] = useState(false);
  const [droppedFile, setDroppedFile] = useState(null);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setDroppedFile({ file, previewUrl: URL.createObjectURL(file), base64Url: ev.target.result, type: file.type });
    };
    reader.readAsDataURL(file);
  };
  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false); };

  const createNewConversation = () => {
    const newConvo = {
      id: Date.now(),
      title: "New Conversation",
      messages: [],
      createdAt: Date.now(),
    };
    setConversations((prev) => [newConvo, ...prev]);
    setActiveId(newConvo.id);
  };

  const deleteConversation = (id, e) => {
    e.stopPropagation();
    const remaining = conversations.filter((c) => c.id !== id);
    if (remaining.length === 0) {
      const newConvo = {
        id: Date.now(),
        title: "New Conversation",
        messages: [],
        createdAt: Date.now(),
      };
      setConversations([newConvo]);
      setActiveId(newConvo.id);
    } else {
      setConversations(remaining);
      if (activeId === id) setActiveId(remaining[0].id);
    }
  };

  const updateConversation = (id, messages) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;

        // Auto-title: find first user message that has real text (not just an image/file)
        const firstUser = messages.find((m) => m.role === "user");
        let title = c.title;
        if (firstUser) {
          // Strip markdown image syntax and file attachment lines
          const cleaned = firstUser.content
            .replace(/!\[.*?\]\(.*?\)/g, "")   // remove ![alt](url)
            .replace(/📎.*$/gm, "")            // remove file attachment lines
            .trim();

          if (cleaned.length > 0) {
            // Use the cleaned text as title
            title = cleaned.slice(0, 40) + (cleaned.length > 40 ? "…" : "");
          } else {
            // Image-only message — use first assistant reply as title instead
            const firstAssistant = messages.find((m) => m.role === "assistant" && m.content !== c.messages[0]?.content);
            if (firstAssistant) {
              const assistantText = firstAssistant.content
                .replace(/[#*`]/g, "")
                .trim();
              title = assistantText.slice(0, 40) + (assistantText.length > 40 ? "…" : "");
            } else {
              title = "Image upload";
            }
          }
        }

        return { ...c, messages, title };
      })
    );
  };

  const formatDate = (ts) => {
    const d = new Date(ts);
    const now = new Date();
    const diffDays = Math.floor((now - d) / 86400000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return d.toLocaleDateString("en-US", { weekday: "long" });
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Group conversations by date
  const grouped = conversations.reduce((acc, c) => {
    const label = formatDate(c.createdAt);
    if (!acc[label]) acc[label] = [];
    acc[label].push(c);
    return acc;
  }, {});

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? "open" : "closed"}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <span className="logo-mark">PS</span>
            <span className="logo-text">PartSelect</span>
          </div>
          <button className="toggle-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? "←" : "→"}
          </button>
        </div>

        <button className="new-chat-btn" onClick={createNewConversation}>
          <span className="btn-icon">+</span>
          {sidebarOpen && <span>New Chat</span>}
        </button>

        <div className="convo-list">
          {Object.entries(grouped).map(([label, convos]) => (
            <div key={label} className="convo-group">
              {sidebarOpen && <div className="group-label">{label}</div>}
              {convos.map((c) => (
                <div
                  key={c.id}
                  className={`convo-item ${c.id === activeId ? "active" : ""}`}
                  onClick={() => setActiveId(c.id)}
                  title={c.title}
                >
                  <span className="convo-icon">💬</span>
                  {sidebarOpen && (
                    <>
                      <span className="convo-title">{c.title}</span>
                      <button
                        className="delete-btn"
                        onClick={(e) => deleteConversation(c.id, e)}
                        title="Delete"
                      >
                        ×
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>

        {sidebarOpen && (
          <div className="sidebar-footer">
            <div className="footer-badge">🔒 Refrigerator &amp; Dishwasher Parts</div>
          </div>
        )}
      </aside>

      {/* Main area */}
      <div
        className={`main-area${isDragging ? " dragging" : ""}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {isDragging && (
          <div className="drop-overlay">
            <span className="drop-icon">📎</span>
            Drop to attach
          </div>
        )}
        <div className="topbar">
          {!sidebarOpen && (
            <button className="toggle-btn-top" onClick={() => setSidebarOpen(true)}>☰</button>
          )}
          <div className="topbar-title">
            {activeConversation?.title || "New Conversation"}
          </div>
        </div>

        {activeConversation && (
          <ChatWindow
            key={activeId}
            conversationId={activeId}
            initialMessages={activeConversation.messages}
            onMessagesChange={(msgs) => updateConversation(activeId, msgs)}
            droppedFile={droppedFile}
            onDroppedFileConsumed={() => setDroppedFile(null)}
          />
        )}
      </div>
    </div>
  );
}

export default App;