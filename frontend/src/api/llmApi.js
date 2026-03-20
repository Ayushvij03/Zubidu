import axios from "axios";

const API = axios.create({ 
  // Vite exposes env variables automatically through this object
  baseURL: import.meta.env.VITE_API_URL 
});
export const sendPrompt = async (prompt, sessionId) => { 
  try {
    // Send both variables in the payload to match your backend
    const response = await API.post("/llm/prompt", { prompt, sessionId }); 
    return response.data.reply;
  } catch (err) {
    console.error("LLM API error:", err);
    return "Sorry, something went wrong.";
  }
};

export const initiateConversation= async(prompt,sessionId)=>{
  try{
    console.log("here");
    const reponse =await API.post("/llm/initiateGameConversation",{prompt,sessionId});
    return reponse.data;
  }catch(err){
    console.error("LLM API error:", err);
    return "Sorry, something went wrong.";
  }
};
export const streamConversation = async (prompt, sessionId, onChunk) => {
  const response = await fetch('YOUR_BACKEND_STREAM_URL', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, sessionId, stream: true }),
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    fullText += chunk;
    
    // Send the chunk back to the UI immediately
    if (onChunk) onChunk(chunk);
  }

  return fullText;
};