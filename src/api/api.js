const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "http://localhost:8000";

/**
 * Sends the full conversation history to the backend and returns the assistant reply.
 * @param {Array} messages - Array of {role, content} objects
 * @returns {Object} - {role: "assistant", content: string}
 */
export const getAIMessage = async (messages) => {
  try {
    const response = await fetch(`${BACKEND_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages }),
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.detail || "Backend error");
    }

    const data = await response.json();
    return { role: "assistant", content: data.content };
  } catch (error) {
    console.error("Chat API error:", error);
    return {
      role: "assistant",
      content:
        "⚠️ Sorry, I'm having trouble connecting right now. Please make sure the backend server is running on port 8000, then try again.",
    };
  }
};