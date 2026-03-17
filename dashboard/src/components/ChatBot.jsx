import { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, X, Bot, User, Sparkles, Loader2 } from 'lucide-react';
import { api } from '../services/api';

const SUGGESTED_QUESTIONS = [
  'What is the current churn rate?',
  'Which persona needs the most attention?',
  'What are the top 3 churn risk factors?',
  'Give me a summary of all customer personas',
  'How does complaint rate correlate with churn?',
  'What strategies can reduce churn by 10%?',
];

export function ChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        "Hello! I'm **ChurnGuard AI** 🛡️\n\nI have access to your live business KPIs and customer persona data. Ask me anything about churn patterns, customer segments, or strategic recommendations.\n\nHere are some things you can ask me:",
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const sendMessage = async (text) => {
    const userMessage = text || input.trim();
    if (!userMessage || isLoading) return;

    setInput('');
    setError('');

    const newMessages = [...messages, { role: 'user', content: userMessage }];
    setMessages(newMessages);
    setIsLoading(true);

    try {
      // Build history (exclude the initial greeting)
      const history = newMessages
        .slice(1)
        .map((m) => ({ role: m.role, content: m.content }));

      const data = await api.sendChatMessage(userMessage, history);

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.reply },
      ]);
    } catch (err) {
      setError(err.message || 'Failed to get response');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `⚠️ **Error:** ${err.message || 'Something went wrong. Please try again.'}`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearChat = () => {
    setMessages([
      {
        role: 'assistant',
        content:
          "Chat cleared! I'm ready for new questions about your business KPIs and customer personas. 🔄",
      },
    ]);
    setError('');
  };

  // Simple markdown-ish rendering
  const renderContent = (content) => {
    const lines = content.split('\n');
    return lines.map((line, i) => {
      // Bold
      let html = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      // Inline code
      html = html.replace(/`(.*?)`/g, '<code>$1</code>');
      // Bullet points
      if (html.trim().startsWith('- ') || html.trim().startsWith('• ')) {
        html = `<span class="chat-bullet">${html}</span>`;
      }

      if (html.trim() === '') return <br key={i} />;
      return (
        <span key={i} dangerouslySetInnerHTML={{ __html: html }} />
      );
    });
  };

  return (
    <>
      {/* Floating trigger button */}
      {!isOpen && (
        <button
          className="chat-fab"
          onClick={() => setIsOpen(true)}
          id="chat-fab-trigger"
          title="Ask ChurnGuard AI"
        >
          <div className="chat-fab-icon">
            <Sparkles size={22} />
          </div>
          <span className="chat-fab-label">Ask AI</span>
          <div className="chat-fab-pulse" />
        </button>
      )}

      {/* Chat panel */}
      {isOpen && (
        <div className="chat-panel" id="chat-panel">
          {/* Header */}
          <div className="chat-header">
            <div className="chat-header-left">
              <div className="chat-header-avatar">
                <Bot size={20} />
              </div>
              <div>
                <h3>ChurnGuard AI</h3>
                <span className="chat-header-status">
                  <span className="chat-status-dot" />
                  Powered by NVIDIA NIM
                </span>
              </div>
            </div>
            <div className="chat-header-actions">
              <button
                className="chat-header-btn"
                onClick={clearChat}
                title="Clear chat"
              >
                Clear
              </button>
              <button
                className="chat-header-btn chat-close-btn"
                onClick={() => setIsOpen(false)}
                title="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="chat-messages">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`chat-message ${msg.role === 'user' ? 'chat-user' : 'chat-assistant'}`}
              >
                <div className="chat-message-avatar">
                  {msg.role === 'user' ? (
                    <User size={16} />
                  ) : (
                    <Bot size={16} />
                  )}
                </div>
                <div className="chat-message-content">
                  {renderContent(msg.content)}
                </div>
              </div>
            ))}

            {/* Suggested questions after initial greeting */}
            {messages.length === 1 && (
              <div className="chat-suggestions">
                {SUGGESTED_QUESTIONS.map((q, i) => (
                  <button
                    key={i}
                    className="chat-suggestion-chip"
                    onClick={() => sendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Loading indicator */}
            {isLoading && (
              <div className="chat-message chat-assistant">
                <div className="chat-message-avatar">
                  <Bot size={16} />
                </div>
                <div className="chat-message-content chat-typing">
                  <Loader2 size={16} className="chat-spinner" />
                  <span>Analyzing your data...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="chat-input-area">
            {error && !isLoading && (
              <div className="chat-error">{error}</div>
            )}
            <div className="chat-input-wrapper">
              <textarea
                ref={inputRef}
                className="chat-input"
                placeholder="Ask about KPIs, personas, churn..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                disabled={isLoading}
                id="chat-input-field"
              />
              <button
                className={`chat-send-btn ${input.trim() && !isLoading ? 'active' : ''}`}
                onClick={() => sendMessage()}
                disabled={!input.trim() || isLoading}
                id="chat-send-btn"
              >
                <Send size={18} />
              </button>
            </div>
            <div className="chat-footer-hint">
              Press Enter to send · Shift+Enter for new line
            </div>
          </div>
        </div>
      )}
    </>
  );
}
