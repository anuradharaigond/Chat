"use client";

import { useState, useRef, useEffect } from "react";
import { db } from "../lib/firebase";
import { collection, doc, setDoc, serverTimestamp } from "firebase/firestore";

export default function Home() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [chatHistory, setChatHistory] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  
  const messagesEndRef = useRef(null);

  // Load history from localStorage
  useEffect(() => {
    const savedHistory = localStorage.getItem("queryflow_history");
    if (savedHistory) {
      const parsed = JSON.parse(savedHistory);
      setChatHistory(parsed);
      if (parsed.length > 0) {
        // Load the most recent chat if available
        loadChat(parsed[0]);
      } else {
        startNewChat();
      }
    } else {
      startNewChat();
    }
  }, []);

  // Save history whenever it changes
  useEffect(() => {
    if (chatHistory.length > 0) {
      localStorage.setItem("queryflow_history", JSON.stringify(chatHistory));
    }
  }, [chatHistory]);

  // Update current chat messages in history
  useEffect(() => {
    if (currentChatId && messages.length > 0) {
      setChatHistory(prev => prev.map(chat => 
        chat.id === currentChatId ? { ...chat, messages: messages } : chat
      ));
    }
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const loadChat = (chat) => {
    setCurrentChatId(chat.id);
    setMessages(chat.messages);
  };

  const saveChatToFirebase = async (chatToSave) => {
    console.log("Saving chat to firebase collection 'chats'...", chatToSave.id);
    try {
      // Create data object for firestore
      const data = {
        id: chatToSave.id,
        title: chatToSave.title || "New Chat",
        messages: chatToSave.messages,
        updatedAt: serverTimestamp()
      };
      
      const chatRef = doc(db, "chats", chatToSave.id.toString());
      await setDoc(chatRef, data);
      console.log("SUCCESS: Data saved to Firestore.");
    } catch (error) {
      console.error("FAILURE: Data not saved.", error.message);
      // Alerting for visibility in case logs are missed
      if (typeof window !== "undefined") {
        console.error("Is your .env correct? Is Firestore in test mode?");
      }
    }
  };

  const startNewChat = async () => {
    console.log("New Chat Action Triggered");
    
    if (currentChatId) {
      const currentChat = chatHistory.find(c => c.id === currentChatId);
      if (currentChat && messages.length > 0) {
        const chatToSave = { ...currentChat, messages: messages };
        await saveChatToFirebase(chatToSave);
      }
    }

    const newChatId = Date.now();
    const newChat = {
      id: newChatId,
      title: "New Chat",
      messages: [{ id: Date.now(), text: "Hello! How can I help you today?", sender: "bot" }]
    };
    
    setChatHistory(prev => [newChat, ...prev]);
    setCurrentChatId(newChatId);
    setMessages(newChat.messages);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userMessage = {
      id: Date.now(),
      text: input,
      sender: "user"
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput("");
    setIsTyping(true);

    // Update title if it's the first user message
    if (messages.length === 1 && messages[0].sender === "bot") {
      const title = input.length > 25 ? input.substring(0, 25) + "..." : input;
      setChatHistory(prev => prev.map(chat => 
        chat.id === currentChatId ? { ...chat, title: title } : chat
      ));
    }

    // Call OpenRouter via our local API
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed");

      const botMessage = {
        id: Date.now() + 1,
        text: data.text,
        sender: "bot"
      };
      setMessages(prev => [...prev, botMessage]);
    } catch (error) {
      console.error("Chat Error:", error);
      const errorMessage = {
        id: Date.now() + 1,
        text: "Error connecting to AI. Please check your API key.",
        sender: "bot"
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <>
      <div className="background-glow">
        <div className="glow-orb" style={{ top: '10%', left: '10%' }}></div>
        <div className="glow-orb" style={{ bottom: '10%', right: '10%', animationDelay: '-12s' }}></div>
      </div>

      <div className="app-container">
        <aside className="sidebar">
          <div className="sidebar-header">
            <button className="new-chat-sidebar-btn" onClick={startNewChat}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="white">
                <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
              </svg>
              New Chat
            </button>
          </div>
          
          <div className="chat-history">
            <div style={{ padding: '0.5rem 1rem', fontSize: '0.7rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Previous Chats
            </div>
            {chatHistory.map((chat) => (
              <div 
                key={chat.id} 
                className={`history-item ${currentChatId === chat.id ? 'active' : ''}`}
                onClick={() => loadChat(chat)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                {chat.title}
              </div>
            ))}
          </div>
        </aside>

        <main className="chat-main">
          <header className="header">
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <h2>QueryFlow AI</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Model: Gemini 2.0 Flash</span>
                <div className="status-dot"></div>
              </div>
            </div>
          </header>

          <section className="messages-list">
            {messages.map((msg) => (
              <div key={msg.id} className={`message ${msg.sender}`}>
                {msg.text}
              </div>
            ))}
            {isTyping && (
              <div className="message bot" style={{ opacity: 0.7 }}>
                AI is thinking...
              </div>
            )}
            <div ref={messagesEndRef} />
          </section>

          <footer className="input-area">
            <form className="input-wrapper" onSubmit={handleSend}>
              <input
                type="text"
                className="chat-input"
                placeholder="Message QueryFlow..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={isTyping}
                autoFocus
              />
              <button 
                type="submit" 
                className="send-button" 
                disabled={!input.trim() || isTyping}
              >
                <svg viewBox="0 0 24 24">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </button>
            </form>
          </footer>
        </main>
      </div>
    </>
  );
}
