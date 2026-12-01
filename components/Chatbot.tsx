
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Send, Bot, User, Sparkles, Loader2 } from 'lucide-react';
import { useContent } from '../context/ContentContext';
import { askChatbot, ChatbotHistoryItem } from '../services/ChatbotService';

interface ChatMessage extends ChatbotHistoryItem {
  id: string;
}

const QUICK_PROMPTS = [
  '🌿 Products for Immunity',
  '🍄 What is Ganoderma?',
  '🏭 Factory & Certifications',
  '🤝 How to register as a Vendor?',
];

const ROUTE_PATTERN = /(\/(?:vendor\/register|vendor\/rfqs|products\/?|nutra-products|quality|certificates|divisions|careers|contact|future|about|team)\b)/g;

/**
 * Renders bot text with clickable in-app route links so users can jump straight to pages.
 */
function renderMessageContent(text: string, onNavigate: (path: string) => void) {
  const parts = text.split(ROUTE_PATTERN);
  return parts.map((part, idx) => {
    if (part.match(ROUTE_PATTERN)) {
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onNavigate(part)}
          className="underline font-semibold text-emerald-700 hover:text-emerald-900 mx-0.5 cursor-pointer"
        >
          {part}
        </button>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const Chatbot: React.FC = () => {
  const { content } = useContent();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [input, setInput] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'bot',
      text: 'Hello! Welcome to DXN India. How can I assist you today? You can choose a quick topic below or type any question.',
    },
  ]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, isLoading]);

  const handleSend = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `${Date.now()}-user`,
      sender: 'user',
      text: trimmed,
    };

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setInput('');
    setIsLoading(true);

    try {
      const reply = await askChatbot({
        userMessage: trimmed,
        history: messages,
        content,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-bot`,
          sender: 'bot',
          text: reply,
        },
      ]);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Sorry, I could not reach the assistant right now. Please try again.';
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
          sender: 'bot',
          text: message,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend(input);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {isOpen && (
        <div
          className="mb-4 w-[calc(100vw-2rem)] sm:w-96 max-h-[75vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
          role="dialog"
          aria-label="DXN Assistant"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight">DXN India Assistant</p>
                <p className="text-[11px] text-emerald-100">Products, Quality & Vendor Help</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg hover:bg-white/15 transition-colors"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50 min-h-[260px] max-h-[420px]">
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-emerald-600 text-white rounded-br-sm'
                        : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm shadow-sm'
                    }`}
                  >
                    {isUser ? msg.text : renderMessageContent(msg.text, (path) => navigate(path))}
                  </div>
                  {isUser && (
                    <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-center gap-2 text-slate-500 text-xs">
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-2 flex items-center gap-2 shadow-sm">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompts */}
          <div className="px-3 py-2 bg-white border-t border-slate-100 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isLoading}
                onClick={() => handleSend(prompt)}
                className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about products, quality, or vendor portal..."
              disabled={isLoading}
              className="flex-1 text-sm px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-slate-100 disabled:text-slate-500"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-white border border-emerald-300/30 shadow-xl hover:shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center relative group"
        aria-label="Toggle DXN Assistant"
      >
        {isOpen ? (
          <X className="w-6 h-6" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-7 h-7 transition-transform group-hover:scale-110"
            aria-hidden="true"
          >
            <path
              d="M12 3C7.03 3 3 6.58 3 11c0 2.13.94 4.06 2.47 5.5-.19 1.38-.86 2.71-1.92 3.74-.2.2-.06.54.22.52 1.88-.14 3.63-.77 5.02-1.73 1.01.31 2.09.47 3.21.47 4.97 0 9-3.58 9-8s-4.03-8.5-9-8.5Z"
              fill="#ffffff"
            />
            <circle cx="8.5" cy="11.2" r="1.25" fill="#059669" />
            <circle cx="12" cy="11.2" r="1.25" fill="#059669" />
            <circle cx="15.5" cy="11.2" r="1.25" fill="#059669" />
          </svg>
        )}

        {!isOpen && (
          <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-400 rounded-full border-2 border-white animate-pulse" />
        )}
      </button>
    </div>
  );
};