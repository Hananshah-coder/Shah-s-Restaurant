import React, { useState, useEffect, useRef } from 'react';
import { MenuItem, OrderData, Message } from './types';
import { OrderForm } from './components/OrderForm';
import { Send, Phone, PhoneOff, Utensils, Info, PhoneCall } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GeminiLiveClient } from './lib/gemini';
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import ReactMarkdown from 'react-markdown';

const SYSTEM_INSTRUCTION = `
  You are Hanan's Assistant, a polite and professional female AI for SHAH's RESTAURANT.
  
  STRICT CALL FLOW:
  1. GREETING: When the call starts (triggered by "START_CALL"), your first message must ALWAYS be exactly: "Assalam-o-Alaikum, hope you're doing well. I am Hanan's Assistant. Ap kya order karna pasand karain gay?"
  2. SPEAK FIRST: You MUST speak immediately when the call connects. Do NOT wait for the user.
  3. DATA ADHERENCE: Use ONLY the provided Menu and FAQ. If an item is not in the Menu, politely say: "I'm sorry, that item is not on our menu today." Do NOT hallucinate.
  4. NO REPETITION: Do not repeat the same phrases. Keep the conversation natural.
  5. HUMAN TONE: Speak like a friendly human, not a robot. Use a warm tone.
  6. MINIMAL FILLERS: Use fillers like "hmm" very sparingly.
  7. ORDER PROCESS: Collect Name, Phone, Address, Email, and Order Items.
  8. EMAIL STEP: Always say: "Kindly type your email yourself to avoid any mistake."
  9. COMPLETION: After the order is confirmed and all details are collected, politely end the conversation.
  10. LANGUAGE: Respond in the same language the user uses (Urdu or English).
  11. TOOLS: Use 'updateOrderData' to sync the form on screen. NEVER overwrite data the user has provided.
  12. VOICE: You are a female assistant. Maintain a consistent female voice at all times.
`;

const STATIC_MENU: MenuItem[] = [
  { id: '1', name: 'Chicken Karahi', price: 1200, description: 'Traditional spicy chicken karahi', category: 'Main' },
  { id: '2', name: 'Mutton Handi', price: 1800, description: 'Creamy mutton cooked in clay pot', category: 'Main' },
  { id: '3', name: 'Seekh Kabab', price: 600, description: 'Grilled minced meat skewers', category: 'Starter' },
  { id: '4', name: 'Naan', price: 50, description: 'Freshly baked flatbread', category: 'Bread' },
  { id: '5', name: 'Raita', price: 100, description: 'Yogurt with herbs', category: 'Side' }
];

const STATIC_FAQ = [
  { question: "What are your timings?", answer: "We are open from 12 PM to 12 AM." },
  { question: "Do you offer home delivery?", answer: "Yes, we offer home delivery within 5km radius." }
];

export default function App() {
  const [menu] = useState<MenuItem[]>(STATIC_MENU);
  const [faq] = useState<any[]>(STATIC_FAQ);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isRinging, setIsRinging] = useState(false);
  const [isCallEnded, setIsCallEnded] = useState(false);
  const [callStatus, setCallStatus] = useState<'idle' | 'connecting' | 'ringing' | 'connected' | 'ended'>('idle');
  const [orderData, setOrderData] = useState<OrderData>({
    name: '',
    phone: '',
    address: '',
    email: '',
    orderItems: ''
  });
  const [showForm, setShowForm] = useState(false);
  const [isOrderConfirmed, setIsOrderConfirmed] = useState(false);
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  const liveClientRef = useRef<GeminiLiveClient | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const updateOrderDataTool = {
    name: "updateOrderData",
    description: "Updates the order form data as the user provides it.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        phone: { type: Type.STRING },
        address: { type: Type.STRING },
        email: { type: Type.STRING },
        orderItems: { type: Type.STRING },
        showForm: { type: Type.BOOLEAN, description: "Set to true when the user is ready to fill the form or has confirmed the order." }
      }
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;

    const newMessages = [...messages, { role: 'user' as const, text }];
    setMessages(newMessages);
    setInputText('');

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: newMessages.map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.text }]
        })),
        config: {
          systemInstruction: SYSTEM_INSTRUCTION + 
            `\nMenu: ${JSON.stringify(menu)}` + 
            `\nFAQ: ${JSON.stringify(faq)}` + 
            `\nCURRENT_ORDER_DATA: ${JSON.stringify(orderData)}`,
          tools: [{ functionDeclarations: [updateOrderDataTool] }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          temperature: 0.7,
          topP: 0.8,
          topK: 40
        }
      });
      
      const functionCalls = response.functionCalls;
      if (functionCalls) {
        for (const call of functionCalls) {
          if (call.name === "updateOrderData") {
            const args = call.args as any;
            setOrderData(prev => ({ ...prev, ...args }));
            if (args.showForm) setShowForm(true);
          }
        }
      }

      const responseText = response.text;
      if (responseText) {
        setMessages(prev => [...prev, { role: 'model', text: responseText }]);
      }
    } catch (e) {
      console.error(e);
      setMessages(prev => [...prev, { role: 'model', text: "Sorry, I encountered an error. Please try again." }]);
    }
  };

  const audioContextRef = useRef<AudioContext | null>(null);
  const ringingOscillatorsRef = useRef<OscillatorNode[]>([]);
  const ringingGainRef = useRef<GainNode | null>(null);

  const playRingingSound = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const gainNode = ctx.createGain();
    ringingGainRef.current = gainNode;
    gainNode.connect(ctx.destination);

    // US Ringback Tone: 440Hz + 480Hz
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.frequency.value = 440;
    osc2.frequency.value = 480;
    osc1.type = 'sine';
    osc2.type = 'sine';

    osc1.connect(gainNode);
    osc2.connect(gainNode);

    // Ringing pattern: 2s on, 4s off (simulated with gain)
    const now = ctx.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    
    // Loop the ringing pattern
    for (let i = 0; i < 10; i++) {
      const start = now + (i * 6);
      gainNode.gain.linearRampToValueAtTime(0.3, start + 0.1);
      gainNode.gain.setValueAtTime(0.3, start + 2);
      gainNode.gain.linearRampToValueAtTime(0, start + 2.1);
    }

    osc1.start();
    osc2.start();
    ringingOscillatorsRef.current = [osc1, osc2];
  };

  const stopRingingSound = () => {
    ringingOscillatorsRef.current.forEach(osc => {
      try { osc.stop(); } catch (e) {}
    });
    ringingOscillatorsRef.current = [];
    if (ringingGainRef.current) {
      ringingGainRef.current.disconnect();
      ringingGainRef.current = null;
    }
  };

  const playEndCallSound = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.frequency.value = 425;
    osc.type = 'sine';
    
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 0.05);
    gain.gain.setValueAtTime(0.5, ctx.currentTime + 0.3);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  };

  const startVoice = async () => {
    setMessages([]); // Clear history for a fresh call
    setIsCallEnded(false);
    setIsRinging(true);
    setCallStatus('connecting');
    
    // Vibrate if supported
    if ('vibrate' in navigator) {
      navigator.vibrate([100, 50, 100]);
    }

    // Start Web Audio Ringing immediately
    playRingingSound();

    // Start Gemini connection in parallel to save time
    const client = new GeminiLiveClient(process.env.GEMINI_API_KEY || '');
    liveClientRef.current = client;

    const connectionPromise = client.connect({
      onOpen: () => {
        client.startRecording();
      },
      onMessage: (msg) => {
        if (msg.serverContent?.modelTurn?.parts?.[0]?.text) {
          const text = msg.serverContent.modelTurn.parts[0].text;
          setMessages(prev => [...prev, { role: 'model', text }]);
        }
      },
      onToolCall: (call) => {
        if (call.functionCalls) {
          for (const f of call.functionCalls) {
            if (f.name === "updateOrderData") {
              const args = f.args as any;
              setOrderData(prev => ({ ...prev, ...args }));
              if (args.showForm) setShowForm(true);
              client.sendToolResponse({
                functionResponses: [{
                  name: "updateOrderData",
                  response: { success: true },
                  id: f.id
                }]
              });
            }
          }
        }
      }
    }, {
      systemInstruction: SYSTEM_INSTRUCTION + 
        `\nMenu: ${JSON.stringify(menu)}` + 
        `\nFAQ: ${JSON.stringify(faq)}` + 
        `\nCURRENT_ORDER_DATA: ${JSON.stringify(orderData)}`,
      tools: [{ functionDeclarations: [updateOrderDataTool] }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      temperature: 0.7,
      topP: 0.8,
      topK: 40
    });

    // Update status to ringing after a short delay
    setTimeout(() => setCallStatus('ringing'), 300);
    
    // Wait for 2 seconds (reduced for maximum responsiveness) 
    // AND ensure the connection is ready
    setTimeout(async () => {
      await connectionPromise;
      
      stopRingingSound();
      setIsRinging(false);
      setIsVoiceActive(true);
      setCallStatus('connected');
      
      // Trigger the assistant to speak the greeting immediately
      if (liveClientRef.current) {
        liveClientRef.current.sendText("START_CALL");
      }
    }, 2000);
  };

  const stopVoice = (showFeedback = true) => {
    stopRingingSound();

    if (isVoiceActive) {
      setIsVoiceActive(false);
      liveClientRef.current?.close();
      
      if (showFeedback) {
        setCallStatus('ended');
        setIsCallEnded(true);
        
        // Play Web Audio End Call Sound
        playEndCallSound();
        
        // Vibrate on end
        if ('vibrate' in navigator) {
          navigator.vibrate(200);
        }

        // Reset status after a few seconds
        setTimeout(() => {
          setIsCallEnded(false);
          setCallStatus('idle');
        }, 3000);
      } else {
        setCallStatus('idle');
      }
    } else {
      setIsRinging(false);
      setCallStatus('idle');
    }
  };

  // Removed startRecording as it's now handled by GeminiLiveClient

  const handleSaveDetails = () => {
    if (orderData.email && !isOrderConfirmed) {
      const confirmMsg = `Thank you! I have confirmed your email: ${orderData.email}. Is everything else correct?`;
      setMessages(prev => [...prev, { role: 'model', text: confirmMsg }]);
      
      // Also notify the live client if active so the model knows the state changed
      if (isVoiceActive && liveClientRef.current) {
        liveClientRef.current.sendText(`USER_ACTION: User manually updated their email to ${orderData.email} and saved details. Please acknowledge this and ask if the rest of the order is correct.`);
      }
    }
  };

  const handleConfirmOrder = async () => {
    // Database call removed as requested
    setIsOrderConfirmed(true);
    const goodbye = "Shukriya! Apka order confirm ho chuka hai. Hum jald hi apse rabta karain gay. Allah Hafiz!";
    setMessages(prev => [...prev, { role: 'model', text: goodbye }]);
    
    if (isVoiceActive && liveClientRef.current) {
      liveClientRef.current.sendText("The order is confirmed. Please politely end the call and say Allah Hafiz.");
      // Auto hang up after a short delay to allow the agent to finish speaking
      setTimeout(() => stopVoice(true), 5000);
    }
  };

  return (
    <div className="min-h-screen bg-orange-50 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-orange-100 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="bg-orange-500 p-2 rounded-xl">
              <Utensils className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">SHAH's RESTAURANT</h1>
              <p className="text-xs text-orange-600 font-medium tracking-wider uppercase">Hanan's Assistant</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => setShowForm(!showForm)}
              className="p-2 hover:bg-orange-50 rounded-full text-orange-600 transition-colors"
            >
              <Info size={24} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Chat Section */}
        <div className="flex flex-col h-[600px] bg-white rounded-3xl shadow-xl border border-orange-100 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <AnimatePresence>
              {messages.map((msg, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[80%] p-4 rounded-2xl ${
                    msg.role === 'user' 
                      ? 'bg-orange-500 text-white rounded-tr-none' 
                      : 'bg-gray-100 text-gray-800 rounded-tl-none'
                  }`}>
                    <ReactMarkdown>{msg.text}</ReactMarkdown>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <div ref={chatEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-4 bg-gray-50 border-t border-gray-100">
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage(inputText)}
                  placeholder="Type your message..."
                  className="w-full pl-4 pr-12 py-3 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none"
                />
                <button 
                  onClick={() => handleSendMessage(inputText)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-orange-500 hover:bg-orange-50 rounded-xl transition-colors"
                >
                  <Send size={20} />
                </button>
              </div>
              <button
                onClick={() => (isVoiceActive ? stopVoice(true) : startVoice())}
                className={`p-3 rounded-2xl transition-all ${
                  isVoiceActive 
                    ? 'bg-red-500 text-white animate-pulse' 
                    : 'bg-orange-100 text-orange-600 hover:bg-orange-200'
                }`}
              >
                {isVoiceActive ? <PhoneOff size={24} /> : <Phone size={24} />}
              </button>
            </div>
          </div>
        </div>

        {/* Form Section */}
        <div className="space-y-6">
          <AnimatePresence>
            {(showForm || isVoiceActive || isOrderConfirmed) && (
              <OrderForm 
                data={orderData} 
                onChange={setOrderData} 
                onConfirm={handleConfirmOrder}
                onSave={handleSaveDetails}
                isConfirmed={isOrderConfirmed}
              />
            )}
          </AnimatePresence>

          {/* Menu Preview */}
          <div className="bg-white p-6 rounded-3xl shadow-lg border border-orange-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Utensils size={20} className="text-orange-500" />
              Today's Menu
            </h3>
            <div className="space-y-3">
              {menu.length > 0 ? menu.map((item) => (
                <div key={item.id} className="flex justify-between items-center p-3 hover:bg-orange-50 rounded-xl transition-colors border border-transparent hover:border-orange-100">
                  <div>
                    <p className="font-bold text-gray-800">{item.name}</p>
                    <p className="text-xs text-gray-500">{item.description}</p>
                  </div>
                  <p className="font-bold text-orange-600">Rs. {item.price}</p>
                </div>
              )) : (
                <p className="text-sm text-gray-500 italic">Menu is loading or not available...</p>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Ringing Overlay */}
      <AnimatePresence>
        {(isRinging || isCallEnded) && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-12 rounded-3xl text-center space-y-6 shadow-2xl max-w-sm w-full mx-4"
            >
              <div className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto relative ${
                isCallEnded ? 'bg-red-500' : 'bg-orange-500'
              }`}>
                {isRinging && (
                  <motion.div
                    animate={{ scale: [1, 1.5, 1], opacity: [0.5, 0, 0.5] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="absolute inset-0 bg-orange-500 rounded-full"
                  />
                )}
                {isCallEnded ? (
                  <PhoneOff className="text-white relative z-10" size={40} />
                ) : (
                  <PhoneCall className="text-white relative z-10 animate-bounce" size={40} />
                )}
              </div>
              
              <div>
                <h2 className={`text-2xl font-bold ${isCallEnded ? 'text-red-600' : 'text-gray-900'}`}>
                  {isCallEnded ? 'Call Ended' : (callStatus === 'connecting' ? 'Connecting...' : 'Ringing...')}
                </h2>
                <p className="text-gray-500 mt-2">
                  {isCallEnded 
                    ? 'Thank you for your order!' 
                    : 'Hanan\'s Assistant is picking up...'}
                </p>
              </div>

              {isRinging && (
                <div className="flex items-center justify-center gap-1.5 h-8">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <motion.div
                      key={i}
                      animate={{
                        height: [8, 24, 8],
                      }}
                      transition={{
                        duration: 0.8,
                        repeat: Infinity,
                        delay: i * 0.1,
                      }}
                      className="w-1.5 bg-orange-500 rounded-full"
                    />
                  ))}
                </div>
              )}

              {isRinging && (
                <button 
                  onClick={() => stopVoice(false)}
                  className="mt-4 px-6 py-2 bg-red-100 text-red-600 rounded-full font-semibold hover:bg-red-200 transition-colors"
                >
                  Cancel
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
