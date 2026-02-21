import React, { useState, useEffect, useRef } from "react";
import "./ChatWindow.css";
import { getAIMessage } from "../api/api";
import { marked } from "marked";

const API_BASE = "http://localhost:8000";

const SUGGESTED_QUESTIONS = [
  "🧊 My Whirlpool ice maker isn't working",
  "🔍 Look up part PS11752778",
  "✅ Is a part compatible with my model?",
  "🚿 My dishwasher isn't draining",
];

const DEFAULT_MESSAGE = {
  role: "assistant",
  content:
    "👋 Hi! I'm the **PartSelect Parts Assistant**.\n\nI can help you with refrigerator and dishwasher parts — finding the right part, checking compatibility, installation guides, and troubleshooting.\n\nHow can I help you today?",
};

function TypingIndicator() {
  return (
    <div className="assistant-message-container">
      <div className="message assistant-message typing-indicator">
        <span></span><span></span><span></span>
      </div>
    </div>
  );
}

function ChatWindow({ conversationId, initialMessages, onMessagesChange, droppedFile, onDroppedFileConsumed }) {
  const [messages, setMessages] = useState(() =>
    initialMessages && initialMessages.length > 0 ? initialMessages : [DEFAULT_MESSAGE]
  );
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(
    !initialMessages || initialMessages.length === 0
  );
  const [followups, setFollowups] = useState([]);
  const [attachment, setAttachment] = useState(null); // {file, previewUrl, type}
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, [conversationId]);

  // Consume dropped file from parent (App.js drop zone)
  useEffect(() => {
    if (droppedFile) {
      setAttachment(droppedFile);
      onDroppedFileConsumed();
      inputRef.current?.focus();
    }
  }, [droppedFile]);
  useEffect(() => { onMessagesChange(messages); }, [messages]);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Cleanup preview URL on unmount
  useEffect(() => {
    return () => { if (attachment?.previewUrl) URL.revokeObjectURL(attachment.previewUrl); };
  }, [attachment]);

  const generateFollowups = async (conversation) => {
    try {
      const res = await fetch(`${API_BASE}/followups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: conversation.filter(m => m.role === "user" || m.role === "assistant") }),
      });
      const data = await res.json();
      if (data.suggestions?.length) setFollowups(data.suggestions.slice(0, 3));
    } catch {
      setFollowups([]);
    }
  };

  const handleSend = async (text) => {
    const messageText = text !== undefined ? text : input;
    if ((!messageText.trim() && !attachment) || isLoading) return;

    setShowSuggestions(false);
    setFollowups([]);
    setInput("");
    setAttachment(null);
    setIsLoading(true);

    let reply;

    if (attachment) {
      // Build preview content for local display — use base64 so it persists across sessions
      const previewContent = attachment.type.startsWith("image/")
        ? `![${attachment.file.name}](${attachment.base64Url || attachment.previewUrl})\n\n${messageText}`
        : `📎 ${attachment.file.name}\n\n${messageText}`;

      const newUserMessage = { role: "user", content: previewContent };
      const updatedMessages = [...messages, newUserMessage];
      setMessages(updatedMessages);

      // Send to backend via multipart
      const formData = new FormData();
      formData.append("file", attachment.file);
      formData.append("message", messageText || "What do you see in this file?");
      const historyForApi = messages
        .filter(m => m.role === "user" || m.role === "assistant")
        .map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : "[attachment]" }));
      formData.append("history", JSON.stringify(historyForApi));

      try {
        const res = await fetch(`${API_BASE}/chat-with-file`, { method: "POST", body: formData });
        const data = await res.json();
        reply = data;
      } catch (e) {
        reply = { role: "assistant", content: "Sorry, I had trouble processing your file. Please try again." };
      }

      const finalMessages = [...updatedMessages, reply];
      setMessages(finalMessages);
      generateFollowups(finalMessages);

    } else {
      const newUserMessage = { role: "user", content: messageText };
      const updatedMessages = [...messages, newUserMessage];
      setMessages(updatedMessages);

      const apiMessages = updatedMessages.filter(m => m.role === "user" || m.role === "assistant");
      reply = await getAIMessage(apiMessages);
      const finalMessages = [...updatedMessages, reply];
      setMessages(finalMessages);
      generateFollowups(finalMessages);
    }

    setIsLoading(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);

    // Also read as base64 so we can persist the image in the message history
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64Url = ev.target.result; // data:image/jpeg;base64,...
      setAttachment({ file, previewUrl, base64Url, type: file.type });
    };
    reader.readAsDataURL(file);

    inputRef.current?.focus();
    e.target.value = "";
  };

  const handleSuggestionClick = (suggestion) => {
    const clean = suggestion.replace(/^[\u{1F300}-\u{1FAFF}\s]+/gu, "").trim();
    handleSend(clean);
  };

  const renderMessage = (content) => {
    if (!content || typeof content !== "string") return null;
    const renderer = new marked.Renderer();
    renderer.link = (href, title, text) =>
      `<a href="${href}" target="_blank" rel="noopener noreferrer"${title ? ` title="${title}"` : ""}>${text}</a>`;
    renderer.heading = (text, level) => {
      if (level === 1) return `<h1>${text}</h1>`;
      if (level === 2) return `<div class="msg-section"><h2>${text}</h2>`;
      if (level === 3) return `<h3>${text}</h3>`;
      return `<h${level}>${text}</h${level}>`;
    };
    // Render images in messages (for attachment previews)
    renderer.image = (href, title, text) =>
      `<img src="${href}" alt="${text}" class="msg-image" />`;

    const html = marked(content, { breaks: true, renderer });
    const closed = html.replace(/<div class="msg-section">(?=.*<div class="msg-section">)/gs,
      (match) => match + "</div>");
    return <div dangerouslySetInnerHTML={{ __html: closed }} />;
  };

  return (
    <div className="messages-container">
      {messages.map((message, index) => (
        <div key={index} className={`${message.role}-message-container`}>
          {message.role === "assistant" && <div className="assistant-avatar">PS</div>}
          <div className={`message ${message.role}-message`}>
            {renderMessage(message.content)}
          </div>
        </div>
      ))}

      {isLoading && <TypingIndicator />}

      {showSuggestions && !isLoading && (
        <div className="suggestions-container">
          {SUGGESTED_QUESTIONS.map((q, i) => (
            <button key={i} className="suggestion-chip" onClick={() => handleSuggestionClick(q)}>
              {q}
            </button>
          ))}
        </div>
      )}

      <div ref={messagesEndRef} />

      <div className="input-area">
        <div className="input-area-inner">
          {followups.length > 0 && !isLoading && (
            <div className="followup-chips">
              {followups.map((q, i) => (
                <button key={i} className="followup-chip" onClick={() => handleSend(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Attachment preview */}
          {attachment && (
            <div className="attachment-preview">
              {attachment.type.startsWith("image/") ? (
                <img src={attachment.previewUrl} alt="attachment" className="attachment-thumb" />
              ) : (
                <div className="attachment-file">📎 {attachment.file.name}</div>
              )}
              <button className="attachment-remove" onClick={() => setAttachment(null)}>×</button>
            </div>
          )}

          <div className="input-row">
            <input type="file" ref={fileInputRef} style={{ display: "none" }}
              accept="image/*,.pdf,.txt" onChange={handleFileSelect} />
            <button className="attach-btn" onClick={() => fileInputRef.current?.click()}
              title="Attach image or file" disabled={isLoading}>
              +
            </button>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={attachment ? "Add a message about this file..." : "Ask about a part, model compatibility, or repair..."}
              disabled={isLoading}
              onKeyPress={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { handleSend(input); e.preventDefault(); }
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChatWindow;