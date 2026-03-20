import React, { useState, useEffect, useRef } from 'react';
import "./SpeakWithZubi.css";
import { getRandomImage } from '../api/image';
import { sendPrompt, initiateConversation } from '../api/llmApi';
import Header from '../components/Header';
import SceneDisplay from '../components/SceneDisplay';
import BottomSheet from '../components/BottomSheet';

const ZubiInterface = () => {
  // --- STATE ---
  const [hitStarted, setHitStarted] = useState(false);   
  const [hitStarted1, setHitStarted1] = useState(false); 
  const [timeLeft, setTimeLeft] = useState(90);
  const [frameImage, setFramePage] = useState("/blank.png");
  
  // --- REFS ---
  const recognitionRef = useRef(null);
  const sessionId = useRef(`chat_${Date.now()}`);
  const isActive = useRef(false); 
  const currentAudioRef = useRef(null); 

  // ==========================================
  // MASTER STOP FUNCTION
  // ==========================================
  const stopAllGames = () => {
    console.log("🛑 Resetting Engine: Clearing audio, mic, and frame.");
    isActive.current = false;
    
    setHitStarted(false);     
    setHitStarted1(false);
    setFramePage("/blank.png"); // Clears frameImage to return to home screen
    
    window.speechSynthesis.cancel(); 
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current.src = ""; // Force stop the stream
    }
    
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch(e) {}
    }
  };

  // --- BUTTON HANDLERS ---
  function clickHandler() {
    if (hitStarted1) return; 
    const willStart = !hitStarted;
    if (willStart) {
      setHitStarted(true);
      isActive.current = true;
      sessionId.current = `chat_${Date.now()}`;
      setTimeLeft(90);
    } else {
      stopAllGames();
    }
  }

  function clickHandler1() {
    if (hitStarted) return; 
    const willStart = !hitStarted1;
    if (willStart) {
      setHitStarted1(true);
      isActive.current = true;
      sessionId.current = `chat_${Date.now()}`;
      setTimeLeft(90); 
    } else {
      stopAllGames();
    }
  }

  const getPrompt = async (url) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Could not fetch script");
      return await response.text();
    } catch (err) {
      console.error("Failed to load prompt file:", err);
      return "";
    }
  };

  // ==========================================
  // GAME 2 ENGINE (hitStarted1)
  // ==========================================
  useEffect(() => {
    if (!hitStarted1) return;

    const startTheConversation = async (textPrompt) => {
      if (!isActive.current || timeLeft <= 0) return; 

      try {
        const data = await initiateConversation(textPrompt, sessionId.current);
        if (!isActive.current) return; 
        console.log(data);
        // 🖼️ DYNAMIC IMAGE UPDATE WITH CACHE BUSTING
        // 🖼️ UPDATED: Smooth Handoff Logic
        if (data.scene_keyword) {
          const myWorkerUrl = "https://divine-fog-3433.ceastinstark.workers.dev";
          const encodedPrompt = encodeURIComponent(data.scene_keyword);
          const nextUrl = `${myWorkerUrl}?prompt=${encodedPrompt}&t=${Date.now()}`;
          
          console.log("🎨 Background pre-loading:", nextUrl);

          // Use a temporary Image object to "bridge" the gap
          const imgLoader = new Image();
          imgLoader.src = nextUrl;

          imgLoader.onload = () => {
            // Only after the browser has the full file do we update the state
            // This prevents the screen from reverting to "blank.png" between scenes
            setFramePage(nextUrl);
          };

          imgLoader.onerror = () => {
            console.error("❌ Failed to load AI image. Keeping current frame.");
          };
        }

        if (data.audio) {
          if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch(e) {}
          }

          currentAudioRef.current = new Audio(data.audio);
          currentAudioRef.current.onended = () => {
            if (!isActive.current || timeLeft <= 0) return;

            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SpeechRecognition) return;

            const recognition = new SpeechRecognition();
            recognitionRef.current = recognition;
            recognition.lang = "hi-IN"; // Supports Hindi/English code-switching
            recognition.interimResults = false;

            recognition.onstart = () => console.log("🎙️ Listening...");
            
            recognition.onerror = (event) => {
              if (event.error === 'no-speech' && isActive.current && timeLeft > 0) {
                try { recognition.start(); } catch(e) {}
              }
            };

            recognition.onresult = (event) => {
              if (!isActive.current) return;
              const childTranscript = event.results[0][0].transcript;
              console.log("🗣️ USER:", childTranscript);
              recognition.stop();
              startTheConversation(childTranscript); 
            };

            try { recognition.start(); } catch (err) {}
          };
          
          await currentAudioRef.current.play();
        }
      } catch (err) {
        console.error("Game 2 Error:", err);
      }
    };

    const startInteraction = async () => {
      try {
        const rndomNum = await getRandomImage();
        if (!rndomNum) return;
        setFramePage(`/examples/${rndomNum}.jpg`); // Optional placeholder
        const initialScript = await getPrompt(`/example-description/${rndomNum}.txt`);
        if (initialScript) await startTheConversation(initialScript); 
      } catch (error) {
        console.error("Start Interaction Error:", error);
      }
    };

    startInteraction();
    return () => stopAllGames();
  }, [hitStarted1]);

  // ==========================================
  // GAME 1 ENGINE (hitStarted)
  // ==========================================
  useEffect(() => {
    if (!hitStarted) return;

    const sendToServer = async (textPrompt) => {
      if (!isActive.current) return; 
      try {
        const replyText = await sendPrompt(textPrompt, sessionId.current);
        if (isActive.current) speakText(replyText);
      } catch (err) {
        console.error("Game 1 Error:", err);
      }
    };

    const speakText = (text) => {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const zubiVoice = voices.find(v => v.name.includes("Google US English")) || voices[0];
      if (zubiVoice) utterance.voice = zubiVoice;
      utterance.onend = () => { if (isActive.current) listenToUser(); };
      window.speechSynthesis.speak(utterance);
    };

    const listenToUser = () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition || !isActive.current) return;
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        if (!isActive.current) return; 
        sendToServer(event.results[0][0].transcript);
      };
      try { recognition.start(); } catch(e) {}
    };

    const startInteraction = async () => {
      try {
        const rndomNum = await getRandomImage();
        if (!rndomNum) return;
        setFramePage(`/examples/${rndomNum}.jpg`);
        const initialScript = await getPrompt(`/example-description/${rndomNum}.txt`);
        if (initialScript) await sendToServer(initialScript);
      } catch (error) {
        console.error("Start Interaction Error:", error);
      }
    };

    startInteraction();
    return () => stopAllGames();
  }, [hitStarted]);

  // ==========================================
  // GLOBAL TIMER
  // ==========================================
  useEffect(() => {
    if ((hitStarted || hitStarted1) && timeLeft <= 0) {
      stopAllGames();
      return;
    }
    if (!hitStarted && !hitStarted1) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    
    return () => clearInterval(interval);
  }, [hitStarted, hitStarted1, timeLeft]);

  return (
    <>
      <div className={`page-wrapper ${(hitStarted || hitStarted1) ? "blurred" : ""}`}>
        <div className='main-screen'>
          <Header />
        </div>

        <div className="midway">
          <div className="arrow-right"></div>
          <span id="hey-1" onClick={clickHandler} style={{cursor: "pointer"}}>
            {hitStarted ? "Stop" : "GAME-1"}
          </span>
          <div className="arrow-right"></div>
          <span id="hey-1" onClick={clickHandler1} style={{cursor: "pointer"}}>
            {hitStarted1 ? "Stop" : "GAME-2"} 
          </span>
        </div>

        {(hitStarted || hitStarted1) && frameImage && <SceneDisplay frameImage={frameImage} />}
      </div>
      
      {(hitStarted || hitStarted1) && <BottomSheet timeLeft={timeLeft} />}
    </>
  );
};

export default ZubiInterface;